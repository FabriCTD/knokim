//! El instalador NSIS: el que vino adentro o uno más nuevo, que solo se usa si lo firmó la misma clave.
use crate::{Falla, Res, datos};
use base64::{Engine, engine::general_purpose::STANDARD};
use minisign_verify::{PublicKey, Signature};
use reqwest::Client;
use semver::Version;
use serde_json::Value;
use std::{os::windows::process::CommandExt, path::Path, time::Duration};

pub const PAQUETE: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/paquete.bin"));
const TOPE: usize = 300 << 20;
const SIN_VENTANA: u32 = 0x0800_0000;

#[derive(Debug, Clone)]
pub struct Nueva {
    pub version: Version,
    url: String,
    firma: String,
}

fn cliente() -> reqwest::Result<Client> {
    Client::builder().user_agent(concat!("Knokim-instalador/", env!("CARGO_PKG_VERSION"))).connect_timeout(Duration::from_secs(6)).read_timeout(Duration::from_secs(20)).build()
}

fn leer(v: &Value) -> Option<Nueva> {
    let p = &v["platforms"]["windows-x86_64"];
    let (url, firma) = (p["url"].as_str()?, p["signature"].as_str()?);
    (!firma.is_empty()).then_some(Nueva { version: Version::parse(v["version"].as_str()?.trim_start_matches('v')).ok()?, url: url.into(), firma: firma.into() })
}

/// La publicada, solo si supera a la que vino adentro. Sin internet no hay ninguna, y no es un error.
pub async fn buscar() -> Option<Nueva> {
    let c = cliente().ok()?;
    for f in datos::FUENTES {
        let pedido = async { c.get(*f).timeout(Duration::from_secs(6)).send().await?.error_for_status()?.bytes().await };
        let Ok(b) = pedido.await else { continue };
        let Some(n) = serde_json::from_slice(&b).ok().as_ref().and_then(leer) else { continue };
        let propia = Version::parse(datos::VERSION).ok();
        return (PAQUETE.is_empty() || propia.is_none_or(|p| n.version > p)).then_some(n);
    }
    None
}

fn comprobar(datos: &[u8], firma: &str, clave: &str, version: &Version) -> Result<(), String> {
    let texto = |s: &str| STANDARD.decode(s.trim()).map_err(|e| e.to_string()).and_then(|b| String::from_utf8(b).map_err(|e| e.to_string()));
    let clave = PublicKey::decode(&texto(clave)?).map_err(|e| e.to_string())?;
    let firma = Signature::decode(&texto(firma)?).map_err(|e| e.to_string())?;
    clave.verify(datos, &firma, true).map_err(|e| e.to_string())?;
    // El aviso no va firmado: sin esto alguien podría anunciar como nueva una versión vieja, con su firma legítima.
    let firmada = firma.trusted_comment().split('\t').find_map(|c| c.strip_prefix("version:")).and_then(|v| Version::parse(v.trim().trim_start_matches('v')).ok());
    if firmada.as_ref() == Some(version) { Ok(()) } else { Err(format!("anunciada {version}, firmada {firmada:?}")) }
}

pub async fn bajar(n: &Nueva, avance: impl Fn(f64)) -> Res<Vec<u8>> {
    let red = |e: reqwest::Error| Falla::nueva("sin_internet", e);
    let mut r = cliente().map_err(red)?.get(&n.url).send().await.and_then(reqwest::Response::error_for_status).map_err(red)?;
    let total = r.content_length().unwrap_or(0);
    let mut b = Vec::with_capacity((total as usize).min(TOPE));
    let mut dicho = 0;
    while let Some(c) = r.chunk().await.map_err(red)? {
        b.extend_from_slice(&c);
        if b.len() > TOPE {
            return Err(Falla::nueva("firma_mala", "demasiado grande"));
        }
        let va = b.len() as u64 * 200 / total.max(1);
        if total > 0 && va != dicho {
            dicho = va;
            avance(b.len() as f64 / total as f64);
        }
    }
    comprobar(&b, &n.firma, datos::CLAVE, &n.version).map_err(|e| Falla::nueva("firma_mala", e))?;
    Ok(b)
}

/// Con carpeta corre en silencio; sin ella muestra su propia ventana.
pub async fn correr(bytes: &[u8], carpeta: Option<&Path>) -> Res<()> {
    let falla = |e: std::io::Error| Falla::nueva("no_instala", e);
    let donde = std::env::temp_dir().join(format!("knokim-{}", std::process::id()));
    tokio::fs::create_dir_all(&donde).await.map_err(falla)?;
    let exe = donde.join("Knokim-setup.exe");
    tokio::fs::write(&exe, bytes).await.map_err(falla)?;
    let mut c = std::process::Command::new(&exe);
    if let Some(d) = carpeta {
        // NSIS lee la carpeta hasta el final de la línea: va última y sin comillas aunque tenga espacios.
        c.raw_arg("/S").raw_arg(format!("/D={}", d.display())).creation_flags(SIN_VENTANA);
    }
    let fin = tokio::process::Command::from(c).status().await;
    let _ = tokio::fs::remove_dir_all(&donde).await;
    match fin.map_err(falla)? {
        s if s.success() => Ok(()),
        s => Err(Falla::nueva("no_instala", s)),
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use serde_json::json;

    #[test]
    fn entiende_el_aviso() {
        let a = |v: &str, f: &str| json!({ "version": v, "platforms": { "windows-x86_64": { "url": "https://x/k.exe", "signature": f } } });
        assert_eq!(leer(&a("v1.2.3", "x")).unwrap().version, Version::new(1, 2, 3));
        // Antes de la primera versión publicada la web contesta sin firma.
        assert!(leer(&a("0.1.0", "")).is_none());
        assert!(leer(&a("nueva", "x")).is_none());
        assert!(leer(&json!({})).is_none());
    }

    #[test]
    fn sin_la_firma_de_knokim_no_pasa() {
        assert!(comprobar(b"algo", "", datos::CLAVE, &Version::new(1, 0, 0)).is_err());
        assert!(comprobar(b"algo", "bm8=", datos::CLAVE, &Version::new(1, 0, 0)).is_err());
        assert!(PublicKey::decode(&String::from_utf8(STANDARD.decode(datos::CLAVE).unwrap()).unwrap()).is_ok());
    }
}
