use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador},
    java,
    rutas::{Rutas, dentro, escribir},
    sistema, versiones,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{io::Read, process::Stdio};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Loader {
    Vanilla,
    Fabric,
    Quilt,
    Forge,
    Neoforge,
}

#[derive(Debug, Clone, Serialize)]
pub struct Opcion {
    pub version: String,
    pub estable: bool,
}

const FABRIC: &str = "https://meta.fabricmc.net/v2";
const QUILT: &str = "https://meta.quiltmc.org/v3";
const NEOFORGE: &str = "https://maven.neoforged.net/releases/net/neoforged";
const FORGE: &str = "https://maven.minecraftforge.net/net/minecraftforge/forge";

fn segura(v: &str) -> Res<&str> {
    let sana = !v.is_empty() && !v.contains("..") && v.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-+ ".contains(&b));
    if sana { Ok(v) } else { Err(Falla::nueva("version_desconocida").con("version", v)) }
}

/// Versiones del loader para un Minecraft, de la más nueva a la más vieja.
pub async fn opciones(d: &Descargador, loader: Loader, mc: &str) -> Res<Vec<Opcion>> {
    segura(mc)?;
    match loader {
        Loader::Vanilla => Ok(vec![]),
        Loader::Fabric | Loader::Quilt => {
            let base = if loader == Loader::Fabric { FABRIC } else { QUILT };
            let v: Value = match d.json(&format!("{base}/versions/loader/{mc}")).await {
                Err(e) if e.codigo == "no_existe" => return Ok(vec![]),
                otro => otro?,
            };
            let mut lista: Vec<_> = v
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|x| {
                    let version = x["loader"]["version"].as_str()?.to_owned();
                    let estable = x["loader"]["stable"].as_bool().unwrap_or(!version.contains('-'));
                    Some(Opcion { version, estable })
                })
                .collect();
            // Quilt las manda sin orden: la primera estable puede ser de hace años.
            lista.sort_by(|a, b| crate::rangos::comparar(&b.version, &a.version));
            Ok(lista)
        }
        Loader::Neoforge => {
            let (paquete, prefijo) = prefijo_neoforge(mc);
            let mut v = maven(d, &format!("{NEOFORGE}/{paquete}/maven-metadata.xml")).await?;
            v.retain(|x| x.starts_with(&prefijo));
            Ok(ordenar(v))
        }
        Loader::Forge => {
            let prefijo = format!("{mc}-");
            let mut v = maven(d, &format!("{FORGE}/maven-metadata.xml")).await?;
            v.retain(|x| x.starts_with(&prefijo));
            Ok(ordenar(v))
        }
    }
}

/// La versión de loader que ven los mods. Forge se publica como `1.20.1-47.4.0` y los mods piden `47`.
/// Quilt se hace pasar por Fabric, y qué Fabric dice ser está adentro de su archivo.
pub async fn la_que_ven(d: &Descargador, r: &Rutas, loader: Loader, version: &str) -> Res<String> {
    match loader {
        Loader::Forge => Ok(version.rsplit('-').next().unwrap_or_default().into()),
        Loader::Quilt => {
            segura(version)?;
            let ruta = format!("org/quiltmc/quilt-loader/{version}/quilt-loader-{version}.jar");
            let a = Archivo { url: format!("https://maven.quiltmc.org/repository/release/{ruta}"), destino: r.librerias().join(&ruta), sha1: None, sha512: None, tam: None };
            if !a.destino.exists() {
                d.uno(&a, &Avance::default()).await?;
            }
            let mut z = zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(&a.destino)?))?;
            let v: Value = serde_json::from_reader(z.by_name("quilt.mod.json")?)?;
            let dice = v["quilt_loader"]["provides"].as_array().into_iter().flatten().find(|x| x["id"] == "fabricloader").and_then(|x| x["version"].as_str());
            Ok(dice.unwrap_or(version).into())
        }
        _ => Ok(version.into()),
    }
}

/// NeoForge numera según Minecraft: 1.21.1 es 21.1.x y 26.2 es 26.2.0.x.
fn prefijo_neoforge(mc: &str) -> (&'static str, String) {
    if mc == "1.20.1" {
        return ("forge", "1.20.1-".into());
    }
    let corta = mc.strip_prefix("1.").unwrap_or(mc);
    let partes = corta.split('.').count();
    let faltan = if mc.starts_with("1.") { 2 } else { 3 };
    ("neoforge", format!("{corta}{}.", ".0".repeat(faltan - partes.min(faltan))))
}

fn ordenar(v: Vec<String>) -> Vec<Opcion> {
    let mut v: Vec<_> = v.into_iter().map(|x| (numeros(&x), x)).collect();
    v.sort_by(|a, b| b.cmp(a));
    v.into_iter().map(|(_, version)| Opcion { estable: !version.contains("beta") && !version.contains("alpha"), version }).collect()
}

fn numeros(v: &str) -> Vec<u64> {
    v.split(|c: char| !c.is_ascii_digit()).filter_map(|p| p.parse().ok()).collect()
}

async fn maven(d: &Descargador, url: &str) -> Res<Vec<String>> {
    let t = String::from_utf8_lossy(&d.bytes(url).await?).into_owned();
    Ok(t.split("<version>").skip(1).filter_map(|p| p.split_once("</version>")).map(|(v, _)| v.trim().to_owned()).collect())
}

/// Deja lista la versión y devuelve el identificador para abrirla.
pub async fn instalar(d: &Descargador, r: &Rutas, loader: Loader, mc: &str, version: &str, avance: &Avance) -> Res<String> {
    segura(mc)?;
    if loader == Loader::Vanilla {
        return Ok(mc.to_owned());
    }
    segura(version)?;
    avance.etapa("loader", version);
    match loader {
        Loader::Vanilla => unreachable!(),
        Loader::Fabric | Loader::Quilt => {
            let (base, nombre) = if loader == Loader::Fabric { (FABRIC, "fabric-loader") } else { (QUILT, "quilt-loader") };
            let id = format!("{nombre}-{version}-{mc}");
            let ruta = r.versiones().join(&id).join(format!("{id}.json"));
            if !ruta.exists() {
                let b = d.bytes(&format!("{base}/versions/loader/{mc}/{version}/profile/json")).await?;
                let v: Value = serde_json::from_slice(&b)?;
                if v["id"].as_str() != Some(&id) {
                    return Err(Falla::nueva("datos_rotos").con("version", id));
                }
                escribir(&ruta, &b)?;
            }
            Ok(id)
        }
        Loader::Neoforge | Loader::Forge => con_instalador(d, r, loader, mc, version, avance).await,
    }
}

async fn con_instalador(d: &Descargador, r: &Rutas, loader: Loader, mc: &str, version: &str, avance: &Avance) -> Res<String> {
    let marca = r.versiones().join(format!("{loader:?}-{version}.instalado").to_lowercase());
    if let Ok(id) = std::fs::read_to_string(&marca) {
        if dentro(&r.versiones(), &id)?.join(format!("{id}.json")).exists() {
            return Ok(id);
        }
    }
    let url = if loader == Loader::Forge {
        format!("{FORGE}/{version}/forge-{version}-installer.jar")
    } else {
        let p = prefijo_neoforge(mc).0;
        format!("{NEOFORGE}/{p}/{version}/{p}-{version}-installer.jar")
    };
    let sha1 = String::from_utf8_lossy(&d.bytes(&format!("{url}.sha1")).await?).trim().to_owned();
    let jar = r.temporal().join(format!("{loader:?}-{version}-instalador.jar"));
    d.uno(&Archivo { url, destino: jar.clone(), sha1: Some(sha1), ..Default::default() }, avance).await?;

    let mut z = zip::ZipArchive::new(std::fs::File::open(&jar)?)?;
    let mut texto = String::new();
    z.by_name("install_profile.json")?.read_to_string(&mut texto)?;
    let perfil: Value = serde_json::from_str(&texto)?;

    let id = if perfil["versionInfo"].is_object() {
        forge_viejo(r, &mut z, &perfil)?
    } else {
        let id = perfil["version"].as_str().ok_or_else(|| Falla::nueva("datos_rotos"))?.to_owned();
        let madre = versiones::leer(d, r, mc, avance).await?;
        let javaw = java::preparar(d, r, madre.java_version.as_ref(), avance).await?;
        avance.etapa("loader", version);
        // El instalador oficial se niega a trabajar en una carpeta sin este archivo.
        let perfiles = r.juego().join("launcher_profiles.json");
        if !perfiles.exists() {
            escribir(&perfiles, br#"{"profiles":{}}"#)?;
        }
        let orden = if loader == Loader::Forge { "--installClient" } else { "--install-client" };
        let mut c = tokio::process::Command::new(javaw.with_file_name(sistema::JAVA_CON_TEXTO));
        c.arg("-jar").arg(&jar).arg(orden).arg(r.juego()).current_dir(r.temporal()).stdin(Stdio::null()).kill_on_drop(true);
        sistema::sin_consola(&mut c);
        let salida = c.output().await?;
        if !salida.status.success() {
            let t = String::from_utf8_lossy(&salida.stdout);
            let cola: Vec<_> = t.lines().rev().take(8).collect();
            return Err(Falla::nueva("loader_no_instalo").con("version", version).por(cola.into_iter().rev().collect::<Vec<_>>().join("\n")));
        }
        id
    };
    if !dentro(&r.versiones(), &id)?.join(format!("{id}.json")).exists() {
        return Err(Falla::nueva("loader_no_instalo").con("version", version));
    }
    escribir(&marca, id.as_bytes())?;
    let _ = std::fs::remove_file(jar);
    Ok(id)
}

/// Los instaladores anteriores a 2017 no se pueden usar sin ventana: se hace a mano lo mismo que hacen ellos.
fn forge_viejo(r: &Rutas, z: &mut zip::ZipArchive<std::fs::File>, perfil: &Value) -> Res<String> {
    let roto = || Falla::nueva("datos_rotos");
    let mut info = perfil["versionInfo"].clone();
    let id = info["id"].as_str().ok_or_else(roto)?.to_owned();
    let nombre = perfil["install"]["path"].as_str().ok_or_else(roto)?;
    let interno = perfil["install"]["filePath"].as_str().ok_or_else(roto)?;
    let mut b = vec![];
    z.by_name(interno)?.read_to_end(&mut b)?;
    escribir(&dentro(&r.librerias(), &versiones::ruta_maven(nombre)?)?, &b)?;
    for l in info["libraries"].as_array_mut().into_iter().flatten() {
        if l["name"].as_str() == Some(nombre) {
            l["downloads"] = serde_json::json!({ "artifact": { "url": "" } });
        } else if l["url"].as_str().is_some_and(|u| u.starts_with("http://")) {
            l["url"] = "https://maven.minecraftforge.net/".into();
        }
    }
    escribir(&dentro(&r.versiones(), &id)?.join(format!("{id}.json")), &serde_json::to_vec_pretty(&info)?)?;
    Ok(id)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn numera_como_neoforge() {
        assert_eq!(prefijo_neoforge("1.21.1").1, "21.1.");
        assert_eq!(prefijo_neoforge("1.21").1, "21.0.");
        assert_eq!(prefijo_neoforge("26.2").1, "26.2.0.");
        assert_eq!(prefijo_neoforge("26.4.1").1, "26.4.1.");
    }

    #[test]
    fn ordena_por_numero_y_no_por_letra() {
        let v = ordenar(vec!["21.1.9".into(), "21.1.100".into(), "21.1.20-beta".into()]);
        assert_eq!(v[0].version, "21.1.100");
        assert!(!v[1].estable);
    }
}
