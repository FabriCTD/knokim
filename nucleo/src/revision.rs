//! Antes de entrar a un servidor: qué le falta al perfil, qué le sobra y si es la misma versión.
//! Forge manda su lista de mods. NeoForge solo dice que usa mods y Fabric ni eso: de esos se aprende leyendo por qué no dejaron entrar.
use crate::{
    Res,
    descargas::{Avance, Descargador},
    historial,
    loaders::Loader,
    mods::{self, Mod}, modrinth, perfiles, puntos,
    rutas::{Rutas, escribir},
    servidores, versiones,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{BTreeMap, BTreeSet, HashSet},
    path::{Path, PathBuf},
    time::SystemTime,
};

const BASICOS: [&str; 9] = ["minecraft", "forge", "neoforge", "fml", "mcp", "fabricloader", "fabric-loader", "quilt_loader", "java"];
/// Programas de servidor que no cargan mods. Un servidor con Fabric se presenta igual que uno sin nada, así que esos no dicen nada.
const SIN_MODS: [&str; 11] = ["paper", "spigot", "purpur", "folia", "pufferfish", "craftbukkit", "velocity", "bungeecord", "waterfall", "leaves", "minestom"];

/// Lo que cuenta un servidor de sí mismo sin entrar.
#[derive(Debug, Default, PartialEq)]
struct Anuncio {
    version: String,
    protocolo: i64,
    loader: Option<Loader>,
    /// Cada mod con su versión. Vacía es que no hace falta tenerlo para entrar.
    mods: Option<BTreeMap<String, String>>,
    sin_mods: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Falta {
    pub id: String,
    /// La que usa el servidor, si la dijo.
    pub version: String,
    #[serde(default)]
    pub nombre: String,
    #[serde(default)]
    pub icono: Option<String>,
    /// Ya está en el perfil, apagado.
    #[serde(default)]
    pub apagado: Option<String>,
    /// La que hay en el perfil, cuando no es la misma.
    #[serde(default)]
    pub tiene: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Sobra {
    pub archivo: String,
    pub nombre: String,
    /// Según su autor, solo cambia lo que ve quien lo tiene.
    pub visual: bool,
    /// Archivos que dejan de andar sin este.
    pub lo_usan: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct Otra {
    pub mc: String,
    /// El que pide el servidor. Nada es que no dijo o que da igual.
    pub loader: Option<Loader>,
    /// El que conviene para un perfil nuevo.
    pub crear: Loader,
}

#[derive(Debug, Default, Serialize)]
pub struct Revision {
    /// Hace falta otro perfil: cambiar la versión de este le rompería los mundos.
    pub otra: Option<Otra>,
    pub faltan: Vec<Falta>,
    pub distintos: Vec<Falta>,
    pub sobran: Vec<Sobra>,
    /// Usa mods, pero no dice cuáles.
    pub no_dice: bool,
}

/// Forge mete binario en un texto: 15 bits por letra, y las dos primeras dicen el largo.
fn desempacar(s: &str) -> Option<Vec<u8>> {
    let mut l = s.chars().map(|c| c as u32);
    let largo = (l.next()? | l.next()? << 15) as usize;
    if largo > 1 << 20 {
        return None;
    }
    let (mut b, mut pila, mut n) = (Vec::with_capacity(largo), 0u32, 0);
    for c in l {
        pila |= (c & 0x7fff) << n;
        n += 15;
        while n >= 8 {
            b.push(pila as u8);
            pila >>= 8;
            n -= 8;
        }
    }
    if n > 0 {
        b.push(pila as u8);
    }
    b.truncate(largo);
    (b.len() == largo).then_some(b)
}

struct Lector<'a>(&'a [u8]);

impl<'a> Lector<'a> {
    fn tomar(&mut self, n: usize) -> Option<&'a [u8]> {
        let (a, b) = self.0.split_at_checked(n)?;
        self.0 = b;
        Some(a)
    }
    fn varint(&mut self) -> Option<u32> {
        let mut n = 0;
        for i in 0..5 {
            let b = self.tomar(1)?[0];
            n |= u32::from(b & 0x7f) << (7 * i);
            if b & 0x80 == 0 {
                return Some(n);
            }
        }
        None
    }
    fn texto(&mut self) -> Option<String> {
        let n = self.varint()? as usize;
        String::from_utf8(self.tomar(n)?.to_vec()).ok()
    }
}

/// La lista de mods, y si vino cortada por larga.
fn mods_de_forge(d: &str) -> Option<(BTreeMap<String, String>, bool)> {
    let b = desempacar(d)?;
    let mut l = Lector(&b);
    let cortada = l.tomar(1)?[0] != 0;
    let n = l.tomar(2)?;
    let mut v = BTreeMap::new();
    for _ in 0..u16::from_be_bytes([n[0], n[1]]) {
        let marca = l.varint()?;
        let id = l.texto()?;
        let version = if marca & 1 == 1 { String::new() } else { l.texto()? };
        for _ in 0..marca >> 1 {
            l.texto()?;
            l.texto()?;
            l.tomar(1)?;
        }
        v.insert(id, version);
    }
    Some((v, cortada))
}

fn entender(v: &Value) -> Anuncio {
    let version = servidores::sin_colores(v["version"]["name"].as_str().unwrap_or_default());
    let baja = version.to_lowercase();
    let mut a = Anuncio { protocolo: v["version"]["protocol"].as_i64().unwrap_or(-1), sin_mods: SIN_MODS.iter().any(|x| baja.contains(x)), version, ..Default::default() };
    let lista = |l: &Value, id: &str, ver: &str| -> BTreeMap<String, String> {
        // Los que solo hacen falta en el servidor mandan un texto fijo en vez de la versión.
        let limpia = |s: &str| if s.starts_with("OHNOES") || s == "SERVER_ONLY" || s == "IGNORESERVERONLY" { String::new() } else { s.to_owned() };
        l.as_array().into_iter().flatten().filter_map(|m| Some((m[id].as_str()?.to_owned(), limpia(m[ver].as_str().unwrap_or_default())))).collect()
    };
    let f = &v["forgeData"];
    if f.is_object() {
        a.loader = Some(Loader::Forge);
        let (m, cortada) = match f["d"].as_str() {
            Some(d) => mods_de_forge(d).unwrap_or_else(|| (BTreeMap::new(), true)),
            None => (lista(&f["mods"], "modId", "modmarker"), f["truncated"] == true),
        };
        a.mods = (!cortada || !m.is_empty()).then_some(m);
        // Con la lista cortada no se puede decir que algo sobre, pero lo que figura sí hace falta.
        a.sin_mods = false;
        if cortada {
            a.mods = a.mods.map(|mut m| {
                m.insert(String::new(), String::new());
                m
            });
        }
    } else if v["modinfo"]["modList"].is_array() {
        a.loader = Some(Loader::Forge);
        a.mods = Some(lista(&v["modinfo"]["modList"], "modid", "version"));
    } else if v["isModded"] == true {
        a.loader = Some(Loader::Neoforge);
    }
    a
}

/// El número con el que se presenta esta versión, que está adentro del juego. Antes de la primera partida no se sabe.
fn protocolo_de(r: &Rutas, mc: &str) -> Option<i64> {
    let f = std::fs::File::open(r.versiones().join(mc).join(format!("{mc}.jar"))).ok()?;
    let mut z = zip::ZipArchive::new(std::io::BufReader::new(f)).ok()?;
    let v: Value = serde_json::from_reader(z.by_name("version.json").ok()?).ok()?;
    v["protocol_version"].as_i64()
}

/// Las versiones de Minecraft que nombra un servidor: "Paper 1.21.4", "Velocity 1.7.2-1.21.4".
fn versiones_en(texto: &str) -> Vec<String> {
    texto
        .split(|c: char| !c.is_ascii_digit() && c != '.')
        .map(|x| x.trim_matches('.'))
        .filter(|x| x.contains('.'))
        .map(String::from)
        .collect()
}

fn nombres(m: &Mod) -> impl Iterator<Item = &str> {
    std::iter::once(m.ficha.id.as_str()).chain(m.ficha.da.iter().map(String::as_str)).chain(m.ficha.trae.iter().map(|x| x.id.as_str())).filter(|x| !x.is_empty())
}

/// Otra forma de escribir lo mismo no es otra versión, y un marcador propio del mod no se puede comparar.
fn distinta(a: &str, b: &str) -> bool {
    let de_numeros = |v: &str| v.matches('.').count() > 0 && v.starts_with(|c: char| c.is_ascii_digit());
    de_numeros(a) && de_numeros(b) && !a.contains(b) && !b.contains(a)
}

fn comparar(a: &Anuncio, aprendidos: &BTreeSet<String>, lista: &[Mod]) -> (Vec<Falta>, Vec<Falta>, Vec<usize>) {
    let puestos: HashSet<&str> = lista.iter().filter(|m| m.activo).flat_map(nombres).collect();
    let vacio = BTreeMap::new();
    let suyos = a.mods.as_ref().unwrap_or(&vacio);
    let (mut faltan, mut distintos) = (vec![], vec![]);
    let pide = suyos.iter().filter(|(_, v)| !v.is_empty()).map(|(i, v)| (i.as_str(), v.as_str())).chain(aprendidos.iter().filter(|i| !suyos.contains_key(*i)).map(|i| (i.as_str(), "")));
    for (id, version) in pide.filter(|(i, _)| !BASICOS.contains(&i.to_lowercase().as_str())) {
        let falta = Falta { id: id.into(), version: version.into(), nombre: String::new(), icono: None, apagado: None, tiene: None };
        if !puestos.contains(id) {
            let apagado = lista.iter().find(|m| !m.activo && nombres(m).any(|n| n == id)).map(|m| m.archivo.clone());
            faltan.push(Falta { apagado, ..falta });
        } else if let Some(m) = lista.iter().find(|m| m.activo && m.ficha.id == id && distinta(&m.ficha.version, version)) {
            distintos.push(Falta { tiene: Some(m.ficha.version.clone()), ..falta });
        }
    }
    let completa = a.mods.as_ref().is_some_and(|m| !m.contains_key(""));
    let mut sobran: Vec<usize> = if completa || a.sin_mods { (0..lista.len()).filter(|i| lista[*i].activo && !lista[*i].ficha.id.is_empty() && !nombres(&lista[*i]).any(|n| suyos.contains_key(n))).collect() } else { vec![] };
    // Una librería que necesita un mod que se queda no está de más.
    loop {
        let quedan: Vec<_> = (0..lista.len()).filter(|i| lista[*i].activo && !sobran.contains(i)).collect();
        let antes = sobran.len();
        sobran.retain(|i| !quedan.iter().any(|q| lista[*q].ficha.pide.iter().any(|p| nombres(&lista[*i]).any(|n| n == p.id))));
        if sobran.len() == antes {
            break;
        }
    }
    (faltan, distintos, sobran)
}

fn archivo(perfil: &Path) -> PathBuf {
    perfil.join("servidores.json")
}

type Aprendido = BTreeMap<String, BTreeSet<String>>;

fn leer_aprendido(perfil: &Path) -> Aprendido {
    std::fs::read(archivo(perfil)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub async fn revisar(d: &Descargador, r: &Rutas, perfil: &str, direccion: &str) -> Res<Revision> {
    let p = perfiles::leer(r, perfil)?;
    let carpeta = perfiles::carpeta(r, perfil)?;
    let mio = protocolo_de(r, &p.mc);
    let a = entender(&servidores::interrogar(direccion, mio.unwrap_or(-1)).await?.0);
    let aprendidos = leer_aprendido(&carpeta).remove(direccion).unwrap_or_default();

    let mut nombradas = versiones_en(&a.version);
    if !nombradas.contains(&p.mc) && mio.map_or(nombradas.len() == 1, |m| a.protocolo > 0 && a.protocolo != m) {
        // "Velocity 3.4" también parece una versión: solo cuentan las que existen.
        let hay = versiones::catalogo(d, r).await?;
        nombradas.retain(|v| hay.versions.iter().any(|x| x.id == *v));
        if let Some(mc) = nombradas.pop() {
            // A un servidor de plugins se entra sin nada; Fabric se deja porque es el de quien juega con mods visuales.
            let crear = a.loader.unwrap_or(if a.sin_mods && matches!(p.loader, Loader::Forge | Loader::Neoforge) { Loader::Vanilla } else { p.loader });
            return Ok(Revision { otra: Some(Otra { mc, loader: a.loader, crear }), ..Default::default() });
        }
    }
    let pide_loader = match a.loader {
        // NeoForge 1.20.1 todavía se presentaba como Forge.
        Some(Loader::Forge) if p.loader == Loader::Neoforge && p.mc == "1.20.1" => None,
        Some(Loader::Forge) if a.mods.as_ref().is_some_and(|m| !m.iter().any(|(i, v)| !v.is_empty() && !BASICOS.contains(&i.to_lowercase().as_str()))) => None,
        x => x,
    };
    if let Some(loader) = pide_loader.filter(|l| *l != p.loader) {
        return Ok(Revision { otra: Some(Otra { mc: p.mc, loader: Some(loader), crear: loader }), ..Default::default() });
    }

    // Sin internet igual se compara: solo falta saber los nombres.
    let _ = modrinth::reconocer(d, r, perfil).await;
    let lista = mods::listar(&carpeta)?;
    let (mut faltan, mut distintos, sobran) = comparar(&a, &aprendidos, &lista);
    // En Modrinth el nombre corto del proyecto suele ser el mismo que usa el mod.
    let cortos: Vec<String> = faltan.iter().chain(&distintos).map(|f| f.id.replace('_', "-")).collect();
    let proyectos: Vec<String> = sobran.iter().filter_map(|i| lista[*i].origen.as_ref().map(|o| o.proyecto.clone())).collect();
    let (hallados, mios) = tokio::join!(modrinth::proyectos(d, &cortos), modrinth::proyectos(d, &proyectos));
    let (hallados, mios) = (hallados.unwrap_or_default(), mios.unwrap_or_default());
    for f in faltan.iter_mut().chain(&mut distintos) {
        let x = hallados.iter().find(|h| h.slug.eq_ignore_ascii_case(&f.id.replace('_', "-")));
        f.nombre = lista.iter().find(|m| m.ficha.id == f.id).map(|m| m.ficha.nombre.clone()).or(x.map(|x| x.title.clone())).unwrap_or_else(|| f.id.clone());
        f.icono = x.and_then(|x| x.icon_url.clone());
        if x.is_none() && let Ok(Some(h)) = modrinth::por_nombre_interno(d, &p, &f.id).await {
            if f.nombre == f.id {
                f.nombre = h.title;
            }
            f.icono = h.icon_url;
        }
    }
    let sobran = sobran
        .into_iter()
        .filter_map(|i| {
            let m = &lista[i];
            let x = m.origen.as_ref().and_then(|o| mios.iter().find(|x| x.id == o.proyecto));
            // Un servidor sin mods nunca tiene ninguno: solo importa el que necesita estar en los dos lados.
            if a.sin_mods && x.is_none_or(|x| x.server_side != "required") {
                return None;
            }
            let lo_usan = lista.iter().filter(|o| o.activo && o.archivo != m.archivo && o.ficha.pide.iter().any(|p| nombres(m).any(|n| n == p.id))).map(|o| o.archivo.clone()).collect();
            Some(Sobra { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone(), visual: x.is_some_and(|x| x.server_side == "unsupported"), lo_usan })
        })
        .collect();
    Ok(Revision { otra: None, faltan, distintos, sobran, no_dice: a.loader == Some(Loader::Neoforge) })
}

/// Deja el perfil listo para entrar. Devuelve los que no se encontraron.
pub async fn preparar(d: &Descargador, r: &Rutas, perfil: &str, poner: &[Falta], apagar: &[String], avance: &Avance) -> Res<Vec<String>> {
    let carpeta = perfiles::carpeta(r, perfil)?;
    puntos::crear(r, perfil, "servidor")?;
    for a in apagar {
        if mods::ruta(&carpeta, a)?.exists() {
            mods::alternar(&carpeta, a, false)?;
        }
    }
    let mut no = vec![];
    for f in poner {
        if let Some(a) = &f.apagado {
            mods::alternar(&carpeta, a, true)?;
            continue;
        }
        // Otro de la lista pudo traerlo adentro o como dependencia.
        if f.tiene.is_none() && mods::listar(&carpeta)?.iter().any(|m| m.activo && nombres(m).any(|n| n == f.id)) {
            continue;
        }
        let exacta = if f.version.is_empty() { Ok(vec![]) } else { modrinth::instalar_por_id(d, r, perfil, &f.id, &format!("[{}]", f.version), avance).await };
        let hecho = match exacta {
            Ok(v) if !v.is_empty() => Ok(v),
            Err(e) if e.codigo != "no_encontre_mod" => Err(e),
            // Mejor la última que ninguna: casi siempre se entienden.
            _ if f.tiene.is_none() => modrinth::instalar_por_id(d, r, perfil, &f.id, "*", avance).await,
            x => x,
        };
        match hecho {
            Ok(_) => {}
            Err(e) if matches!(e.codigo, "no_encontre_mod" | "sin_version_de_mod") => no.push(f.id.clone()),
            Err(e) => return Err(e),
        }
    }
    Ok(no)
}

/// Por qué no dejó entrar el servidor, según lo que escribió cada loader.
fn rechazo(texto: &str) -> Option<(String, BTreeSet<String>)> {
    let mut donde = None;
    let mut ids = BTreeSet::new();
    for l in texto.lines() {
        if let Some(d) = historial::conexion(l) {
            // Entrar a otro servidor en la misma partida borra lo del anterior.
            (donde, ids) = (Some(d), BTreeSet::new());
        }
        let trozo = |a: &str, b: &str| l.split_once(a).and_then(|x| x.1.split_once(b)).map(|x| x.0);
        let hallado = if l.contains("is missing from local registry") {
            trozo("Registry entry (", ")")
        } else if l.contains("failed to connect") {
            trozo("Channel [", "]")
        } else {
            trozo("unknown remote registry (", ")").or_else(|| trozo("Channels [", "] rejected their client side"))
        };
        for x in hallado.into_iter().flat_map(|x| x.split(',')) {
            if let Some((id, _)) = x.trim().split_once(':') {
                ids.insert(id.to_owned());
            }
        }
    }
    Some((donde?, ids))
}

/// Después de jugar: anota qué pedía el servidor que no dejó entrar. Devuelve su dirección si falta algo.
pub fn aprender(perfil: &Path, desde: SystemTime) -> Res<Option<String>> {
    let a = perfil.join("juego/logs/latest.log");
    if !a.metadata().and_then(|m| m.modified()).is_ok_and(|m| m >= desde) {
        return Ok(None);
    }
    let Some((donde, mut ids)) = rechazo(&String::from_utf8_lossy(&std::fs::read(a)?)) else { return Ok(None) };
    let lista = mods::listar(perfil)?;
    let puestos: HashSet<&str> = lista.iter().filter(|m| m.activo).flat_map(nombres).collect();
    ids.retain(|i| !puestos.contains(i.as_str()) && !BASICOS.contains(&i.as_str()));
    if ids.is_empty() {
        return Ok(None);
    }
    let mut g = leer_aprendido(perfil);
    g.entry(donde.clone()).or_default().extend(ids);
    escribir(&archivo(perfil), &serde_json::to_vec(&g)?)?;
    Ok(Some(donde))
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use crate::mods::{Ficha, Pide};
    use serde_json::json;

    fn empacar(b: &[u8]) -> String {
        let mut s: String = [b.len() as u32 & 0x7fff, b.len() as u32 >> 15].iter().filter_map(|c| char::from_u32(*c)).collect();
        let (mut pila, mut n) = (0u32, 0);
        for x in b {
            if n >= 15 {
                s.push(char::from_u32(pila & 0x7fff).unwrap());
                pila >>= 15;
                n -= 15;
            }
            pila |= u32::from(*x) << n;
            n += 8;
        }
        if n > 0 {
            s.push(char::from_u32(pila & 0x7fff).unwrap());
        }
        s
    }

    fn mod_(id: &str, version: &str, activo: bool, pide: &[&str]) -> Mod {
        let pide = pide.iter().map(|p| Pide { id: (*p).into(), version: "*".into() }).collect();
        Mod { archivo: format!("{id}.jar"), activo, tam: 1, origen: None, ficha: Ficha { id: id.into(), nombre: id.into(), version: version.into(), pide, ..Default::default() } }
    }

    #[test]
    fn entiende_la_lista_empacada_de_forge() {
        let mut b = vec![0, 0, 2];
        let texto = |b: &mut Vec<u8>, s: &str| {
            b.push(s.len() as u8);
            b.extend(s.as_bytes());
        };
        b.push(1 << 1);
        texto(&mut b, "create");
        texto(&mut b, "6.0.4");
        texto(&mut b, "main");
        texto(&mut b, "1");
        b.push(1);
        b.push(1);
        texto(&mut b, "spark");
        b.push(0);
        let a = entender(&json!({ "version": { "name": "1.20.1", "protocol": 763 }, "forgeData": { "fmlNetworkVersion": 3, "mods": [], "d": empacar(&b) } }));
        assert_eq!(a.loader, Some(Loader::Forge));
        assert_eq!(a.mods.unwrap(), BTreeMap::from([("create".into(), "6.0.4".into()), ("spark".into(), String::new())]));
        for roto in ["", "a", "\u{7fff}\u{7fff}xx", "\u{10}\u{0}a"] {
            assert!(mods_de_forge(roto).is_none());
        }
    }

    #[test]
    fn distingue_cada_servidor() {
        let viejo = entender(&json!({ "version": { "name": "1.12.2", "protocol": 340 }, "modinfo": { "type": "FML", "modList": [{ "modid": "jei", "version": "4.16" }] } }));
        assert_eq!(viejo.mods.unwrap()["jei"], "4.16");
        assert_eq!(entender(&json!({ "version": { "name": "1.21.1", "protocol": 767 }, "isModded": true })).loader, Some(Loader::Neoforge));
        assert!(entender(&json!({ "version": { "name": "§aPaper 1.21.4", "protocol": 769 } })).sin_mods);
        let fabric = entender(&json!({ "version": { "name": "1.21.1", "protocol": 767 } }));
        assert!(!fabric.sin_mods && fabric.loader.is_none() && fabric.mods.is_none());
        assert_eq!(versiones_en("Velocity 1.7.2-1.21.4"), ["1.7.2", "1.21.4"]);
    }

    #[test]
    fn compara_lo_que_falta_y_lo_que_sobra() {
        let lista = [mod_("create", "0.5.1", true, &["lib"]), mod_("jei", "1.0", false, &[]), mod_("lib", "1", true, &[]), mod_("minimapa", "2.0", true, &["dibujo"]), mod_("dibujo", "1", true, &[])];
        let suyos = BTreeMap::from([("create", "6.0.4"), ("jei", "1.0"), ("minecraft", "1.20.1"), ("spark", ""), ("nuevo", "3.1")].map(|(a, b)| (a.to_owned(), b.to_owned())));
        let a = Anuncio { mods: Some(suyos), ..Default::default() };
        let (f, d, s) = comparar(&a, &BTreeSet::new(), &lista);
        assert_eq!(f.iter().map(|x| (x.id.as_str(), x.apagado.as_deref())).collect::<Vec<_>>(), [("jei", Some("jei.jar")), ("nuevo", None)]);
        assert_eq!(d.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(), ["create"]);
        assert_eq!(s, [3, 4]);
        // Sin lista no se inventa que algo sobre; lo aprendido sí se pide.
        let (f, _, s) = comparar(&Anuncio::default(), &BTreeSet::from(["nuevo".to_owned(), "lib".to_owned()]), &lista);
        assert_eq!((f.len(), f[0].id.as_str(), s.len()), (1, "nuevo", 0));
    }

    #[test]
    fn aprende_de_cada_rechazo() {
        let t = "[20:00:00] [Server Connector #1/INFO]: Connecting to otro.com, 25565\n[20:00:01] [x/ERROR]: Registry entry (viejo:a) is missing from local registry (minecraft:item)\n\
            [20:01:00] [Server Connector #2/INFO]: Connecting to mc.uno.com, 25570\n[20:01:01] [x/ERROR]: Registry entry (farmersdelight:stove) is missing from local registry (minecraft:block)\n\
            [20:01:01] [x/WARN]: Channel [create:main] failed to connect: This channel is missing\n[20:01:02] [x/ERROR]: Channels [jei:a,jei:b] rejected their client side version number\n";
        let (d, ids) = rechazo(t).unwrap();
        assert_eq!((d.as_str(), ids.into_iter().collect::<Vec<_>>().join(" ").as_str()), ("mc.uno.com:25570", "create farmersdelight jei"));
    }
}
