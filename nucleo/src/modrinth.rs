use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador, resumen},
    loaders::Loader,
    mods::{self, Origen},
    perfiles::{self, Perfil},
    rangos,
    rutas::Rutas,
};
use serde::{Deserialize, Serialize};
use sha1::Sha1;
use std::{
    collections::{BTreeMap, HashSet},
    path::Path,
};

const API: &str = "https://api.modrinth.com/v2";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Hallazgos {
    pub hits: Vec<Hallazgo>,
    pub total_hits: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Hallazgo {
    pub project_id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub author: String,
    pub icon_url: Option<String>,
    pub downloads: u64,
    #[serde(default)]
    pub display_categories: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VersionMod {
    pub id: String,
    pub project_id: String,
    pub version_number: String,
    pub version_type: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub changelog: Option<String>,
    #[serde(default)]
    pub date_published: String,
    #[serde(default)]
    pub downloads: u64,
    #[serde(default)]
    pub game_versions: Vec<String>,
    #[serde(default)]
    pub loaders: Vec<String>,
    #[serde(default)]
    pub dependencies: Vec<Dependencia>,
    pub files: Vec<ArchivoMod>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Dependencia {
    pub version_id: Option<String>,
    pub project_id: Option<String>,
    pub dependency_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArchivoMod {
    pub hashes: BTreeMap<String, String>,
    pub url: String,
    pub filename: String,
    pub primary: bool,
    pub size: u64,
}

fn nombre(l: Loader) -> &'static str {
    match l {
        Loader::Vanilla => "minecraft",
        Loader::Fabric => "fabric",
        Loader::Quilt => "quilt",
        Loader::Forge => "forge",
        Loader::Neoforge => "neoforge",
    }
}

/// Quilt abre los mods de Fabric.
pub(crate) fn compatibles(l: Loader) -> Vec<&'static str> {
    if l == Loader::Quilt { vec!["quilt", "fabric"] } else { vec![nombre(l)] }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Clase {
    Mod,
    Recurso,
    Shader,
    Datos,
    Paquete,
    Servidor,
}

impl Clase {
    fn tipo(self) -> &'static str {
        match self {
            Clase::Mod => "mod",
            Clase::Recurso => "resourcepack",
            Clase::Shader => "shader",
            Clase::Datos => "datapack",
            Clase::Paquete => "modpack",
            Clase::Servidor => "minecraft_java_server",
        }
    }

    fn loaders(self, p: Option<&Perfil>) -> Vec<&'static str> {
        match self {
            Clase::Mod => p.map(|p| compatibles(p.loader)).unwrap_or_default(),
            Clase::Recurso => vec!["minecraft"],
            Clase::Shader => vec!["iris", "optifine"],
            Clase::Datos => vec!["datapack"],
            Clase::Paquete | Clase::Servidor => vec![],
        }
    }
}

/// Solo letras y números, sin el artículo: "The Twilight Forest" y "twilightforest" son el mismo.
fn pegado(s: &str) -> String {
    let b = s.to_lowercase();
    let b = b.strip_prefix("the ").or(b.strip_prefix("the-")).unwrap_or(&b);
    b.chars().filter(char::is_ascii_alphanumeric).collect()
}

/// Busca por el nombre interno. El buscador de Modrinth no separa palabras pegadas, así que "farmersdelight" no da con
/// Farmer's Delight: se compara contra los mil mods más bajados para esa versión. Es un parecido; falta mirar el archivo.
pub(crate) async fn por_nombre_interno(d: &Descargador, p: &Perfil, id: &str) -> Res<Option<Hallazgo>> {
    type Listas = std::collections::HashMap<(String, Loader), std::sync::Arc<Vec<Hallazgo>>>;
    static YA: tokio::sync::Mutex<Option<Listas>> = tokio::sync::Mutex::const_new(None);
    let mut ya = YA.lock().await;
    let clave = (p.mc.clone(), p.loader);
    let guardada = ya.get_or_insert_default().get(&clave).cloned();
    let lista = match guardada {
        Some(l) => l,
        None => {
            let partes = futures_util::future::try_join_all((0..10).map(|i| buscar_de_a(d, "", Clase::Mod, Some(p), i * 100, 100))).await?;
            let l = std::sync::Arc::new(partes.into_iter().flat_map(|h| h.hits).collect::<Vec<_>>());
            ya.get_or_insert_default().insert(clave, l.clone());
            l
        }
    };
    let id = pegado(id);
    Ok(lista.iter().find(|h| pegado(&h.slug) == id || pegado(&h.title) == id).cloned())
}

/// Sin perfil busca para cualquier versión: un modpack trae la suya.
pub async fn buscar(d: &Descargador, texto: &str, clase: Clase, p: Option<&Perfil>, desde: u32) -> Res<Hallazgos> {
    buscar_de_a(d, texto, clase, p, desde, 30).await
}

async fn buscar_de_a(d: &Descargador, texto: &str, clase: Clase, p: Option<&Perfil>, desde: u32, cuantos: u32) -> Res<Hallazgos> {
    let mut filtros = vec![vec![format!("project_type:{}", clase.tipo())]];
    // Las texturas no llevan loader en la búsqueda.
    if matches!(clase, Clase::Mod | Clase::Shader) {
        filtros.push(clase.loaders(p).iter().map(|l| format!("categories:{l}")).collect());
    }
    if let Some(p) = p {
        filtros.push(vec![format!("versions:{}", p.mc)]);
    }
    let filtros = serde_json::to_string(&filtros)?;
    let r = d
        .cliente
        .get(format!("{API}/search"))
        .query(&[("query", texto), ("facets", &filtros), ("limit", &cuantos.to_string()), ("offset", &desde.to_string()), ("index", if texto.trim().is_empty() { "downloads" } else { "relevance" })])
        .send()
        .await?
        .error_for_status()?;
    Ok(serde_json::from_slice(&r.bytes().await?)?)
}

/// Versiones de un proyecto para este perfil, de la más nueva a la más vieja.
pub async fn versiones(d: &Descargador, proyecto: &str, clase: Clase, p: Option<&Perfil>) -> Res<Vec<VersionMod>> {
    sano(proyecto)?;
    let mut filtros = vec![];
    let loaders = clase.loaders(p);
    if !loaders.is_empty() {
        filtros.push(("loaders", serde_json::to_string(&loaders)?));
    }
    if let Some(p) = p {
        filtros.push(("game_versions", serde_json::to_string(&[&p.mc])?));
    }
    let r = d
        .cliente
        .get(format!("{API}/project/{proyecto}/version"))
        .query(&filtros)
        .send()
        .await?
        .error_for_status()?;
    Ok(serde_json::from_slice(&r.bytes().await?)?)
}

pub(crate) fn sano(id: &str) -> Res<()> {
    let ok = !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_.!@$()`+,\"".contains(&b));
    if ok { Ok(()) } else { Err(Falla::nueva("datos_rotos")) }
}

pub(crate) fn mejor(v: Vec<VersionMod>) -> Option<VersionMod> {
    let i = v.iter().position(|x| x.version_type == "release").unwrap_or(0);
    v.into_iter().nth(i)
}

pub(crate) fn principal(v: &VersionMod) -> Res<&ArchivoMod> {
    v.files.iter().find(|f| f.primary).or(v.files.first()).ok_or_else(|| Falla::nueva("datos_rotos"))
}

/// Resuelve primero todo lo que hace falta y recién después toca la carpeta: si algo falta, no queda a medias.
pub async fn instalar(d: &Descargador, r: &Rutas, perfil: &str, proyecto: &str, version: Option<&str>, avance: &Avance) -> Res<Vec<String>> {
    let p = perfiles::leer(r, perfil)?;
    let carpeta = perfiles::carpeta(r, perfil)?;
    let mut indice = mods::leer_indice(&carpeta);
    // Un archivo que la persona borró a mano no cuenta como instalado.
    indice.retain(|a, _| ["", ".disabled"].iter().any(|x| mods::ruta(&carpeta, &format!("{a}{x}")).is_ok_and(|q| q.exists())));
    let mut tengo: HashSet<String> = indice.values().map(|o| o.proyecto.clone()).collect();
    let mut faltan = vec![(proyecto.to_owned(), version.map(String::from))];
    let mut elegidas = vec![];
    avance.etapa("mods", "");
    let mut primera = true;
    while let Some((pr, ver)) = faltan.pop() {
        avance.seguir()?;
        if !primera && tengo.contains(&pr) {
            continue;
        }
        let v = match ver {
            Some(v) => {
                sano(&v)?;
                d.json::<VersionMod>(&format!("{API}/version/{v}")).await?
            }
            None => mejor(versiones(d, &pr, Clase::Mod, Some(&p)).await?).ok_or_else(|| Falla::nueva("sin_version_de_mod").con("mod", &pr).con("version", &p.mc))?,
        };
        primera = false;
        tengo.insert(v.project_id.clone());
        for x in v.dependencies.iter().filter(|x| x.dependency_type == "required") {
            // La versión exacta que pide un mod puede ser de otro loader: se usa solo si no dice el proyecto.
            match (&x.project_id, &x.version_id) {
                (Some(q), _) if !tengo.contains(q) => faltan.push((q.clone(), None)),
                (None, Some(v)) => faltan.push((String::new(), Some(v.clone()))),
                _ => {}
            }
        }
        if !elegidas.iter().any(|e: &VersionMod| e.project_id == v.project_id) {
            elegidas.push(v);
        }
    }
    poner(d, r, &carpeta, indice, &elegidas, avance).await
}

/// Versiones exactas, sin buscar dependencias: así un perfil compartido queda igual al original.
/// Las que siguen publicadas: Modrinth saltea las borradas sin avisar.
pub async fn por_ids(d: &Descargador, ids: &[String]) -> Res<Vec<VersionMod>> {
    let mut v = vec![];
    for parte in ids.chunks(100) {
        let q = d.cliente.get(format!("{API}/versions")).query(&[("ids", serde_json::to_string(parte)?)]).send().await?.error_for_status()?;
        v.extend(serde_json::from_slice::<Vec<VersionMod>>(&q.bytes().await?)?);
    }
    Ok(v)
}

pub async fn instalar_lista(d: &Descargador, r: &Rutas, perfil: &str, ids: &[String], avance: &Avance) -> Res<Vec<String>> {
    let carpeta = perfiles::carpeta(r, perfil)?;
    avance.etapa("mods", "");
    let v = por_ids(d, ids).await?;
    poner(d, r, &carpeta, mods::leer_indice(&carpeta), &v, avance).await
}

async fn poner(d: &Descargador, r: &Rutas, carpeta: &Path, mut indice: mods::Indice, elegidas: &[VersionMod], avance: &Avance) -> Res<Vec<String>> {
    let espera = r.temporal().join("mods");
    let mut archivos = vec![];
    for v in elegidas {
        let f = principal(v)?;
        mods::ruta(carpeta, &f.filename)?;
        archivos.push(Archivo { url: f.url.clone(), destino: espera.join(&v.id).join(&f.filename), sha512: f.hashes.get("sha512").cloned(), sha1: f.hashes.get("sha1").cloned(), tam: Some(f.size) });
    }
    d.todos(archivos.clone(), avance).await?;
    let mut puestos = vec![];
    avance.seguir()?;
    std::fs::create_dir_all(carpeta.join("juego").join("mods"))?;
    for (v, a) in elegidas.iter().zip(&archivos) {
        let f = principal(v)?;
        let viejos: Vec<_> = indice.iter().filter(|(_, o)| o.proyecto == v.project_id).map(|(k, _)| k.clone()).collect();
        // Se borra antes de copiar: los puntos de restauración comparten el archivo, y escribir encima los cambiaría.
        for x in viejos.iter().chain([&f.filename]) {
            for q in [mods::ruta(carpeta, x)?, mods::ruta(carpeta, &format!("{x}.disabled"))?] {
                if q.exists() {
                    std::fs::remove_file(q)?;
                }
            }
            indice.remove(x);
        }
        std::fs::copy(&a.destino, mods::ruta(carpeta, &f.filename)?)?;
        indice.insert(f.filename.clone(), Origen { proyecto: v.project_id.clone(), version: v.id.clone(), numero: v.version_number.clone(), fijo: false });
        puestos.push(f.filename.clone());
        let _ = std::fs::remove_dir_all(espera.join(&v.id));
    }
    mods::guardar_indice(carpeta, &indice)?;
    apagar_repetidos(carpeta, &puestos)?;
    Ok(puestos)
}

/// Un mod que llegó arrastrado y después se instala de Modrinth quedaría dos veces, y el juego no abre.
fn apagar_repetidos(carpeta: &Path, puestos: &[String]) -> Res<()> {
    let todos = mods::listar(carpeta)?;
    let nuevos: HashSet<_> = todos.iter().filter(|m| puestos.contains(&m.archivo) && !m.ficha.id.is_empty()).map(|m| m.ficha.id.clone()).collect();
    for m in todos.iter().filter(|m| m.activo && !puestos.contains(&m.archivo) && nuevos.contains(&m.ficha.id)) {
        mods::alternar(carpeta, &m.archivo, false)?;
    }
    Ok(())
}

/// Encuentra e instala un mod por el nombre interno que pide otro mod, y comprueba que sea ese antes de dejarlo.
pub async fn instalar_por_id(d: &Descargador, r: &Rutas, perfil: &str, id: &str, rango: &str, avance: &Avance) -> Res<Vec<String>> {
    let p = perfiles::leer(r, perfil)?;
    let carpeta = perfiles::carpeta(r, perfil)?;
    let no = || Falla::nueva("no_encontre_mod").con("mod", id);
    let mut candidatos: Vec<String> = mods::listar(&carpeta)?.into_iter().filter(|m| m.ficha.id == id).filter_map(|m| m.origen).map(|o| o.proyecto).collect();
    candidatos.extend([id.to_owned(), id.replace('_', "-")]);
    candidatos.extend(buscar(d, &id.replace('_', " "), Clase::Mod, Some(&p), 0).await?.hits.into_iter().take(4).map(|h| h.project_id));
    let mut vistos = HashSet::new();
    let mut candidatos = std::collections::VecDeque::from(candidatos);
    let mut falta_mirar = true;
    let sirve = |n: &str| n.split(['+', '-', '_']).chain([n]).any(|x| rangos::cumple(rango, x) == Some(true));
    loop {
        let Some(c) = candidatos.pop_front() else {
            if !std::mem::take(&mut falta_mirar) {
                break;
            }
            candidatos.extend(por_nombre_interno(d, &p, id).await?.map(|h| h.project_id));
            continue;
        };
        if !vistos.insert(c.clone()) {
            continue;
        }
        let v = match versiones(d, &c, Clase::Mod, Some(&p)).await {
            Ok(v) => v,
            Err(e) if e.codigo == "sin_internet" => return Err(e),
            Err(_) => continue,
        };
        let libre = rango.is_empty() || rango == "*";
        let Some(elegida) = (if libre { mejor(v) } else { v.into_iter().find(|x| sirve(&x.version_number)) }) else { continue };
        let f = principal(&elegida)?;
        let prueba = Archivo { url: f.url.clone(), destino: r.temporal().join("mods").join(&elegida.id).join(&f.filename), sha512: f.hashes.get("sha512").cloned(), sha1: None, tam: Some(f.size) };
        d.uno(&prueba, avance).await?;
        // Cualquiera puede publicar un mod con un nombre parecido.
        let ficha = mods::leer_ficha(&prueba.destino)?;
        if ficha.id == id || ficha.da.iter().any(|x| x == id) {
            return instalar(d, r, perfil, &elegida.project_id, Some(&elegida.id), avance).await;
        }
    }
    Err(no())
}

pub(crate) async fn por_archivo(d: &Descargador, sha1: &[String]) -> Res<BTreeMap<String, VersionMod>> {
    por_resumen(d, "version_files", serde_json::json!({ "hashes": sha1, "algorithm": "sha1" })).await
}

async fn por_resumen(d: &Descargador, camino: &str, cuerpo: serde_json::Value) -> Res<BTreeMap<String, VersionMod>> {
    let r = d.cliente.post(format!("{API}/{camino}")).json(&cuerpo).send().await?.error_for_status()?;
    Ok(serde_json::from_slice(&r.bytes().await?)?)
}

fn resumenes(perfil: &Path, sirve: impl Fn(&str) -> bool) -> Res<BTreeMap<String, String>> {
    let mut v = BTreeMap::new();
    for m in mods::listar(perfil)?.into_iter().filter(|m| sirve(mods::limpio(&m.archivo))) {
        v.insert(resumen::<Sha1>(&mods::ruta(perfil, &m.archivo)?)?, mods::limpio(&m.archivo).to_owned());
    }
    Ok(v)
}

/// Reconoce los mods que llegaron sueltos, por el contenido y no por el nombre.
pub async fn reconocer(d: &Descargador, r: &Rutas, perfil: &str) -> Res<usize> {
    let carpeta = perfiles::carpeta(r, perfil)?;
    let mut indice = mods::leer_indice(&carpeta);
    let v = resumenes(&carpeta, |a| !indice.contains_key(a))?;
    if v.is_empty() {
        return Ok(0);
    }
    let hallados = por_archivo(d, &v.keys().cloned().collect::<Vec<_>>()).await?;
    let n = hallados.len();
    for (h, x) in hallados {
        if let Some(a) = v.get(&h) {
            indice.insert(a.clone(), Origen { proyecto: x.project_id, version: x.id, numero: x.version_number, fijo: false });
        }
    }
    mods::guardar_indice(&carpeta, &indice)?;
    Ok(n)
}

/// Cómo se entra a un servidor publicado en Modrinth.
#[derive(Debug, Clone, Deserialize)]
pub struct Entrada {
    pub address: String,
    pub content: Option<Pide>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Pide {
    Modpack { project_id: String, version_id: Option<String> },
    Vanilla {
        #[serde(default)]
        supported_game_versions: Vec<String>,
        recommended_game_version: Option<String>,
    },
    #[serde(other)]
    Otro,
}

/// La dirección solo está en la API nueva, que todavía puede cambiar: si cambia, falla este botón y nada más.
pub async fn servidor(d: &Descargador, proyecto: &str) -> Res<(String, Entrada)> {
    #[derive(Deserialize)]
    struct Nuevo {
        name: String,
        minecraft_java_server: Option<Entrada>,
    }
    sano(proyecto)?;
    let n: Nuevo = d.json(&format!("https://api.modrinth.com/v3/project/{proyecto}")).await?;
    Ok((n.name, n.minecraft_java_server.filter(|s| !s.address.trim().is_empty()).ok_or_else(|| Falla::nueva("servidor_sin_direccion"))?))
}

#[derive(Debug, Clone, Serialize)]
pub struct Novedad {
    pub archivo: String,
    pub proyecto: String,
    pub version: String,
    pub de: String,
    pub a: String,
}

pub async fn novedades(d: &Descargador, r: &Rutas, perfil: &str) -> Res<Vec<Novedad>> {
    let p = perfiles::leer(r, perfil)?;
    let carpeta = perfiles::carpeta(r, perfil)?;
    let indice = mods::leer_indice(&carpeta);
    let v = resumenes(&carpeta, |a| indice.get(a).is_some_and(|o| !o.fijo))?;
    if v.is_empty() {
        return Ok(vec![]);
    }
    let q = serde_json::json!({ "hashes": v.keys().collect::<Vec<_>>(), "algorithm": "sha1", "loaders": compatibles(p.loader), "game_versions": [p.mc], "version_types": ["release"] });
    let mut sale = vec![];
    for (h, x) in por_resumen(d, "version_files/update", q).await? {
        let Some((a, o)) = v.get(&h).and_then(|a| indice.get(a).map(|o| (a, o))) else { continue };
        if o.version != x.id {
            sale.push(Novedad { archivo: a.clone(), proyecto: x.project_id, version: x.id, de: o.numero.clone(), a: x.version_number });
        }
    }
    Ok(sale)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Proyecto {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    #[serde(default)]
    pub body: String,
    pub icon_url: Option<String>,
    pub downloads: u64,
    #[serde(default)]
    pub followers: u64,
    #[serde(default)]
    pub updated: String,
    pub license: Option<Licencia>,
    pub source_url: Option<String>,
    pub issues_url: Option<String>,
    pub wiki_url: Option<String>,
    pub discord_url: Option<String>,
    #[serde(default)]
    pub client_side: String,
    #[serde(default)]
    pub server_side: String,
    #[serde(default)]
    pub gallery: Vec<Foto>,
    #[serde(default)]
    pub loaders: Vec<String>,
    #[serde(default)]
    pub game_versions: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Licencia {
    pub id: String,
    #[serde(default)]
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Foto {
    pub url: String,
    pub title: Option<String>,
    #[serde(default)]
    pub featured: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Necesita {
    pub proyecto: String,
    pub nombre: String,
    pub texto: String,
    pub icono: Option<String>,
    pub tipo: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Completo {
    pub proyecto: Proyecto,
    pub autores: Vec<String>,
    /// Solo las que sirven para este perfil.
    pub versiones: Vec<VersionMod>,
    pub dependencias: Vec<Necesita>,
}

pub async fn proyectos(d: &Descargador, ids: &[String]) -> Res<Vec<Proyecto>> {
    let mut v = vec![];
    for parte in ids.chunks(100) {
        let q = d.cliente.get(format!("{API}/projects")).query(&[("ids", serde_json::to_string(parte)?)]).send().await?.error_for_status()?;
        v.extend(serde_json::from_slice::<Vec<Proyecto>>(&q.bytes().await?)?);
    }
    Ok(v)
}

pub(crate) async fn version(d: &Descargador, id: &str) -> Res<VersionMod> {
    sano(id)?;
    d.json(&format!("{API}/version/{id}")).await
}

/// Todo lo que se muestra en la ficha de un proyecto.
pub async fn completo(d: &Descargador, proyecto: &str, clase: Clase, p: Option<&Perfil>) -> Res<Completo> {
    #[derive(Deserialize)]
    struct Usuario {
        username: String,
    }
    #[derive(Deserialize)]
    struct Miembro {
        user: Usuario,
        #[serde(default)]
        ordering: i64,
    }
    sano(proyecto)?;
    let (base, gente) = (format!("{API}/project/{proyecto}"), format!("{API}/project/{proyecto}/members"));
    let (ficha, miembros, versiones) = tokio::join!(d.json::<Proyecto>(&base), d.json::<Vec<Miembro>>(&gente), versiones(d, proyecto, clase, p));
    let (ficha, versiones) = (ficha?, versiones?);
    let mut miembros = miembros.unwrap_or_default();
    miembros.sort_by_key(|m| m.ordering);
    let deps = mejor(versiones.clone()).map(|v| v.dependencies).unwrap_or_default();
    let ids: Vec<String> = deps.iter().filter_map(|x| x.project_id.clone()).collect();
    let hallados = proyectos(d, &ids).await?;
    let dependencias = deps.iter().filter_map(|x| hallados.iter().find(|h| Some(&h.id) == x.project_id.as_ref()).map(|h| Necesita { proyecto: h.id.clone(), nombre: h.title.clone(), texto: h.description.clone(), icono: h.icon_url.clone(), tipo: x.dependency_type.clone() })).collect();
    Ok(Completo { proyecto: ficha, autores: miembros.into_iter().take(4).map(|m| m.user.username).collect(), versiones, dependencias })
}
