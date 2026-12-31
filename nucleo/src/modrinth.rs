use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador, resumen},
    loaders::Loader,
    mods::{self, Origen},
    perfiles::{self, Perfil},
    rutas::Rutas,
};
use serde::{Deserialize, Serialize};
use sha1::Sha1;
use std::collections::{BTreeMap, HashSet};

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
fn compatibles(l: Loader) -> Vec<&'static str> {
    if l == Loader::Quilt { vec!["quilt", "fabric"] } else { vec![nombre(l)] }
}

pub async fn buscar(d: &Descargador, texto: &str, p: &Perfil, desde: u32) -> Res<Hallazgos> {
    let loaders: Vec<_> = compatibles(p.loader).iter().map(|l| format!("categories:{l}")).collect();
    let filtros = serde_json::json!([["project_type:mod"], loaders, [format!("versions:{}", p.mc)]]).to_string();
    let r = d
        .cliente
        .get(format!("{API}/search"))
        .query(&[("query", texto), ("facets", &filtros), ("limit", "30"), ("offset", &desde.to_string()), ("index", if texto.trim().is_empty() { "downloads" } else { "relevance" })])
        .send()
        .await?
        .error_for_status()?;
    Ok(serde_json::from_slice(&r.bytes().await?)?)
}

/// Versiones de un proyecto para este perfil, de la más nueva a la más vieja.
pub async fn versiones(d: &Descargador, proyecto: &str, p: &Perfil) -> Res<Vec<VersionMod>> {
    sano(proyecto)?;
    let r = d
        .cliente
        .get(format!("{API}/project/{proyecto}/version"))
        .query(&[("loaders", serde_json::to_string(&compatibles(p.loader))?), ("game_versions", serde_json::to_string(&[&p.mc])?)])
        .send()
        .await?
        .error_for_status()?;
    Ok(serde_json::from_slice(&r.bytes().await?)?)
}

fn sano(id: &str) -> Res<()> {
    let ok = !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_.!@$()`+,\"".contains(&b));
    if ok { Ok(()) } else { Err(Falla::nueva("datos_rotos")) }
}

fn mejor(v: Vec<VersionMod>) -> Option<VersionMod> {
    let i = v.iter().position(|x| x.version_type == "release").unwrap_or(0);
    v.into_iter().nth(i)
}

fn principal(v: &VersionMod) -> Res<&ArchivoMod> {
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
            None => mejor(versiones(d, &pr, &p).await?).ok_or_else(|| Falla::nueva("sin_version_de_mod").con("mod", &pr).con("version", &p.mc))?,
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
    let espera = r.temporal().join("mods");
    let mut archivos = vec![];
    for v in &elegidas {
        let f = principal(v)?;
        mods::ruta(&carpeta, &f.filename)?;
        archivos.push(Archivo { url: f.url.clone(), destino: espera.join(&v.id).join(&f.filename), sha512: f.hashes.get("sha512").cloned(), sha1: f.hashes.get("sha1").cloned(), tam: Some(f.size) });
    }
    d.todos(archivos.clone(), avance).await?;
    let mut puestos = vec![];
    std::fs::create_dir_all(carpeta.join("juego").join("mods"))?;
    for (v, a) in elegidas.iter().zip(&archivos) {
        let f = principal(v)?;
        let viejos: Vec<_> = indice.iter().filter(|(_, o)| o.proyecto == v.project_id).map(|(k, _)| k.clone()).collect();
        std::fs::copy(&a.destino, mods::ruta(&carpeta, &f.filename)?)?;
        for x in viejos.iter().filter(|x| **x != f.filename) {
            for q in [mods::ruta(&carpeta, x)?, mods::ruta(&carpeta, &format!("{x}.disabled"))?] {
                if q.exists() {
                    std::fs::remove_file(q)?;
                }
            }
            indice.remove(x);
        }
        indice.insert(f.filename.clone(), Origen { proyecto: v.project_id.clone(), version: v.id.clone(), numero: v.version_number.clone(), fijo: false });
        puestos.push(f.filename.clone());
        let _ = std::fs::remove_dir_all(espera.join(&v.id));
    }
    mods::guardar_indice(&carpeta, &indice)?;
    Ok(puestos)
}

async fn por_resumen(d: &Descargador, camino: &str, cuerpo: serde_json::Value) -> Res<BTreeMap<String, VersionMod>> {
    let r = d.cliente.post(format!("{API}/{camino}")).json(&cuerpo).send().await?.error_for_status()?;
    Ok(serde_json::from_slice(&r.bytes().await?)?)
}

fn resumenes(perfil: &std::path::Path) -> Res<BTreeMap<String, String>> {
    let mut v = BTreeMap::new();
    for m in mods::listar(perfil)? {
        v.insert(resumen::<Sha1>(&mods::ruta(perfil, &m.archivo)?)?, mods::limpio(&m.archivo).to_owned());
    }
    Ok(v)
}

/// Reconoce los mods que llegaron sueltos, por el contenido y no por el nombre.
pub async fn reconocer(d: &Descargador, r: &Rutas, perfil: &str) -> Res<usize> {
    let carpeta = perfiles::carpeta(r, perfil)?;
    let mut v = resumenes(&carpeta)?;
    let mut indice = mods::leer_indice(&carpeta);
    v.retain(|_, a| !indice.contains_key(a));
    if v.is_empty() {
        return Ok(0);
    }
    let q = serde_json::json!({ "hashes": v.keys().collect::<Vec<_>>(), "algorithm": "sha1" });
    let hallados = por_resumen(d, "version_files", q).await?;
    let n = hallados.len();
    for (h, x) in hallados {
        if let Some(a) = v.get(&h) {
            indice.insert(a.clone(), Origen { proyecto: x.project_id, version: x.id, numero: x.version_number, fijo: false });
        }
    }
    mods::guardar_indice(&carpeta, &indice)?;
    Ok(n)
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
    let mut v = resumenes(&carpeta)?;
    v.retain(|_, a| indice.get(a).is_some_and(|o| !o.fijo));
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
