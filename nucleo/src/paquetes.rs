//! Modpacks: abre los de Modrinth (`.mrpack`) y CurseForge (`.zip`), y exporta en el formato de Modrinth, que abren todos.
use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador, resumen},
    loaders::Loader,
    mods, modrinth,
    perfiles::{self, Perfil},
    rutas::{Rutas, dentro},
};
use serde::Serialize;
use serde_json::{Value, json};
use sha1::Sha1;
use sha2::Sha512;
use std::{
    fs::File,
    io::{BufReader, Read, Write},
    path::Path,
};

type Zip = zip::ZipArchive<BufReader<File>>;

/// Los únicos lugares desde donde un paquete puede bajar archivos, según el formato de Modrinth.
const SITIOS: [&str; 4] = ["cdn.modrinth.com", "github.com", "raw.githubusercontent.com", "gitlab.com"];
const TOPE_ARCHIVO: u64 = 512 << 20;
const TOPE_TOTAL: u64 = 4 << 30;

#[derive(Debug, Serialize)]
pub struct Abierto {
    pub perfil: Perfil,
    /// Páginas de CurseForge con los mods que hay que bajar a mano.
    pub a_mano: Vec<String>,
}

fn leer_json(z: &mut Zip, n: &str) -> Option<Value> {
    let mut b = vec![];
    z.by_name(n).ok()?.take(32 << 20).read_to_end(&mut b).ok()?;
    serde_json::from_slice(&b).ok()
}

pub fn es_paquete(p: &Path) -> bool {
    let Ok(f) = File::open(p) else { return false };
    let Ok(z) = zip::ZipArchive::new(BufReader::new(f)) else { return false };
    ["modrinth.index.json", "manifest.json"].iter().any(|n| z.index_for_name(n).is_some())
}

pub async fn abrir(d: &Descargador, r: &Rutas, archivo: &Path, avance: &Avance) -> Res<Abierto> {
    avance.etapa("paquete", "");
    let mut z = zip::ZipArchive::new(BufReader::new(File::open(archivo)?))?;
    let malo = || Falla::nueva("paquete_roto");
    if let Some(i) = leer_json(&mut z, "modrinth.index.json") {
        let deps = &i["dependencies"];
        let mc = deps["minecraft"].as_str().ok_or_else(malo)?;
        let (loader, lv) = [("neoforge", Loader::Neoforge), ("forge", Loader::Forge), ("fabric-loader", Loader::Fabric), ("quilt-loader", Loader::Quilt)]
            .into_iter()
            .find_map(|(n, l)| Some((l, deps[n].as_str()?)))
            .unwrap_or((Loader::Vanilla, ""));
        let p = perfiles::crear(r, nombre(&i["name"], archivo).as_str(), mc, loader, lv)?;
        let hecho = armar_modrinth(d, r, &p, &i, &mut z, avance).await;
        return cerrar(r, p, hecho.map(|()| vec![]));
    }
    let m = leer_json(&mut z, "manifest.json").ok_or_else(malo)?;
    let mc = m["minecraft"]["version"].as_str().ok_or_else(malo)?;
    let id = m["minecraft"]["modLoaders"].as_array().and_then(|l| l.iter().find(|x| x["primary"] == true).or(l.first())).and_then(|x| x["id"].as_str()).unwrap_or_default();
    let (loader, lv) = match id.split_once('-') {
        Some(("neoforge", v)) => (Loader::Neoforge, v),
        Some(("forge", v)) => (Loader::Forge, v),
        Some(("fabric", v)) => (Loader::Fabric, v),
        Some(("quilt", v)) => (Loader::Quilt, v),
        _ => (Loader::Vanilla, ""),
    };
    let a_mano = m["files"].as_array().into_iter().flatten().filter_map(|f| Some(format!("https://www.curseforge.com/projects/{}", f["projectID"].as_u64()?))).collect();
    let p = perfiles::crear(r, nombre(&m["name"], archivo).as_str(), mc, loader, lv)?;
    let carpeta = m["overrides"].as_str().unwrap_or("overrides").to_owned();
    let hecho = perfiles::carpeta_juego(r, &p.id).and_then(|c| sacar(&mut z, &carpeta, &c, &mut 0));
    cerrar(r, p, hecho.map(|()| a_mano))
}

fn nombre(v: &Value, archivo: &Path) -> String {
    let n = v.as_str().map(str::trim).filter(|s| !s.is_empty()).map_or_else(|| archivo.file_stem().unwrap_or_default().to_string_lossy().into_owned(), String::from);
    n.chars().take(60).collect()
}

fn cerrar(r: &Rutas, p: Perfil, hecho: Res<Vec<String>>) -> Res<Abierto> {
    match hecho {
        Ok(a_mano) => Ok(Abierto { perfil: p, a_mano }),
        Err(e) => {
            std::fs::remove_dir_all(perfiles::carpeta(r, &p.id)?)?;
            Err(e)
        }
    }
}

async fn armar_modrinth(d: &Descargador, r: &Rutas, p: &Perfil, i: &Value, z: &mut Zip, avance: &Avance) -> Res<()> {
    let juego = perfiles::carpeta_juego(r, &p.id)?;
    let mut lista = vec![];
    for f in i["files"].as_array().into_iter().flatten().filter(|f| f["env"]["client"] != "unsupported") {
        let ruta = f["path"].as_str().unwrap_or_default();
        let bueno = |u: &&str| url::Url::parse(u).is_ok_and(|u| u.scheme() == "https" && u.host_str().is_some_and(|h| SITIOS.contains(&h)));
        let enlace = f["downloads"].as_array().into_iter().flatten().filter_map(Value::as_str).find(bueno);
        lista.push(Archivo {
            url: enlace.ok_or_else(|| Falla::nueva("sitio_prohibido").con("archivo", ruta))?.into(),
            destino: dentro(&juego, ruta)?,
            sha1: f["hashes"]["sha1"].as_str().map(String::from),
            sha512: f["hashes"]["sha512"].as_str().map(String::from),
            tam: f["fileSize"].as_u64(),
        });
    }
    avance.etapa("mods", "");
    d.todos(lista, avance).await?;
    let mut usado = 0;
    for c in ["overrides", "client-overrides"] {
        sacar(z, c, &juego, &mut usado)?;
    }
    modrinth::reconocer(d, r, &p.id).await?;
    Ok(())
}

fn sacar(z: &mut Zip, carpeta: &str, destino: &Path, usado: &mut u64) -> Res<()> {
    let prefijo = format!("{}/", carpeta.trim_end_matches('/'));
    for i in 0..z.len() {
        let f = z.by_index(i)?;
        let n = f.name()?.replace('\\', "/");
        let Some(relativa) = n.strip_prefix(&prefijo).filter(|s| !s.is_empty() && !s.ends_with('/')) else { continue };
        let a = dentro(destino, relativa)?;
        if let Some(c) = a.parent() {
            std::fs::create_dir_all(c)?;
        }
        // El tamaño que declara el comprimido puede ser mentira: se corta al escribir.
        let n = std::io::copy(&mut f.take(TOPE_ARCHIVO + 1), &mut File::create(a)?)?;
        *usado += n;
        if n > TOPE_ARCHIVO || *usado > TOPE_TOTAL {
            return Err(Falla::nueva("paquete_roto"));
        }
    }
    Ok(())
}

/// Lleva los mods como referencias y la configuración adentro. Devuelve los que no están en Modrinth: no se pueden repartir sin permiso.
pub async fn exportar(d: &Descargador, r: &Rutas, perfil: &str, a: &Path) -> Res<Vec<String>> {
    let p = perfiles::leer(r, perfil)?;
    let base = perfiles::carpeta(r, perfil)?;
    modrinth::reconocer(d, r, perfil).await?;
    let (mut archivos, mut faltan) = (vec![], vec![]);
    for m in mods::listar(&base)?.into_iter().filter(|m| m.activo) {
        let Some(o) = m.origen else {
            faltan.push(m.ficha.nombre);
            continue;
        };
        let ruta = mods::ruta(&base, &m.archivo)?;
        let mut enlace = url::Url::parse("https://cdn.modrinth.com").map_err(|e| Falla::nueva("interno").por(e))?;
        enlace.path_segments_mut().map_err(|()| Falla::nueva("interno"))?.extend(["data", &o.proyecto, "versions", &o.version, &m.archivo]);
        archivos.push(json!({
            "path": format!("mods/{}", m.archivo),
            "hashes": { "sha1": resumen::<Sha1>(&ruta)?, "sha512": resumen::<Sha512>(&ruta)? },
            "downloads": [enlace.as_str()],
            "fileSize": m.tam,
        }));
    }
    let mut deps = json!({ "minecraft": p.mc });
    let clave = match p.loader {
        Loader::Vanilla => None,
        Loader::Fabric => Some("fabric-loader"),
        Loader::Quilt => Some("quilt-loader"),
        Loader::Forge => Some("forge"),
        Loader::Neoforge => Some("neoforge"),
    };
    if let Some(c) = clave {
        deps[c] = p.loader_version.clone().into();
    }
    let indice = json!({ "formatVersion": 1, "game": "minecraft", "versionId": "1", "name": p.nombre, "files": archivos, "dependencies": deps });
    let mut z = zip::ZipWriter::new(File::create(a)?);
    let o = zip::write::SimpleFileOptions::default();
    z.start_file("modrinth.index.json", o)?;
    z.write_all(&serde_json::to_vec_pretty(&indice)?)?;
    let juego = base.join("juego");
    for c in ["config", "options.txt"] {
        meter(&mut z, &juego.join(c), &format!("overrides/{c}"), o)?;
    }
    z.finish()?;
    Ok(faltan)
}

fn meter(z: &mut zip::ZipWriter<File>, de: &Path, n: &str, o: zip::write::SimpleFileOptions) -> Res<()> {
    if de.is_dir() {
        for e in std::fs::read_dir(de)? {
            let e = e?;
            meter(z, &e.path(), &format!("{n}/{}", e.file_name().to_string_lossy()), o)?;
        }
    } else if de.is_file() {
        z.start_file(n, o)?;
        std::io::copy(&mut File::open(de)?, z)?;
    }
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn zip_con(t: &Path, archivos: &[(&str, &str)]) -> std::path::PathBuf {
        let p = t.join("x.zip");
        let mut z = zip::ZipWriter::new(File::create(&p).unwrap());
        for (n, c) in archivos {
            z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(c.as_bytes()).unwrap();
        }
        z.finish().unwrap();
        p
    }

    #[tokio::test]
    async fn curseforge_y_los_que_se_quieren_escapar() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path().join("k"));
        let d = Descargador::nuevo().unwrap();
        let m = r#"{"name":"Pack","minecraft":{"version":"1.20.1","modLoaders":[{"id":"forge-47.4.0","primary":true}]},"files":[{"projectID":5,"fileID":6}],"overrides":"overrides"}"#;
        let a = abrir(&d, &r, &zip_con(t.path(), &[("manifest.json", m), ("overrides/config/a.toml", "x")]), &Avance::default()).await.unwrap();
        assert_eq!((a.perfil.mc.as_str(), a.perfil.loader, a.a_mano.len()), ("1.20.1", Loader::Forge, 1));
        assert!(perfiles::carpeta_juego(&r, &a.perfil.id).unwrap().join("config/a.toml").exists());
        let e = abrir(&d, &r, &zip_con(t.path(), &[("manifest.json", m), ("overrides/../../../malo.txt", "x")]), &Avance::default()).await.unwrap_err();
        assert_eq!(e.codigo, "ruta_peligrosa");
        assert_eq!(perfiles::todos(&r).unwrap().len(), 1);
        let i = r#"{"name":"P","dependencies":{"minecraft":"1.21.1"},"files":[{"path":"mods/a.jar","downloads":["https://malo.example/a.jar"],"hashes":{},"fileSize":1}]}"#;
        assert_eq!(abrir(&d, &r, &zip_con(t.path(), &[("modrinth.index.json", i)]), &Avance::default()).await.unwrap_err().codigo, "sitio_prohibido");
    }
}
