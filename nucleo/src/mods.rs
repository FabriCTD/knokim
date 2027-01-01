use crate::{Falla, Res, loaders::Loader, rutas::escribir};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::BTreeMap,
    io::{Cursor, Read, Seek},
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
    time::SystemTime,
};

/// Lo que declara un mod dentro de su propio archivo.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Ficha {
    pub id: String,
    pub nombre: String,
    pub version: String,
    pub loaders: Vec<Loader>,
    /// Requisito de versión de Minecraft, tal como lo escribió el autor.
    pub mc: String,
    pub pide: Vec<Pide>,
    /// Otros nombres con los que responde.
    pub da: Vec<String>,
    /// Mods que vienen metidos adentro del archivo.
    pub trae: Vec<Pide>,
    /// Mods y versiones con los que el juego no abre.
    pub choca: Vec<Pide>,
    /// Versión del loader que necesita.
    #[serde(skip)]
    pub pide_loader: String,
    #[serde(skip)]
    pub icono: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Pide {
    pub id: String,
    pub version: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Origen {
    pub proyecto: String,
    pub version: String,
    pub numero: String,
    #[serde(default)]
    pub fijo: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Mod {
    pub archivo: String,
    pub activo: bool,
    pub tam: u64,
    pub ficha: Ficha,
    pub origen: Option<Origen>,
}

pub type Indice = BTreeMap<String, Origen>;

const APAGADO: &str = ".disabled";
const BASICOS: [&str; 10] = ["minecraft", "java", "fabricloader", "fabric-loader", "quilt_loader", "forge", "neoforge", "fml", "javafml", "mixinextras"];

pub fn leer_indice(perfil: &Path) -> Indice {
    std::fs::read(perfil.join("mods.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

pub fn guardar_indice(perfil: &Path, i: &Indice) -> Res<()> {
    escribir(&perfil.join("mods.json"), &serde_json::to_vec_pretty(i)?)
}

/// El nombre sin el apagado: es la clave en el índice.
pub fn limpio(archivo: &str) -> &str {
    archivo.strip_suffix(APAGADO).unwrap_or(archivo)
}

pub fn es_mod(archivo: &str) -> bool {
    limpio(archivo).to_lowercase().ends_with(".jar")
}

/// `perfil` es la carpeta del perfil, con `juego/mods` adentro.
pub fn listar(perfil: &Path) -> Res<Vec<Mod>> {
    let indice = leer_indice(perfil);
    let mut v = leer_carpeta(&perfil.join("juego").join("mods"));
    for m in &mut v {
        m.origen = indice.get(limpio(&m.archivo)).cloned();
    }
    Ok(v)
}

/// Lee cualquier carpeta de mods, también la de otro launcher.
pub fn leer_carpeta(carpeta: &Path) -> Vec<Mod> {
    let Ok(lista) = std::fs::read_dir(carpeta) else { return vec![] };
    let archivos: Vec<_> = lista.flatten().map(|e| e.path()).filter(|p| p.is_file() && es_mod(&nombre(p))).collect();
    // Abrir 500 archivos de a uno se nota: se reparte entre los núcleos.
    let hilos = std::thread::available_parallelism().map_or(4, |n| n.get()).min(8);
    let mut v: Vec<Mod> = std::thread::scope(|s| {
        let partes: Vec<_> = archivos
            .chunks(archivos.len().div_ceil(hilos).max(1))
            .map(|c| {
                s.spawn(move || {
                    c.iter()
                        .map(|p| {
                            let archivo = nombre(p);
                            let mut ficha = ficha_guardada(p);
                            if ficha.nombre.is_empty() {
                                ficha.nombre = limpio(&archivo).trim_end_matches(".jar").to_owned();
                            }
                            Mod {
                                activo: !archivo.ends_with(APAGADO),
                                tam: p.metadata().map(|m| m.len()).unwrap_or(0),
                                origen: None,
                                ficha,
                                archivo,
                            }
                        })
                        .collect::<Vec<_>>()
                })
            })
            .collect();
        partes.into_iter().flat_map(|h| h.join().unwrap_or_default()).collect()
    });
    v.sort_by_cached_key(|m| m.ficha.nombre.to_lowercase());
    v
}

fn nombre(p: &Path) -> String {
    p.file_name().unwrap_or_default().to_string_lossy().into_owned()
}

pub fn ruta(perfil: &Path, archivo: &str) -> Res<PathBuf> {
    if archivo.contains(['/', '\\', ':']) || !es_mod(archivo) {
        return Err(Falla::nueva("ruta_peligrosa").con("ruta", archivo));
    }
    Ok(perfil.join("juego").join("mods").join(archivo))
}

pub fn alternar(perfil: &Path, archivo: &str, activo: bool) -> Res<String> {
    let de = ruta(perfil, archivo)?;
    let nuevo = if activo { limpio(archivo).to_owned() } else { format!("{}{APAGADO}", limpio(archivo)) };
    let a = ruta(perfil, &nuevo)?;
    if de != a {
        if a.exists() {
            return Err(Falla::nueva("ya_existe").con("archivo", nuevo));
        }
        std::fs::rename(de, a)?;
    }
    Ok(nuevo)
}

/// Un mod fijo no se actualiza ni lo cambia el plan de otro.
pub fn fijar(perfil: &Path, archivo: &str, fijo: bool) -> Res<()> {
    let mut i = leer_indice(perfil);
    i.get_mut(limpio(archivo)).ok_or_else(|| Falla::nueva("no_esta_en_modrinth").con("mod", archivo))?.fijo = fijo;
    guardar_indice(perfil, &i)
}

pub fn quitar(perfil: &Path, archivo: &str) -> Res<()> {
    trash::delete(ruta(perfil, archivo)?).map_err(|e| Falla::nueva("no_se_borro").por(e))?;
    let mut i = leer_indice(perfil);
    i.remove(limpio(archivo));
    guardar_indice(perfil, &i)
}

type Zip = zip::ZipArchive<std::io::BufReader<std::fs::File>>;

type Leidas = std::collections::HashMap<PathBuf, (u64, Option<SystemTime>, Ficha)>;
/// Abrir cientos de archivos por cada pantalla se nota. Un .jar no cambia sin cambiar de tamaño o de fecha.
static LEIDAS: LazyLock<Mutex<Leidas>> = LazyLock::new(Mutex::default);

fn ficha_guardada(p: &Path) -> Ficha {
    let (tam, fecha) = p.metadata().map_or((0, None), |m| (m.len(), m.modified().ok()));
    if let Some((t, f, x)) = LEIDAS.lock().unwrap().get(p) {
        if *t == tam && *f == fecha {
            return x.clone();
        }
    }
    let x = leer_ficha(p).unwrap_or_default();
    LEIDAS.lock().unwrap().insert(p.to_owned(), (tam, fecha, x.clone()));
    x
}

fn abrir(p: &Path) -> Res<Zip> {
    Ok(zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(p)?))?)
}

fn sacar<L: Read + Seek>(z: &mut zip::ZipArchive<L>, n: &str, tope: u64) -> Option<Vec<u8>> {
    let f = z.by_name(n).ok()?;
    // Un comprimido malicioso puede declarar gigas en pocos bytes.
    if f.size() > tope {
        return None;
    }
    let mut b = vec![];
    f.take(tope).read_to_end(&mut b).ok()?;
    Some(b)
}

pub fn leer_ficha(p: &Path) -> Res<Ficha> {
    Ok(leer(&mut abrir(p)?, 0))
}

const MB: u64 = 1 << 20;

fn leer<L: Read + Seek>(z: &mut zip::ZipArchive<L>, nivel: u8) -> Ficha {
    let mut f = Ficha::default();
    let mut adentro: Vec<String> = vec![];
    let rutas = |v: &Value, clave: &str| -> Vec<String> { v.as_array().into_iter().flatten().filter_map(|x| x.as_str().or(x[clave].as_str()).map(String::from)).collect() };
    if let Some(v) = sacar(z, "fabric.mod.json", MB).and_then(|b| json(&b)) {
        fabric(&v, &mut f);
        adentro.extend(rutas(&v["jars"], "file"));
        f.loaders.push(Loader::Fabric);
    }
    if let Some(v) = sacar(z, "quilt.mod.json", MB).and_then(|b| json(&b)) {
        if f.id.is_empty() {
            let q = &v["quilt_loader"];
            adentro.extend(rutas(&q["jars"], "file"));
            f.id = texto(&q["id"]);
            f.version = texto(&q["version"]);
            f.nombre = texto(&q["metadata"]["name"]);
            f.icono = q["metadata"]["icon"].as_str().map(String::from);
        }
        f.loaders.push(Loader::Quilt);
    }
    for (n, l) in [("META-INF/neoforge.mods.toml", Loader::Neoforge), ("META-INF/mods.toml", Loader::Forge)] {
        let Some(t) = sacar(z, n, MB).and_then(|b| String::from_utf8_lossy(&b).parse::<toml::Table>().ok()) else { continue };
        if f.id.is_empty() {
            forge(&t, &mut f);
        }
        // En la 1.20.1 NeoForge todavía usaba el archivo de Forge.
        f.loaders.push(l);
    }
    if f.id.is_empty() {
        if let Some(v) = sacar(z, "mcmod.info", MB).and_then(|b| json(&b)) {
            let m = v["modList"].get(0).or(v.get(0)).cloned().unwrap_or_default();
            f.id = texto(&m["modid"]);
            f.nombre = texto(&m["name"]);
            f.version = texto(&m["version"]);
            f.mc = texto(&m["mcversion"]);
            f.icono = m["logoFile"].as_str().filter(|s| !s.is_empty()).map(String::from);
            f.loaders.push(Loader::Forge);
        }
    }
    if f.version.contains("${") {
        f.version = sacar(z, "META-INF/MANIFEST.MF", MB)
            .and_then(|b| String::from_utf8_lossy(&b).lines().find_map(|l| l.strip_prefix("Implementation-Version:").map(|v| v.trim().to_owned())))
            .unwrap_or_default();
    }
    if let Some(v) = sacar(z, "META-INF/jarjar/metadata.json", MB).and_then(|b| json(&b)) {
        adentro.extend(rutas(&v["jars"], "path"));
    }
    if nivel < 2 {
        for n in adentro {
            let Some(mut y) = sacar(z, &n, 8 * MB).and_then(|b| zip::ZipArchive::new(Cursor::new(b)).ok()) else { continue };
            let x = leer(&mut y, nivel + 1);
            f.trae.extend([x.id].into_iter().chain(x.da).filter(|i| !i.is_empty()).map(|id| Pide { id, version: x.version.clone() }));
            f.trae.extend(x.trae);
        }
    }
    f
}

pub fn icono(p: &Path) -> Option<Vec<u8>> {
    let n = leer_ficha(p).ok()?.icono?;
    let b = sacar(&mut abrir(p).ok()?, n.trim_start_matches(['.', '/']), 2 << 20)?;
    b.starts_with(b"\x89PNG").then_some(b)
}

fn texto(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Array(a) => a.iter().filter_map(Value::as_str).collect::<Vec<_>>().join(" || "),
        _ => String::new(),
    }
}

/// Hay mods con saltos de línea sueltos dentro de los textos: Fabric los acepta, así que acá también.
fn json(b: &[u8]) -> Option<Value> {
    serde_json::from_slice(b.strip_prefix(b"\xef\xbb\xbf").unwrap_or(b)).ok().or_else(|| {
        let limpio: Vec<u8> = b.iter().map(|&c| if c < 0x20 { b' ' } else { c }).collect();
        serde_json::from_slice(&limpio).ok()
    })
}

fn fabric(v: &Value, f: &mut Ficha) {
    f.id = texto(&v["id"]);
    f.nombre = texto(&v["name"]);
    f.version = texto(&v["version"]);
    f.da = v["provides"].as_array().into_iter().flatten().filter_map(|x| x.as_str().map(String::from)).collect();
    f.icono = v["icon"].as_str().map(String::from).or_else(|| v["icon"].as_object()?.values().last()?.as_str().map(String::from));
    for (id, r) in v["depends"].as_object().into_iter().flatten() {
        if id == "minecraft" {
            f.mc = texto(r);
        } else if ["fabricloader", "fabric-loader"].contains(&id.as_str()) {
            f.pide_loader = texto(r);
        } else if !BASICOS.contains(&id.as_str()) {
            f.pide.push(Pide { id: id.clone(), version: texto(r) });
        }
    }
    f.choca = v["breaks"].as_object().into_iter().flatten().map(|(id, r)| Pide { id: id.clone(), version: texto(r) }).collect();
}

fn forge(t: &toml::Table, f: &mut Ficha) {
    let s = |v: Option<&toml::Value>| v.and_then(|x| x.as_str()).unwrap_or_default().to_owned();
    let Some(m) = t.get("mods").and_then(|m| m.as_array()).and_then(|a| a.first()).and_then(|m| m.as_table()) else { return };
    f.id = s(m.get("modId"));
    f.nombre = s(m.get("displayName"));
    f.version = s(m.get("version"));
    let logo = s(m.get("logoFile").or(t.get("logoFile")));
    f.icono = (!logo.is_empty()).then_some(logo);
    let deps = t.get("dependencies").and_then(|d| d.as_table()).and_then(|d| d.get(&f.id)).and_then(|d| d.as_array());
    for d in deps.into_iter().flatten().filter_map(|d| d.as_table()) {
        let id = s(d.get("modId"));
        let obligatorio = d.get("mandatory").and_then(|x| x.as_bool()).unwrap_or(true) && matches!(s(d.get("type")).to_lowercase().as_str(), "" | "required");
        if id == "minecraft" {
            f.mc = s(d.get("versionRange"));
        } else if obligatorio && ["forge", "neoforge"].contains(&id.as_str()) {
            f.pide_loader = s(d.get("versionRange"));
        } else if s(d.get("type")).eq_ignore_ascii_case("incompatible") {
            let r = s(d.get("versionRange"));
            f.choca.push(Pide { id, version: if r.is_empty() { "*".into() } else { r } });
        } else if obligatorio && !BASICOS.contains(&id.as_str()) && s(d.get("side")).to_lowercase() != "server" {
            f.pide.push(Pide { id, version: s(d.get("versionRange")) });
        }
    }
}
