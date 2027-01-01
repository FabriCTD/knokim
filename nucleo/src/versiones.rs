use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador},
    rutas::{Rutas, dentro},
    sistema,
};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, HashSet},
    path::PathBuf,
};

pub const CATALOGO: &str = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const RECURSOS: &str = "https://resources.download.minecraft.net";
const LIBRERIAS: &str = "https://libraries.minecraft.net/";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Catalogo {
    pub latest: Ultimas,
    pub versions: Vec<Entrada>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Ultimas {
    pub release: String,
    pub snapshot: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Entrada {
    pub id: String,
    #[serde(rename = "type")]
    pub tipo: String,
    pub url: String,
    pub sha1: String,
    pub release_time: String,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Version {
    pub id: String,
    pub inherits_from: Option<String>,
    #[serde(rename = "type")]
    pub tipo: Option<String>,
    pub main_class: Option<String>,
    pub arguments: Option<Argumentos>,
    pub minecraft_arguments: Option<String>,
    pub libraries: Vec<Libreria>,
    pub asset_index: Option<Descarga>,
    pub assets: Option<String>,
    pub downloads: BTreeMap<String, Descarga>,
    pub java_version: Option<VersionJava>,
    pub logging: BTreeMap<String, Registro>,
    pub release_time: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Argumentos {
    pub game: Vec<Argumento>,
    pub jvm: Vec<Argumento>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum Argumento {
    Fijo(String),
    Segun { rules: Vec<Regla>, value: Valor },
}

#[derive(Debug, Clone, Deserialize)]
#[serde(untagged)]
pub enum Valor {
    Uno(String),
    Varios(Vec<String>),
}

#[derive(Debug, Clone, Deserialize)]
pub struct Regla {
    pub action: String,
    pub os: Option<ReglaSistema>,
    #[serde(default)]
    pub features: BTreeMap<String, bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ReglaSistema {
    pub name: Option<String>,
    pub arch: Option<String>,
    pub version: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Descarga {
    pub id: Option<String>,
    pub path: Option<String>,
    pub url: String,
    pub sha1: Option<String>,
    pub size: Option<u64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Libreria {
    pub name: String,
    pub downloads: Option<DescargasLibreria>,
    pub url: Option<String>,
    #[serde(default)]
    pub rules: Vec<Regla>,
    #[serde(default)]
    pub natives: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct DescargasLibreria {
    pub artifact: Option<Descarga>,
    pub classifiers: BTreeMap<String, Descarga>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionJava {
    pub component: String,
    pub major_version: u32,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Registro {
    pub argument: String,
    pub file: Descarga,
}

#[derive(Debug, Deserialize)]
struct Indice {
    objects: BTreeMap<String, Objeto>,
    #[serde(default)]
    r#virtual: bool,
    #[serde(default)]
    map_to_resources: bool,
}

#[derive(Debug, Deserialize)]
struct Objeto {
    hash: String,
    size: u64,
}

/// Todo lo necesario para armar el comando, ya descargado y verificado.
#[derive(Debug)]
pub struct Preparada {
    pub version: Version,
    pub camino_clases: Vec<PathBuf>,
    pub nativas: PathBuf,
    pub recursos: PathBuf,
    /// Las versiones muy viejas leen los sonidos desde la carpeta del perfil.
    pub recursos_en_perfil: bool,
    pub registro: Option<String>,
}

pub fn cumple(reglas: &[Regla], opciones: &BTreeMap<&str, bool>) -> bool {
    if reglas.is_empty() {
        return true;
    }
    let mut va = false;
    for r in reglas {
        let sistema = r.os.as_ref().is_none_or(|o| {
            o.name.as_deref().is_none_or(|n| n == sistema::MOJANG)
                && o.arch.as_deref().is_none_or(|a| a == "x86_64" || a == "amd64")
                // La única regla por número de Windows pide el 10, que es lo mínimo que soporta Knokim.
                && o.version.as_deref().is_none_or(|v| v.contains("10"))
        });
        let pedidas = r.features.iter().all(|(k, v)| opciones.get(k.as_str()).copied().unwrap_or(false) == *v);
        if sistema && pedidas {
            va = r.action == "allow";
        }
    }
    va
}

/// `grupo:nombre:version[:clasificador][@extension]` como ruta dentro de `libraries`.
pub fn ruta_maven(nombre: &str) -> Res<String> {
    let (nombre, ext) = nombre.split_once('@').unwrap_or((nombre, "jar"));
    let p: Vec<_> = nombre.split(':').collect();
    let [grupo, artefacto, version, resto @ ..] = p.as_slice() else {
        return Err(Falla::nueva("datos_rotos").por(nombre));
    };
    let extra = resto.first().map(|c| format!("-{c}")).unwrap_or_default();
    Ok(format!("{}/{artefacto}/{version}/{artefacto}-{version}{extra}.{ext}", grupo.replace('.', "/")))
}

fn clave(l: &Libreria) -> String {
    let mut p: Vec<_> = l.name.split('@').next().unwrap_or_default().split(':').collect();
    if p.len() > 2 {
        p.remove(2);
    }
    format!("{}{}", p.join(":"), if l.natives.is_empty() { "" } else { "#nativas" })
}

/// La versión del loader va primero y pisa las librerías repetidas de la original.
pub fn unir(hija: Version, madre: Version) -> Version {
    let mut vistas = HashSet::new();
    let propias: HashSet<_> = hija.libraries.iter().map(clave).collect();
    let libraries = hija
        .libraries
        .into_iter()
        .chain(madre.libraries.into_iter().filter(|l| !propias.contains(&clave(l))))
        .filter(|l| vistas.insert((l.name.clone(), l.natives.is_empty(), format!("{:?}", l.rules))))
        .collect();
    let arguments = match (hija.arguments, madre.arguments) {
        (Some(h), Some(mut m)) => {
            m.game.extend(h.game);
            m.jvm.extend(h.jvm);
            Some(m)
        }
        (h, m) => h.or(m),
    };
    Version {
        id: hija.id,
        inherits_from: None,
        tipo: hija.tipo.or(madre.tipo),
        main_class: hija.main_class.or(madre.main_class),
        arguments,
        minecraft_arguments: hija.minecraft_arguments.or(madre.minecraft_arguments),
        libraries,
        asset_index: hija.asset_index.or(madre.asset_index),
        assets: hija.assets.or(madre.assets),
        downloads: if hija.downloads.contains_key("client") { hija.downloads } else { madre.downloads },
        java_version: hija.java_version.or(madre.java_version),
        logging: if hija.logging.is_empty() { madre.logging } else { hija.logging },
        // La fecha que importa es la del juego, no la del loader.
        release_time: madre.release_time.or(hija.release_time),
    }
}

pub async fn catalogo(d: &Descargador, r: &Rutas) -> Res<Catalogo> {
    d.json_guardado(CATALOGO, &r.versiones().join("version_manifest_v2.json")).await
}

/// Lee la versión guardada o la baja del catálogo, y le suma la original si es de un loader.
pub async fn leer(d: &Descargador, r: &Rutas, id: &str, avance: &Avance) -> Res<Version> {
    let propia = leer_sola(d, r, id, avance).await?;
    match propia.inherits_from.clone() {
        Some(m) => {
            let madre = leer_sola(d, r, &m, avance).await?;
            Ok(unir(propia, madre))
        }
        None => Ok(propia),
    }
}

async fn leer_sola(d: &Descargador, r: &Rutas, id: &str, avance: &Avance) -> Res<Version> {
    let ruta = dentro(&r.versiones(), id)?.join(format!("{id}.json"));
    if !ruta.exists() {
        let c = catalogo(d, r).await?;
        let e = c.versions.iter().find(|v| v.id == id).ok_or_else(|| Falla::nueva("version_desconocida").con("version", id))?;
        d.uno(&Archivo { url: e.url.clone(), destino: ruta.clone(), sha1: Some(e.sha1.clone()), ..Default::default() }, avance).await?;
    }
    Ok(serde_json::from_slice(&std::fs::read(ruta)?)?)
}

pub async fn preparar(d: &Descargador, r: &Rutas, id: &str, avance: &Avance) -> Res<Preparada> {
    avance.etapa("version", id);
    let v = leer(d, r, id, avance).await?;
    let mut archivos = vec![];
    let mut camino_clases = vec![];
    let mut nativas_en = vec![];
    let sin = BTreeMap::new();

    for l in v.libraries.iter().filter(|l| cumple(&l.rules, &sin)) {
        let des = l.downloads.clone().unwrap_or_default();
        if let Some(c) = l.natives.get(sistema::MOJANG) {
            let c = c.replace("${arch}", "64");
            if let Some(a) = des.classifiers.get(&c) {
                let destino = dentro(&r.librerias(), a.path.as_deref().unwrap_or(&ruta_maven(&format!("{}:{c}", l.name))?))?;
                nativas_en.push(destino.clone());
                archivos.push(Archivo { url: a.url.clone(), destino, sha1: a.sha1.clone(), tam: a.size, ..Default::default() });
            }
            if des.artifact.is_none() {
                continue;
            }
        }
        let camino = ruta_maven(&l.name)?;
        let a = des.artifact.unwrap_or_else(|| Descarga {
            url: format!("{}/{camino}", l.url.as_deref().unwrap_or(LIBRERIAS).trim_end_matches('/')),
            ..Default::default()
        });
        let destino = dentro(&r.librerias(), a.path.as_deref().unwrap_or(&camino))?;
        camino_clases.push(destino.clone());
        // Los instaladores dejan librerías generadas en la PC, que no tienen de dónde bajarse.
        if !a.url.is_empty() {
            archivos.push(Archivo { url: a.url.clone(), destino, sha1: a.sha1.clone(), tam: a.size, ..Default::default() });
        }
    }

    let cliente = v.downloads.get("client").ok_or_else(|| Falla::nueva("datos_rotos").con("version", id))?;
    // Forge y NeoForge buscan el juego con el nombre de su propia versión.
    let jar = dentro(&r.versiones(), id)?.join(format!("{id}.jar"));
    archivos.push(Archivo { url: cliente.url.clone(), destino: jar.clone(), sha1: cliente.sha1.clone(), tam: cliente.size, ..Default::default() });
    camino_clases.push(jar);

    let mut registro = None;
    if let Some(l) = v.logging.get("client") {
        let destino = dentro(&r.recursos().join("log_configs"), l.file.id.as_deref().unwrap_or("client.xml"))?;
        registro = Some(l.argument.replace("${path}", &destino.to_string_lossy()));
        archivos.push(Archivo { url: l.file.url.clone(), destino, sha1: l.file.sha1.clone(), tam: l.file.size, ..Default::default() });
    }

    avance.etapa("librerias", "");
    d.todos(archivos, avance).await?;

    let nativas = dentro(&r.base.join("nativas"), id)?;
    std::fs::create_dir_all(&nativas)?;
    for j in &nativas_en {
        sacar_nativas(j, &nativas)?;
    }
    let (recursos, recursos_en_perfil) = preparar_recursos(d, r, &v, avance).await?;
    Ok(Preparada { version: v, camino_clases, nativas, recursos, recursos_en_perfil, registro })
}

fn sacar_nativas(jar: &std::path::Path, destino: &std::path::Path) -> Res<()> {
    let mut z = zip::ZipArchive::new(std::fs::File::open(jar)?)?;
    for i in 0..z.len() {
        let mut f = z.by_index(i)?;
        let nombre = f.name()?.rsplit('/').next().unwrap_or_default().to_owned();
        if !nombre.to_lowercase().ends_with(sistema::NATIVA) {
            continue;
        }
        let a = dentro(destino, &nombre)?;
        if std::fs::metadata(&a).is_ok_and(|m| m.len() == f.size()) {
            continue;
        }
        std::io::copy(&mut f, &mut std::fs::File::create(a)?)?;
    }
    Ok(())
}

async fn preparar_recursos(d: &Descargador, r: &Rutas, v: &Version, avance: &Avance) -> Res<(PathBuf, bool)> {
    let base = r.recursos();
    let Some(i) = &v.asset_index else { return Ok((base, false)) };
    let nombre = i.id.as_deref().or(v.assets.as_deref()).unwrap_or("legacy");
    let ruta = dentro(&base.join("indexes"), &format!("{nombre}.json"))?;
    avance.etapa("recursos", "");
    d.uno(&Archivo { url: i.url.clone(), destino: ruta.clone(), sha1: i.sha1.clone(), tam: i.size, ..Default::default() }, avance).await?;
    let indice: Indice = serde_json::from_slice(&std::fs::read(ruta)?)?;
    let objetos = base.join("objects");
    let mut vistos = HashSet::new();
    let mut archivos = vec![];
    for o in indice.objects.values() {
        if o.hash.len() != 40 || !o.hash.bytes().all(|b| b.is_ascii_hexdigit()) {
            return Err(Falla::nueva("datos_rotos").con("version", &v.id));
        }
        if vistos.insert(&o.hash) {
            let camino = format!("{}/{}", &o.hash[..2], o.hash);
            archivos.push(Archivo { url: format!("{RECURSOS}/{camino}"), destino: objetos.join(&camino), sha1: Some(o.hash.clone()), tam: Some(o.size), ..Default::default() });
        }
    }
    d.todos(archivos, avance).await?;
    if !indice.r#virtual && !indice.map_to_resources {
        return Ok((base, false));
    }
    let sueltos = base.join("virtual").join(nombre);
    for (camino, o) in &indice.objects {
        let a = dentro(&sueltos, camino)?;
        if std::fs::metadata(&a).is_ok_and(|m| m.len() == o.size) {
            continue;
        }
        std::fs::create_dir_all(a.parent().unwrap_or(&sueltos))?;
        std::fs::copy(objetos.join(&o.hash[..2]).join(&o.hash), a)?;
    }
    Ok((sueltos, indice.map_to_resources))
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn saca_las_librerias_de_este_sistema() {
        use std::io::Write;
        let c = std::env::temp_dir().join(format!("knokim-nativas-{}", std::process::id()));
        std::fs::create_dir_all(&c).unwrap();
        let jar = c.join("n.jar");
        let mut z = zip::ZipWriter::new(std::fs::File::create(&jar).unwrap());
        for n in ["META-INF/MANIFEST.MF", "liblwjgl64.so", "lwjgl64.dll"] {
            z.start_file(n, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(b"x").unwrap();
        }
        z.finish().unwrap();
        sacar_nativas(&jar, &c).unwrap();
        assert_eq!(c.join("liblwjgl64.so").exists(), cfg!(target_os = "linux"));
        assert_eq!(c.join("lwjgl64.dll").exists(), cfg!(windows));
        assert!(!c.join("MANIFEST.MF").exists());
        std::fs::remove_dir_all(&c).unwrap();
    }

    #[test]
    fn arma_rutas_de_librerias() {
        assert_eq!(ruta_maven("org.ow2.asm:asm:9.8").unwrap(), "org/ow2/asm/asm/9.8/asm-9.8.jar");
        assert_eq!(ruta_maven("a.b:c:1:natives-windows@zip").unwrap(), "a/b/c/1/c-1-natives-windows.zip");
        assert!(ruta_maven("suelto").is_err());
    }

    #[test]
    fn las_reglas_eligen_este_sistema() {
        let r: Vec<Regla> = serde_json::from_str(r#"[{"action":"allow"},{"action":"disallow","os":{"name":"osx"}}]"#).unwrap();
        assert!(cumple(&r, &BTreeMap::new()));
        let r: Vec<Regla> = serde_json::from_str(r#"[{"action":"allow","features":{"is_demo_user":true}}]"#).unwrap();
        assert!(!cumple(&r, &BTreeMap::new()));
        assert!(cumple(&r, &BTreeMap::from([("is_demo_user", true)])));
    }

    #[test]
    fn el_loader_pisa_la_libreria_repetida() {
        let h: Version = serde_json::from_str(r#"{"id":"h","libraries":[{"name":"org.ow2.asm:asm:9.9"}]}"#).unwrap();
        let m: Version = serde_json::from_str(r#"{"id":"m","mainClass":"M","libraries":[{"name":"org.ow2.asm:asm:9.6"},{"name":"x:y:1"}]}"#).unwrap();
        let v = unir(h, m);
        assert_eq!(v.libraries.iter().map(|l| l.name.as_str()).collect::<Vec<_>>(), ["org.ow2.asm:asm:9.9", "x:y:1"]);
        assert_eq!(v.main_class.as_deref(), Some("M"));
    }
}
