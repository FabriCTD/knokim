//! Las skins guardadas, las que trae Minecraft y las de otros jugadores.
use crate::{Falla, Res, descargas::Descargador, perfiles::ahora, rutas::{Rutas, dentro, escribir}};
use base64::{Engine, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{io::Read, path::PathBuf};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Skin {
    pub archivo: String,
    pub nombre: String,
    /// Brazos de 3 píxeles en vez de 4.
    pub fina: bool,
    pub agregada: u64,
}

const TOPE: u64 = 1 << 20;

fn carpeta(r: &Rutas) -> PathBuf {
    r.base.join("skins")
}

fn ruta(r: &Rutas, archivo: &str) -> Res<PathBuf> {
    dentro(&carpeta(r), archivo)
}

fn guardar(r: &Rutas, v: &[Skin]) -> Res<()> {
    escribir(&carpeta(r).join("lista.json"), &serde_json::to_vec_pretty(v)?)
}

pub fn listar(r: &Rutas) -> Vec<Skin> {
    let v: Vec<Skin> = std::fs::read(carpeta(r).join("lista.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    v.into_iter().filter(|s| ruta(r, &s.archivo).is_ok_and(|p| p.is_file())).collect()
}

/// Devuelve si es de brazos finos. Minecraft solo acepta PNG de 64 x 64 o, las viejas, de 64 x 32.
pub fn revisar(png: &[u8]) -> Res<bool> {
    let mal = || Falla::nueva("skin_mal");
    if !png.starts_with(b"\x89PNG\r\n\x1a\n") || png.len() as u64 > TOPE {
        return Err(mal());
    }
    let mut lector = image::ImageReader::with_format(std::io::Cursor::new(png), image::ImageFormat::Png);
    let mut topes = image::Limits::default();
    (topes.max_image_width, topes.max_image_height) = (Some(64), Some(64));
    lector.limits(topes);
    let i = lector.decode().map_err(|e| mal().por(e))?.to_rgba8();
    match i.dimensions() {
        (64, 32) => Ok(false),
        // Con brazos de 3 píxeles, las dos últimas columnas del derecho no se usan.
        (64, 64) => Ok((54..56).all(|x| (20..32).all(|y| i.get_pixel(x, y)[3] == 0))),
        _ => Err(mal()),
    }
}

/// La misma imagen no se guarda dos veces: la que ya estaba pasa a ser la primera.
pub fn sumar(r: &Rutas, png: &[u8], nombre: &str, fina: Option<bool>) -> Res<Skin> {
    let parece = revisar(png)?;
    let archivo = format!("{}.png", &hex::encode(Sha256::digest(png))[..20]);
    let mut v = listar(r);
    let s = match v.iter().position(|s| s.archivo == archivo) {
        Some(i) => v.remove(i),
        None => {
            escribir(&ruta(r, &archivo)?, png)?;
            Skin { archivo, nombre: limpio(nombre), fina: fina.unwrap_or(parece), agregada: ahora() }
        }
    };
    v.insert(0, s.clone());
    guardar(r, &v)?;
    Ok(s)
}

pub fn sumar_archivo(r: &Rutas, de: &std::path::Path) -> Res<Skin> {
    if de.metadata()?.len() > TOPE {
        return Err(Falla::nueva("skin_mal"));
    }
    sumar(r, &std::fs::read(de)?, &de.file_stem().unwrap_or_default().to_string_lossy(), None)
}

fn limpio(nombre: &str) -> String {
    let n: String = nombre.trim().chars().filter(|c| !c.is_control()).take(40).collect();
    if n.is_empty() { "Skin".into() } else { n }
}

pub fn cambiar(r: &Rutas, archivo: &str, nombre: &str, fina: bool) -> Res<()> {
    let mut v = listar(r);
    let s = v.iter_mut().find(|s| s.archivo == archivo).ok_or_else(|| Falla::nueva("no_existe"))?;
    (s.nombre, s.fina) = (limpio(nombre), fina);
    guardar(r, &v)
}

/// A la papelera de Windows: puede ser la única copia.
pub fn quitar(r: &Rutas, archivo: &str) -> Res<()> {
    let mut v = listar(r);
    let i = v.iter().position(|s| s.archivo == archivo).ok_or_else(|| Falla::nueva("no_existe"))?;
    trash::delete(ruta(r, archivo)?).map_err(|e| Falla::nueva("no_se_borro").por(e))?;
    v.remove(i);
    guardar(r, &v)
}

pub fn leer(r: &Rutas, archivo: &str) -> Res<Vec<u8>> {
    Ok(std::fs::read(ruta(r, archivo)?)?)
}

/// Salen del Minecraft que la persona ya bajó: son de Mojang y Knokim no las reparte.
pub fn clasicas(r: &Rutas) -> Vec<String> {
    let hechas = || -> Vec<String> {
        let mut v: Vec<_> = std::fs::read_dir(carpeta(r)).into_iter().flatten().flatten().filter_map(|e| Some(e.file_name().to_str()?.strip_prefix("juego-wide-")?.strip_suffix(".png")?.to_owned())).collect();
        v.sort_by_key(|n| (n != "steve", n != "alex", n.clone()));
        v
    };
    let ya = hechas();
    if !ya.is_empty() {
        return ya;
    }
    for e in std::fs::read_dir(r.versiones()).into_iter().flatten().flatten() {
        let jar = e.path().join(e.file_name()).with_added_extension("jar");
        let Some(mut z) = std::fs::File::open(jar).ok().and_then(|f| zip::ZipArchive::new(f).ok()) else { continue };
        let nombres: Vec<String> = z.file_names().flatten().filter(|n| n.starts_with("assets/minecraft/textures/entity/player/") && n.ends_with(".png")).map(|n| n.into_owned()).collect();
        for n in nombres {
            let mut trozos = n.rsplit('/');
            let (Some(cual), Some(modelo @ ("wide" | "slim"))) = (trozos.next(), trozos.next()) else { continue };
            let mut b = vec![];
            let leida = z.by_name(&n).is_ok_and(|f| f.take(TOPE).read_to_end(&mut b).is_ok());
            if leida && revisar(&b).is_ok() {
                let _ = ruta(r, &format!("juego-{modelo}-{cual}")).and_then(|p| escribir(&p, &b));
            }
        }
        let v = hechas();
        if !v.is_empty() {
            return v;
        }
    }
    vec![]
}

/// Mojang manda estas direcciones sin cifrar. Cualquier otro sitio se rechaza.
fn de_mojang(url: &str) -> Res<String> {
    let id = url.strip_prefix("https://textures.minecraft.net/texture/").or_else(|| url.strip_prefix("http://textures.minecraft.net/texture/"));
    match id {
        Some(id) if !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric()) => Ok(id.into()),
        _ => Err(Falla::nueva("datos_rotos")),
    }
}

/// Baja la skin o la capa de una cuenta y devuelve con qué nombre quedó.
pub async fn textura(d: &Descargador, r: &Rutas, url: &str) -> Res<String> {
    let id = de_mojang(url)?;
    let archivo = format!("textura-{id}.png");
    let p = ruta(r, &archivo)?;
    if !p.is_file() {
        let b = d.bytes(&format!("https://textures.minecraft.net/texture/{id}")).await?;
        escribir(&p, &b)?;
    }
    Ok(archivo)
}

pub async fn de_jugador(d: &Descargador, r: &Rutas, nombre: &str) -> Res<Skin> {
    let nombre = nombre.trim();
    let nadie = || Falla::nueva("sin_jugador").con("nombre", nombre);
    if !(1..=16).contains(&nombre.len()) || !nombre.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_') {
        return Err(nadie());
    }
    let cambiar = |e: Falla| if e.codigo == "no_existe" { nadie() } else { e };
    let quien: Value = d.json(&format!("https://api.minecraftservices.com/minecraft/profile/lookup/name/{nombre}")).await.map_err(cambiar)?;
    let id = quien["id"].as_str().filter(|s| s.bytes().all(|b| b.is_ascii_alphanumeric())).ok_or_else(nadie)?;
    let perfil: Value = d.json(&format!("https://sessionserver.mojang.com/session/minecraft/profile/{id}")).await.map_err(cambiar)?;
    let (url, fina) = su_skin(&perfil).ok_or_else(|| Falla::nueva("jugador_sin_skin").con("nombre", nombre))?;
    let b = d.bytes(&format!("https://textures.minecraft.net/texture/{}", de_mojang(&url)?)).await?;
    sumar(r, &b, quien["name"].as_str().unwrap_or(nombre), Some(fina))
}

fn su_skin(perfil: &Value) -> Option<(String, bool)> {
    let p = perfil["properties"].as_array()?.iter().find(|p| p["name"] == "textures")?["value"].as_str()?;
    let v: Value = serde_json::from_slice(&STANDARD.decode(p).ok()?).ok()?;
    let s = &v["textures"]["SKIN"];
    Some((s["url"].as_str()?.into(), s["metadata"]["model"] == "slim"))
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn png(alto: u32, pinta: impl Fn(u32, u32) -> u8) -> Vec<u8> {
        let i = image::RgbaImage::from_fn(64, alto, |x, y| image::Rgba([90, 120, 200, pinta(x, y)]));
        let mut b = std::io::Cursor::new(vec![]);
        i.write_to(&mut b, image::ImageFormat::Png).unwrap();
        b.into_inner()
    }

    #[test]
    fn reconoce_el_modelo_y_rechaza_lo_que_no_es_skin() {
        assert!(!revisar(&png(64, |_, _| 255)).unwrap());
        assert!(revisar(&png(64, |x, y| if (54..56).contains(&x) && (20..32).contains(&y) { 0 } else { 255 })).unwrap());
        assert!(!revisar(&png(32, |_, _| 255)).unwrap());
        assert_eq!(revisar(&png(48, |_, _| 255)).unwrap_err().codigo, "skin_mal");
        assert_eq!(revisar(b"hola").unwrap_err().codigo, "skin_mal");
    }

    #[test]
    fn no_guarda_dos_veces_la_misma() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let (a, b) = (png(64, |_, _| 255), png(64, |x, _| if x > 50 { 0 } else { 255 }));
        let primera = sumar(&r, &a, "  Mía  ", None).unwrap();
        sumar(&r, &b, "", None).unwrap();
        cambiar(&r, &primera.archivo, "Otra", true).unwrap();
        sumar(&r, &a, "repetida", None).unwrap();
        let v = listar(&r);
        assert_eq!(v.iter().map(|s| (s.nombre.as_str(), s.fina)).collect::<Vec<_>>(), [("Otra", true), ("Skin", true)]);
        assert!(cambiar(&r, "../cuentas.bin", "x", true).is_err());
    }

    #[test]
    fn solo_acepta_texturas_de_mojang() {
        assert_eq!(de_mojang("http://textures.minecraft.net/texture/ab12").unwrap(), "ab12");
        for u in ["https://otro.com/texture/ab", "http://textures.minecraft.net/texture/../x", "http://textures.minecraft.net/texture/"] {
            assert!(de_mojang(u).is_err());
        }
        let dato = STANDARD.encode(r#"{"textures":{"SKIN":{"url":"http://textures.minecraft.net/texture/ab","metadata":{"model":"slim"}}}}"#);
        assert_eq!(su_skin(&serde_json::json!({ "properties": [{ "name": "textures", "value": dato }] })), Some(("http://textures.minecraft.net/texture/ab".into(), true)));
    }
}
