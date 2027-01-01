//! Modpacks: abre los de Modrinth (`.mrpack`) y CurseForge (`.zip`), y exporta en el formato de Modrinth, que abren todos.
use crate::{
    Falla, Res, contenido,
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
    /// Lo que CurseForge no deja bajar a otros programas: hay que buscarlo en su página.
    pub a_mano: Vec<AMano>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct AMano {
    pub nombre: String,
    pub url: String,
}

/// Los nombres y las páginas están en `modlist.html`; el índice solo trae números.
fn a_mano(z: &mut Zip, m: &Value) -> Vec<AMano> {
    const SITIO: &str = "https://www.curseforge.com/";
    let ids: Vec<u64> = m["files"].as_array().into_iter().flatten().filter_map(|f| f["projectID"].as_u64()).collect();
    let mut b = vec![];
    if let Ok(f) = z.by_name("modlist.html") {
        let _ = f.take(8 << 20).read_to_end(&mut b);
    }
    let t = String::from_utf8_lossy(&b);
    let lista: Vec<AMano> = t
        .split("<a href=\"")
        .skip(1)
        .filter_map(|x| {
            let (url, resto) = x.split_once('"')?;
            let nombre = resto.split_once('>')?.1.split_once('<')?.0;
            let nombre = nombre.replace("&amp;", "&").replace("&#39;", "'").replace("&quot;", "\"");
            url.starts_with(SITIO).then(|| AMano { nombre, url: url.to_owned() })
        })
        .collect();
    if lista.len() == ids.len() { lista } else { ids.iter().map(|i| AMano { nombre: format!("CurseForge {i}"), url: format!("{SITIO}projects/{i}") }).collect() }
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
    let a_mano = a_mano(&mut z, &m);
    let p = perfiles::crear(r, nombre(&m["name"], archivo).as_str(), mc, loader, lv)?;
    let carpeta = m["overrides"].as_str().unwrap_or("overrides").to_owned();
    let hecho = perfiles::carpeta_juego(r, &p.id).and_then(|c| sacar(&mut z, &carpeta, &c, &mut 0));
    cerrar(r, p, hecho.map(|()| a_mano))
}

fn nombre(v: &Value, archivo: &Path) -> String {
    let n = v.as_str().map(str::trim).filter(|s| !s.is_empty()).map_or_else(|| archivo.file_stem().unwrap_or_default().to_string_lossy().into_owned(), String::from);
    n.chars().take(60).collect()
}

pub(crate) fn cerrar(r: &Rutas, p: Perfil, hecho: Res<Vec<AMano>>) -> Res<Abierto> {
    match hecho {
        Ok(a_mano) => Ok(Abierto { perfil: p, a_mano }),
        Err(e) => {
            std::fs::remove_dir_all(perfiles::carpeta(r, &p.id)?)?;
            Err(e)
        }
    }
}

/// Baja un modpack de Modrinth y lo arma en un perfil nuevo.
pub async fn traer(d: &Descargador, r: &Rutas, proyecto: &str, version: Option<&str>, avance: &Avance) -> Res<Abierto> {
    avance.etapa("paquete", "");
    let v = match version {
        Some(id) => modrinth::version(d, id).await?,
        None => modrinth::mejor(modrinth::versiones(d, proyecto, modrinth::Clase::Paquete, None).await?).ok_or_else(|| Falla::nueva("no_existe"))?,
    };
    modrinth::sano(&v.id)?;
    let f = modrinth::principal(&v)?;
    let espera = r.temporal().join("paquetes").join(&v.id);
    let a = Archivo { url: f.url.clone(), destino: espera.join("paquete.mrpack"), sha1: f.hashes.get("sha1").cloned(), sha512: f.hashes.get("sha512").cloned(), tam: Some(f.size) };
    d.uno(&a, avance).await?;
    let hecho = abrir(d, r, &a.destino, avance).await;
    let _ = std::fs::remove_dir_all(espera);
    let mut hecho = hecho?;
    // Adentro del archivo, muchos autores ponen la versión donde va el nombre.
    if let Some(x) = modrinth::proyectos(d, &[proyecto.to_owned()]).await.ok().and_then(|v| v.into_iter().next()) {
        hecho.perfil.nombre = x.title.chars().take(60).collect();
        perfiles::guardar(r, &hecho.perfil)?;
    }
    Ok(hecho)
}

/// Deja un servidor de Modrinth listo para entrar. Si pide un modpack arma un perfil con eso; si no, usa el perfil elegido cuando su versión sirve.
pub async fn traer_servidor(d: &Descargador, r: &Rutas, proyecto: &str, elegido: Option<&str>, avance: &Avance) -> Res<Abierto> {
    use modrinth::Pide;
    avance.etapa("paquete", "");
    let (nombre, s) = modrinth::servidor(d, proyecto).await?;
    let actual = elegido.and_then(|id| perfiles::leer(r, id).ok()).filter(|p| p.loader == Loader::Vanilla);
    let hecho = match &s.content {
        Some(Pide::Modpack { project_id, version_id }) => traer(d, r, project_id, version_id.as_deref(), avance).await?,
        Some(Pide::Vanilla { supported_game_versions, recommended_game_version }) => {
            let sirve = actual.filter(|p| supported_game_versions.contains(&p.mc));
            let mc = recommended_game_version.clone().or_else(|| supported_game_versions.last().cloned());
            let perfil = match (sirve, mc) {
                (Some(p), _) => p,
                (None, Some(mc)) => perfiles::crear(r, &nombre.chars().take(60).collect::<String>(), &mc, Loader::Vanilla, "")?,
                _ => return Err(Falla::nueva("servidor_sin_direccion")),
            };
            Abierto { perfil, a_mano: vec![] }
        }
        _ => return Err(Falla::nueva("servidor_sin_direccion")),
    };
    let juego = perfiles::carpeta_juego(r, &hecho.perfil.id)?;
    // Muchos modpacks de servidores ya traen la dirección puesta.
    if !crate::servidores::listar(&juego).unwrap_or_default().iter().any(|x| x.direccion.eq_ignore_ascii_case(s.address.trim())) {
        crate::servidores::agregar(&juego, &nombre, s.address.trim())?;
    }
    Ok(hecho)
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
    let total: u64 = lista.iter().filter_map(|a| a.tam).sum();
    if crate::sistema::espacio_libre(&r.base).is_some_and(|l| l < total + (1 << 30)) {
        return Err(Falla::nueva("disco_lleno"));
    }
    avance.etapa("mods", "");
    d.todos(lista, avance).await?;
    let mut usado = 0;
    for c in ["overrides", "client-overrides"] {
        sacar(z, c, &juego, &mut usado)?;
    }
    modrinth::reconocer(d, r, &p.id).await?;
    // Solo agrega nombres e íconos: el paquete ya quedó completo sin esto.
    let _ = contenido::reconocer(d, r, &p.id).await;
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
        archivos.push(referencia(&mods::ruta(&base, &m.archivo)?, "mods", &m.archivo, &o.proyecto, &o.version)?);
    }
    contenido::reconocer(d, r, perfil).await?;
    for (c, carpeta) in [(modrinth::Clase::Recurso, "resourcepacks"), (modrinth::Clase::Shader, "shaderpacks")] {
        for x in contenido::listar(r, perfil, c, "")?.piezas.into_iter().filter(|x| x.activo) {
            match x.origen {
                Some(o) => archivos.push(referencia(&base.join("juego").join(carpeta).join(&x.archivo), carpeta, &x.archivo, &o.proyecto, &o.version)?),
                None => faltan.push(x.nombre),
            }
        }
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
    meter(&mut z, &juego.join("config"), "overrides/config", o)?;
    if let Ok(t) = std::fs::read_to_string(juego.join("options.txt")) {
        // Ahí queda anotado el último servidor al que entró la persona.
        let t: String = t.lines().filter(|l| !l.starts_with("lastServer:")).flat_map(|l| [l, "\n"]).collect();
        z.start_file("overrides/options.txt", o)?;
        z.write_all(t.as_bytes())?;
    }
    z.finish()?;
    Ok(faltan)
}

fn referencia(de: &Path, carpeta: &str, archivo: &str, proyecto: &str, version: &str) -> Res<Value> {
    let mut enlace = url::Url::parse("https://cdn.modrinth.com").map_err(|e| Falla::nueva("interno").por(e))?;
    enlace.path_segments_mut().map_err(|()| Falla::nueva("interno"))?.extend(["data", proyecto, "versions", version, archivo]);
    Ok(json!({
        "path": format!("{carpeta}/{archivo}"),
        "hashes": { "sha1": resumen::<Sha1>(de)?, "sha512": resumen::<Sha512>(de)? },
        "downloads": [enlace.as_str()],
        "fileSize": std::fs::metadata(de)?.len(),
    }))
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
