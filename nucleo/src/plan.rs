//! Qué va a pasar si se instala un mod: qué más hace falta, qué hay que cambiar de versión y qué no se lleva con qué.
//! Modrinth dice qué necesita cada mod, pero las versiones exactas solo están adentro de cada archivo: por eso se bajan antes de decidir.
use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador},
    loaders::{self, Loader},
    mods::{self, Ficha},
    modrinth::{self, Clase, VersionMod},
    perfiles::{self, Perfil},
    puntos, rangos,
    rutas::Rutas,
};
use serde::{Deserialize, Serialize};
use std::{
    cmp::Reverse,
    collections::{BTreeMap, HashMap, HashSet, VecDeque},
};

const VUELTAS: usize = 12;
/// Cuántas versiones de un mismo mod se bajan buscando una que sirva.
const INTENTOS: usize = 5;
const FABRIC_API: &str = "P7dR8mSH";

#[derive(Debug, Clone, Deserialize)]
pub struct Pedido {
    pub proyecto: String,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Motivo {
    Pedido,
    HaceFalta,
    Cambia,
}

#[derive(Debug, Clone, Serialize)]
pub struct Paso {
    pub proyecto: String,
    pub version: String,
    pub nombre: String,
    pub icono: Option<String>,
    pub numero: String,
    /// La que había, si ya estaba instalado.
    pub antes: Option<String>,
    pub tam: u64,
    pub motivo: Motivo,
    pub por: Option<String>,
    /// Estaba apagado y se queda apagado.
    pub dormido: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Opcional {
    pub proyecto: String,
    pub nombre: String,
    pub texto: String,
    pub icono: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Que {
    Falta,
    PideOtra,
    NoSeLlevan,
    Loader,
}

#[derive(Debug, Clone, Serialize)]
pub struct Choque {
    pub que: Que,
    pub a: String,
    pub b: String,
    pub pide: String,
    pub tiene: String,
    /// El instalado que se puede apagar para resolverlo.
    pub archivo: Option<String>,
    pub nombre_archivo: String,
    /// La persona pidió no actualizarlo: por eso no se buscó otra versión.
    pub fijo: bool,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Plan {
    pub pasos: Vec<Paso>,
    pub opcionales: Vec<Opcional>,
    pub choques: Vec<Choque>,
    pub loader: Option<CambioLoader>,
}

/// Un mod pide un loader más nuevo que el del perfil.
#[derive(Debug, Clone, Serialize)]
pub struct CambioLoader {
    pub antes: String,
    pub a: String,
    pub por: String,
}

#[derive(Debug, Clone, Default)]
struct Puesto {
    ficha: Ficha,
    archivo: String,
    proyecto: Option<String>,
    version: String,
    fijo: bool,
    nuevo: bool,
    /// Proyectos y versiones que Modrinth marca como incompatibles.
    veta: Vec<(String, Option<String>)>,
}

#[derive(Debug, Clone)]
struct Problema {
    que: Que,
    de: usize,
    con: Option<usize>,
    id: String,
    rango: String,
    tiene: String,
}

fn problemas(v: &[Puesto], loader: &str) -> Vec<Problema> {
    let mut hay: HashMap<&str, Vec<(usize, &str)>> = HashMap::new();
    for (i, p) in v.iter().enumerate() {
        let f = &p.ficha;
        // Primero el mod suelto y después los que vienen metidos en otro.
        for id in [&f.id].into_iter().chain(&f.da).filter(|x| !x.is_empty()) {
            hay.entry(id).or_default().insert(0, (i, &f.version));
        }
        for t in &f.trae {
            hay.entry(&t.id).or_default().push((i, &t.version));
        }
    }
    let mut sale = vec![];
    for (de, p) in v.iter().enumerate() {
        for x in &p.ficha.pide {
            let base = |que, con, tiene: &str| Problema { que, de, con, id: x.id.clone(), rango: x.version.clone(), tiene: tiene.to_owned() };
            match hay.get(x.id.as_str()) {
                None => sale.push(base(Que::Falta, None, "")),
                Some(l) if l.iter().all(|(_, ver)| rangos::cumple(&x.version, ver) == Some(false)) => sale.push(base(Que::PideOtra, Some(l[0].0), l[0].1)),
                _ => {}
            }
        }
        for x in &p.ficha.choca {
            // Con dos copias del mismo mod, el juego usa la más nueva.
            let Some((con, ver)) = hay.get(x.id.as_str()).and_then(|l| l.iter().max_by(|a, b| rangos::comparar(a.1, b.1))) else { continue };
            if *con != de && rangos::cumple(&x.version, ver) == Some(true) {
                sale.push(Problema { que: Que::NoSeLlevan, de, con: Some(*con), id: x.id.clone(), rango: x.version.clone(), tiene: (*ver).to_owned() });
            }
        }
        for (pr, ver) in &p.veta {
            let otro = v.iter().position(|o| o.proyecto.as_ref() == Some(pr) && ver.as_ref().is_none_or(|x| *x == o.version));
            if let Some(con) = otro.filter(|c| *c != de) {
                sale.push(Problema { que: Que::NoSeLlevan, de, con: Some(con), id: v[con].ficha.id.clone(), rango: "*".into(), tiene: v[con].ficha.version.clone() });
            }
        }
        if rangos::cumple(&p.ficha.pide_loader, loader) == Some(false) {
            sale.push(Problema { que: Que::Loader, de, con: None, id: String::new(), rango: p.ficha.pide_loader.clone(), tiene: loader.to_owned() });
        }
    }
    sale
}

struct Elegido {
    v: VersionMod,
    ficha: Ficha,
    motivo: Motivo,
    por: Option<String>,
    firme: bool,
}

struct Armado<'a> {
    d: &'a Descargador,
    r: &'a Rutas,
    p: Perfil,
    avance: &'a Avance,
    estaban: Vec<Puesto>,
    dormidos: Vec<Puesto>,
    apagar: &'a [String],
    elegidos: BTreeMap<String, Elegido>,
    orden: Vec<String>,
    listas: HashMap<String, Vec<VersionMod>>,
    /// Lo que ya se probó: sin esto, dos mods que se corrigen entre sí darían vueltas para siempre.
    probados: HashSet<(String, String)>,
}

impl Armado<'_> {
    async fn ficha(&self, v: &VersionMod) -> Res<Ficha> {
        let f = modrinth::principal(v)?;
        if !mods::es_mod(&f.filename) || f.filename.contains(['/', '\\', ':']) {
            return Err(Falla::nueva("datos_rotos"));
        }
        modrinth::sano(&v.id)?;
        let a = Archivo { url: f.url.clone(), destino: self.r.temporal().join("mods").join(&v.id).join(&f.filename), sha512: f.hashes.get("sha512").cloned(), sha1: f.hashes.get("sha1").cloned(), tam: Some(f.size) };
        self.d.uno(&a, self.avance).await?;
        tokio::task::spawn_blocking(move || {
            let mut x = mods::leer_ficha(&a.destino)?;
            if x.nombre.is_empty() {
                x.nombre = a.destino.file_stem().unwrap_or_default().to_string_lossy().into_owned();
            }
            Ok(x)
        })
        .await
        .map_err(|e| Falla::nueva("interno").por(e))?
    }

    async fn lista(&mut self, proyecto: &str) -> Res<Vec<VersionMod>> {
        if let Some(v) = self.listas.get(proyecto) {
            return Ok(v.clone());
        }
        let mut v = modrinth::versiones(self.d, proyecto, Clase::Mod, Some(&self.p)).await?;
        v.sort_by_key(|x| Reverse(x.version_type == "release"));
        self.listas.insert(proyecto.to_owned(), v.clone());
        Ok(v)
    }

    /// Suma una versión y, detrás, todo lo que Modrinth dice que necesita.
    async fn sumar(&mut self, v: VersionMod, motivo: Motivo, por: Option<String>, firme: bool) -> Res<()> {
        let mut cola = VecDeque::from([(v, motivo, por, firme)]);
        while let Some((v, motivo, por, firme)) = cola.pop_front() {
            self.avance.seguir()?;
            let ficha = self.ficha(&v).await?;
            // Un archivo suelto que Modrinth no conoce también puede cubrir lo que hace falta.
            if motivo == Motivo::HaceFalta && !ficha.id.is_empty() && self.estaban.iter().any(|e| e.proyecto.is_none() && e.ficha.id == ficha.id) {
                continue;
            }
            let pr = v.project_id.clone();
            self.probados.insert((pr.clone(), v.id.clone()));
            // Si se cambia la versión de algo que la persona pidió, sigue siendo lo que pidió.
            let (motivo, por) = match self.elegidos.get(&pr) {
                Some(e) if e.motivo != Motivo::Cambia => (e.motivo, e.por.clone()),
                _ => (motivo, por),
            };
            let nombre = ficha.nombre.clone();
            let deps = v.dependencies.clone();
            if !self.orden.contains(&pr) {
                self.orden.push(pr.clone());
            }
            self.elegidos.insert(pr, Elegido { v, ficha, motivo, por, firme });
            for x in deps.into_iter().filter(|x| x.dependency_type == "required") {
                let tengo = |q: &String| self.elegidos.contains_key(q) || self.estaban.iter().any(|e| e.proyecto.as_ref() == Some(q)) || cola.iter().any(|c| c.0.project_id == *q);
                let nueva = match (&x.project_id, &x.version_id) {
                    (Some(q), _) if tengo(q) => continue,
                    (Some(q), _) => {
                        // Si está apagado se vuelve a prender esa misma versión.
                        let dormida = self.dormidos.iter().find(|e| e.proyecto.as_ref() == Some(q)).map(|e| e.version.clone());
                        match dormida {
                            Some(id) => modrinth::version(self.d, &id).await?,
                            None => modrinth::mejor(self.lista(q).await?).ok_or_else(|| Falla::nueva("sin_version_de_mod").con("mod", &nombre).con("version", &self.p.mc))?,
                        }
                    }
                    (None, Some(id)) => modrinth::version(self.d, id).await?,
                    _ => continue,
                };
                if !self.elegidos.contains_key(&nueva.project_id) {
                    cola.push_back((nueva, Motivo::HaceFalta, Some(nombre.clone()), false));
                }
            }
        }
        Ok(())
    }

    fn conjunto(&self) -> Vec<Puesto> {
        let ids: HashSet<&str> = self.elegidos.values().map(|e| e.ficha.id.as_str()).filter(|x| !x.is_empty()).collect();
        let quedan = self.estaban.iter().filter(|e| !e.proyecto.as_ref().is_some_and(|p| self.elegidos.contains_key(p)) && !ids.contains(e.ficha.id.as_str())).cloned();
        let nuevos = self.orden.iter().filter(|p| !self.duerme(p)).filter_map(|p| self.elegidos.get(p).map(|e| (p, e))).map(|(p, e)| Puesto {
            ficha: e.ficha.clone(),
            archivo: self.estaban.iter().find(|x| x.proyecto.as_ref() == Some(p)).map(|x| x.archivo.clone()).unwrap_or_default(),
            proyecto: Some(p.clone()),
            version: e.v.id.clone(),
            fijo: e.firme,
            nuevo: true,
            veta: e.v.dependencies.iter().filter(|x| x.dependency_type == "incompatible").filter_map(|x| Some((x.project_id.clone()?, x.version_id.clone()))).collect(),
        });
        quedan.chain(nuevos).collect()
    }

    /// Actualizar un mod apagado no lo prende.
    fn duerme(&self, proyecto: &str) -> bool {
        self.elegidos.get(proyecto).is_some_and(|e| e.motivo == Motivo::Pedido) && self.dormidos.iter().any(|x| x.proyecto.as_deref() == Some(proyecto))
    }

    /// La versión más nueva de un proyecto que cumpla. El número publicado solo descarta: decide lo que dice el archivo.
    async fn que_cumpla(&mut self, proyecto: &str, numero: Option<&str>, sirve: impl Fn(&Ficha) -> bool) -> Res<Option<VersionMod>> {
        let mc = self.p.mc.clone();
        let mut bajadas = 0;
        for v in self.lista(proyecto).await? {
            if self.probados.contains(&(proyecto.to_owned(), v.id.clone())) {
                continue;
            }
            let puede = numero.is_none_or(|r| {
                let mut partes = v.version_number.split(['+', '-', '_']).chain([v.version_number.as_str()]).filter(|x| x.starts_with(|c: char| c.is_ascii_digit() || c == 'v') && *x != mc).peekable();
                partes.peek().is_none() || partes.any(|x| rangos::cumple(r, x) != Some(false))
            });
            if !puede {
                continue;
            }
            bajadas += 1;
            if bajadas > INTENTOS {
                break;
            }
            self.probados.insert((proyecto.to_owned(), v.id.clone()));
            if sirve(&self.ficha(&v).await?) {
                return Ok(Some(v));
            }
        }
        Ok(None)
    }

    /// Busca quién es el mod `id`. Cualquiera puede publicar uno con un nombre parecido: se comprueba adentro del archivo.
    async fn encontrar(&mut self, id: &str, rango: &str) -> Res<Option<VersionMod>> {
        let mut candidatos: Vec<String> = vec![];
        if id.starts_with("fabric-") || id == "fabric" {
            candidatos.push(FABRIC_API.into());
        }
        candidatos.extend([id.to_owned(), id.replace('_', "-")]);
        candidatos.extend(modrinth::buscar(self.d, &id.replace('_', " "), Clase::Mod, Some(&self.p), 0).await?.hits.into_iter().take(4).map(|h| h.project_id));
        let mut vistos = HashSet::new();
        for c in candidatos.into_iter().filter(|c| vistos.insert(c.clone())) {
            let es = |f: &Ficha| {
                let v = if f.id == id || f.da.iter().any(|x| x == id) { Some(&f.version) } else { f.trae.iter().find(|t| t.id == id).map(|t| &t.version) };
                v.is_some_and(|v| rangos::cumple(rango, v) != Some(false))
            };
            let suelto = (c != FABRIC_API).then_some(rango);
            match self.que_cumpla(&c, suelto, es).await {
                Ok(Some(v)) => return Ok(Some(v)),
                Err(e) if matches!(e.codigo, "sin_internet" | "cancelado") => return Err(e),
                _ => {}
            }
        }
        Ok(None)
    }

    async fn resolver(&mut self, v: &[Puesto], p: &Problema) -> Res<bool> {
        let por = Some(v[p.de].ficha.nombre.clone());
        let movible = |x: &Puesto| (!x.fijo).then(|| x.proyecto.clone()).flatten();
        match p.que {
            Que::Falta => {
                if self.apagar.iter().any(|a| self.dormidos.iter().any(|x| x.archivo == *a && x.ficha.id == p.id)) {
                    return Ok(false);
                }
                let dormido = self.dormidos.iter().find(|x| x.ficha.id == p.id && x.proyecto.is_some() && rangos::cumple(&p.rango, &x.ficha.version) != Some(false)).map(|x| x.version.clone());
                let nueva = match dormido {
                    Some(id) => Some(modrinth::version(self.d, &id).await?),
                    None => self.encontrar(&p.id, &p.rango).await?,
                };
                let Some(n) = nueva else { return Ok(false) };
                self.sumar(n, Motivo::HaceFalta, por, false).await?;
                Ok(true)
            }
            Que::PideOtra | Que::NoSeLlevan => {
                let Some(con) = p.con else { return Ok(false) };
                let suelto = v[con].ficha.id == p.id || v[con].ficha.da.contains(&p.id);
                // Tiene que servirles a todos los que lo usan, no solo al que protestó.
                let piden: Vec<String> = v.iter().enumerate().filter(|(i, _)| *i != con).flat_map(|(_, x)| &x.ficha.pide).filter(|x| x.id == p.id).map(|x| x.version.clone()).collect();
                let rompen: Vec<String> = v.iter().enumerate().filter(|(i, _)| *i != con).flat_map(|(_, x)| &x.ficha.choca).filter(|x| x.id == p.id).map(|x| x.version.clone()).collect();
                let veta = v[p.de].veta.iter().any(|x| Some(&x.0) == v[con].proyecto.as_ref());
                let sirve = |f: &Ficha| piden.iter().all(|r| rangos::cumple(r, &f.version) != Some(false)) && rompen.iter().all(|r| rangos::cumple(r, &f.version) != Some(true));
                let pr = movible(&v[con]).filter(|_| suelto && !veta);
                if let Some(pr) = pr {
                    let numero = (p.que == Que::PideOtra).then_some(p.rango.as_str());
                    if let Some(n) = self.que_cumpla(&pr, numero, sirve).await? {
                        self.sumar(n, Motivo::Cambia, por, false).await?;
                        return Ok(true);
                    }
                }
                if p.que == Que::PideOtra && !suelto {
                    if let Some(n) = self.encontrar(&p.id, &p.rango).await? {
                        self.sumar(n, Motivo::HaceFalta, por, false).await?;
                        return Ok(true);
                    }
                }
                let Some(pr) = movible(&v[p.de]).filter(|_| !veta) else { return Ok(false) };
                let (id, tiene) = (p.id.clone(), p.tiene.clone());
                let acepta = |f: &Ficha| f.pide.iter().filter(|x| x.id == id).all(|x| rangos::cumple(&x.version, &tiene) != Some(false)) && !f.choca.iter().any(|x| x.id == id && rangos::cumple(&x.version, &tiene) == Some(true));
                let Some(n) = self.que_cumpla(&pr, None, acepta).await? else { return Ok(false) };
                self.sumar(n, Motivo::Cambia, Some(v[con].ficha.nombre.clone()), false).await?;
                Ok(true)
            }
            Que::Loader => Ok(false),
        }
    }
}

pub async fn planear(d: &Descargador, r: &Rutas, perfil: &str, pedidos: &[Pedido], apagar: &[String], avance: &Avance) -> Res<Plan> {
    let mut p = perfiles::leer(r, perfil)?;
    if p.loader != Loader::Vanilla && p.loader_version.is_empty() {
        // Un perfil que nunca se abrió todavía no tiene versión: se usa la que le va a tocar.
        p.loader_version = perfiles::loader_sugerido(d, p.loader, &p.mc).await?;
    }
    let carpeta = perfiles::carpeta(r, perfil)?;
    // Sin saber de qué proyecto es cada archivo se puede planear igual: solo no se los puede cambiar de versión.
    let _ = modrinth::reconocer(d, r, perfil).await;
    let todos = tokio::task::spawn_blocking(move || mods::listar(&carpeta)).await.map_err(|e| Falla::nueva("interno").por(e))??;
    let (mut estaban, mut dormidos, mut antes) = (vec![], vec![], HashMap::new());
    let mut viejos = vec![];
    for m in todos {
        let o = m.origen.unwrap_or_default();
        let x = Puesto { ficha: m.ficha, archivo: m.archivo.clone(), proyecto: (!o.proyecto.is_empty()).then(|| o.proyecto.clone()), version: o.version, fijo: o.fijo, ..Default::default() };
        if x.proyecto.is_some() {
            antes.insert(o.proyecto, o.numero);
        }
        if m.activo {
            viejos.push(x.clone());
        }
        if m.activo && !apagar.contains(&m.archivo) { estaban.push(x) } else { dormidos.push(x) }
    }
    let loader = loaders::la_que_ven(d, r, p.loader, &p.loader_version).await?;
    let clave = |v: &[Puesto], x: &Problema| (x.que, v[x.de].archivo.clone(), x.id.clone());
    let de_antes: HashSet<_> = problemas(&viejos, &loader).iter().map(|x| clave(&viejos, x)).collect();
    let mut a = Armado { d, r, p, avance, estaban, dormidos, apagar, elegidos: BTreeMap::new(), orden: vec![], listas: HashMap::new(), probados: HashSet::new() };
    avance.etapa("mods", "");
    for x in pedidos {
        modrinth::sano(&x.proyecto)?;
        let v = match &x.version {
            Some(id) => modrinth::version(d, id).await?,
            None => modrinth::mejor(a.lista(&x.proyecto).await?).ok_or_else(|| Falla::nueva("sin_version_de_mod").con("mod", &x.proyecto).con("version", &a.p.mc))?,
        };
        a.elegidos.remove(&v.project_id);
        a.sumar(v, Motivo::Pedido, None, x.version.is_some()).await?;
    }
    let mut sin_salida = HashSet::new();
    // Lo que ya andaba mal entre mods que no se tocan no es asunto de este cambio.
    let nuevos = |v: &[Puesto]| -> Vec<Problema> { problemas(v, &loader).into_iter().filter(|x| v[x.de].nuevo || x.con.is_some_and(|c| v[c].nuevo) || !de_antes.contains(&clave(v, x))).collect() };
    for _ in 0..VUELTAS {
        let v = a.conjunto();
        let quedan = nuevos(&v);
        let mut cambio = false;
        for x in &quedan {
            let k = (x.que, v[x.de].proyecto.clone(), v[x.de].archivo.clone(), x.id.clone(), x.tiene.clone());
            if sin_salida.contains(&k) {
                continue;
            }
            if a.resolver(&v, x).await? {
                cambio = true;
                break;
            }
            sin_salida.insert(k);
        }
        if !cambio {
            break;
        }
    }
    let v = a.conjunto();
    let mut plan = Plan { choques: nuevos(&v).iter().map(|x| choque(&v, x)).collect(), ..Default::default() };
    if let Some(x) = nuevos(&v).iter().find(|x| x.que == Que::Loader) {
        let (tipo, antes) = (a.p.loader, a.p.loader_version.clone());
        let mut o = loaders::opciones(d, tipo, &a.p.mc).await?;
        o.sort_by_key(|x| !x.estable);
        // Van de la más nueva a la más vieja: si las primeras no sirven, no hay una que sirva a todos.
        for n in o.into_iter().take(INTENTOS) {
            let ven = loaders::la_que_ven(d, r, tipo, &n.version).await?;
            if v.iter().all(|m| rangos::cumple(&m.ficha.pide_loader, &ven) != Some(false)) {
                plan.loader = Some(CambioLoader { antes, a: n.version, por: v[x.de].ficha.nombre.clone() });
                plan.choques.retain(|c| c.que != Que::Loader);
                break;
            }
        }
    }
    let mut vistos = HashSet::new();
    plan.choques.retain(|c| vistos.insert((c.que, c.a.clone(), c.b.clone())));
    let quiere: Vec<String> = a.elegidos.values().filter(|e| e.motivo == Motivo::Pedido).flat_map(|e| &e.v.dependencies).filter(|x| x.dependency_type == "optional").filter_map(|x| x.project_id.clone()).filter(|q| !a.elegidos.contains_key(q) && !antes.contains_key(q)).collect::<HashSet<_>>().into_iter().collect();
    let info: HashMap<String, modrinth::Proyecto> = modrinth::proyectos(d, &a.orden.iter().cloned().chain(quiere.iter().cloned()).collect::<Vec<_>>()).await?.into_iter().map(|x| (x.id.clone(), x)).collect();
    for pr in &a.orden {
        let Some(e) = a.elegidos.get(pr) else { continue };
        let i = info.get(pr);
        plan.pasos.push(Paso {
            proyecto: pr.clone(),
            version: e.v.id.clone(),
            nombre: i.map_or_else(|| e.ficha.nombre.clone(), |x| x.title.clone()),
            icono: i.and_then(|x| x.icon_url.clone()),
            numero: e.v.version_number.clone(),
            antes: antes.get(pr).cloned(),
            tam: modrinth::principal(&e.v)?.size,
            motivo: e.motivo,
            por: e.por.clone(),
            dormido: a.duerme(pr),
        });
    }
    let aceptan = modrinth::compatibles(a.p.loader);
    plan.opcionales = quiere.iter().filter_map(|q| info.get(q)).filter(|x| x.game_versions.contains(&a.p.mc) && x.loaders.iter().any(|l| aceptan.contains(&l.as_str()))).map(|x| Opcional { proyecto: x.id.clone(), nombre: x.title.clone(), texto: x.description.clone(), icono: x.icon_url.clone() }).collect();
    plan.opcionales.sort_by(|x, y| x.nombre.cmp(&y.nombre));
    plan.opcionales.truncate(6);
    Ok(plan)
}

fn choque(v: &[Puesto], x: &Problema) -> Choque {
    let (de, con) = (&v[x.de], x.con.map(|c| &v[c]));
    let apagable = con.into_iter().chain([de]).find(|p| !p.nuevo && !p.archivo.is_empty());
    Choque {
        que: x.que,
        a: de.ficha.nombre.clone(),
        b: con.map_or_else(|| x.id.clone(), |c| c.ficha.nombre.clone()),
        pide: x.rango.clone(),
        tiene: x.tiene.clone(),
        archivo: apagable.map(|p| p.archivo.clone()),
        fijo: con.is_some_and(|c| c.fijo && !c.nuevo),
        nombre_archivo: apagable.map(|p| p.ficha.nombre.clone()).unwrap_or_default(),
    }
}

/// Aplica un plan ya mirado. Antes deja un punto para volver atrás.
pub async fn aplicar(d: &Descargador, r: &Rutas, perfil: &str, versiones: &[String], apagar: &[String], dormidos: &[String], loader: Option<&str>, avance: &Avance) -> Res<Vec<String>> {
    let carpeta = perfiles::carpeta(r, perfil)?;
    for v in versiones {
        modrinth::sano(v)?;
    }
    puntos::crear(r, perfil, "mods")?;
    let puestos = modrinth::instalar_lista(d, r, perfil, versiones, avance).await?;
    if let Some(l) = loader {
        let mut p = perfiles::leer(r, perfil)?;
        // Llega desde la interfaz y termina en direcciones y carpetas: tiene que ser una de las publicadas.
        if !loaders::opciones(d, p.loader, &p.mc).await?.iter().any(|x| x.version == l) {
            return Err(Falla::nueva("datos_rotos"));
        }
        p.loader_version = l.to_owned();
        perfiles::guardar(r, &p)?;
    }
    let indice = mods::leer_indice(&carpeta);
    for a in apagar.iter().map(|a| mods::limpio(a)).chain(indice.iter().filter(|(_, o)| dormidos.contains(&o.version)).map(|(a, _)| a.as_str())) {
        if mods::ruta(&carpeta, a)?.exists() {
            mods::alternar(&carpeta, a, false)?;
        }
    }
    Ok(puestos)
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use mods::Pide;

    fn mod_(id: &str, version: &str, pide: &[(&str, &str)], choca: &[(&str, &str)], trae: &[(&str, &str)]) -> Puesto {
        let l = |v: &[(&str, &str)]| v.iter().map(|(a, b)| Pide { id: (*a).into(), version: (*b).into() }).collect();
        Puesto { ficha: Ficha { id: id.into(), nombre: id.into(), version: version.into(), pide: l(pide), choca: l(choca), trae: l(trae), ..Default::default() }, archivo: format!("{id}.jar"), ..Default::default() }
    }

    fn ver(v: &[Puesto]) -> Vec<(Que, String)> {
        problemas(v, "0.16.0").into_iter().map(|p| (p.que, p.id)).collect()
    }

    #[test]
    fn encuentra_cada_problema() {
        let sodium = |v| mod_("sodium", v, &[], &[], &[]);
        let iris = mod_("iris", "1.8", &[("sodium", ">=0.6 <0.7")], &[], &[]);
        assert_eq!(ver(&[iris.clone()]), [(Que::Falta, "sodium".into())]);
        assert_eq!(ver(&[iris.clone(), sodium("0.6.5+mc1.21.1")]), []);
        assert_eq!(ver(&[iris.clone(), sodium("0.8")]), [(Que::PideOtra, "sodium".into())]);
        let optifabric = mod_("optifabric", "1", &[], &[("sodium", "*")], &[]);
        assert_eq!(ver(&[optifabric, sodium("0.8")]), [(Que::NoSeLlevan, "sodium".into())]);
    }

    #[test]
    fn lo_que_viene_adentro_cuenta() {
        let api = mod_("fabric-api", "0.116", &[], &[], &[("fabric-networking-api-v1", "4.3")]);
        let usa = mod_("x", "1", &[("fabric-networking-api-v1", "*")], &[], &[]);
        assert_eq!(ver(&[api, usa]), []);
        // Un mod no choca con lo que él mismo trae, ni con la copia vieja si hay una nueva suelta.
        let trae = mod_("y", "1", &[], &[("lib", "<2")], &[("lib", "1")]);
        assert_eq!(ver(&[trae.clone()]), []);
        assert_eq!(ver(&[trae, mod_("lib", "2", &[], &[], &[])]), []);
    }

    #[test]
    fn mira_el_loader() {
        let mut m = mod_("x", "1", &[], &[], &[]);
        m.ficha.pide_loader = ">=0.17".into();
        assert_eq!(ver(&[m]), [(Que::Loader, String::new())]);
    }
}
