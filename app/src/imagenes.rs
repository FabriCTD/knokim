//! `http://imagen.localhost/<tipo>/<perfil>/<archivo>?ancho=n`, o `imagen://localhost/…` en Linux: lo único del disco que la interfaz puede ver.
use crate::Knokim;
use knokim_nucleo::{Res, Falla, bloques, contenido, mods, perfiles, rutas::{Rutas, dentro, escribir}};
use std::path::{Path, PathBuf};
use tauri::http::{Response, StatusCode, Uri};

pub fn responder(k: &Knokim, uri: &Uri) -> Response<Vec<u8>> {
    let armar = |s: StatusCode, tipo: &str, b: Vec<u8>| {
        Response::builder()
            .status(s)
            .header("Content-Type", tipo)
            .header("Access-Control-Allow-Origin", "*")
            .header("Cache-Control", "max-age=60")
            .body(b)
            .unwrap_or_default()
    };
    match buscar(k, uri) {
        Ok(b) => {
            let tipo = if b.starts_with(b"\x89PNG") { "image/png" } else if b.starts_with(b"RIFF") { "image/webp" } else { "image/jpeg" };
            armar(StatusCode::OK, tipo, b)
        }
        Err(_) => armar(StatusCode::NOT_FOUND, "text/plain", vec![]),
    }
}

fn descifrar(s: &str) -> String {
    let b = s.as_bytes();
    let mut v = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let par = b.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok());
        if let (b'%', Some(x)) = (b[i], par) {
            v.push(x);
            i += 3;
        } else {
            v.push(b[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&v).into_owned()
}

fn buscar(k: &Knokim, uri: &Uri) -> Res<Vec<u8>> {
    let r = &k.rutas;
    let p: Vec<_> = uri.path().trim_start_matches('/').split('/').map(descifrar).collect();
    let ancho = uri.query().and_then(|q| q.strip_prefix("ancho=")).and_then(|n| n.parse::<u32>().ok()).filter(|n| (16..=2560).contains(n));
    let no = || Falla::nueva("no_existe");
    match p.iter().map(String::as_str).collect::<Vec<_>>().as_slice() {
        ["mundo", perfil, mundo] => Ok(std::fs::read(dentro(&perfiles::carpeta_juego(r, perfil)?.join("saves"), mundo)?.join("icon.png"))?),
        ["foto", perfil, archivo] => chica(r, &dentro(&perfiles::carpeta_juego(r, perfil)?.join("screenshots"), archivo)?, ancho),
        ["fondo", archivo] => chica(r, &dentro(&r.base.join("fondos"), archivo)?, ancho),
        ["icono", perfil, _] => Ok(std::fs::read(perfiles::carpeta(r, perfil)?.join("icono.png"))?),
        ["bloque", cual] => Ok(std::fs::read(bloques::ruta(r, cual)?)?),
        ["skin", archivo] => Ok(std::fs::read(dentro(&r.base.join("skins"), archivo)?)?),
        ["recurso", perfil, archivo] => {
            let ruta = dentro(&perfiles::carpeta_juego(r, perfil)?.join("resourcepacks"), archivo)?;
            contenido::icono(&ruta).and_then(|b| achicar(&b, 96)).ok_or_else(no)
        }
        ["mod", perfil, archivo] => {
            let ruta = mods::ruta(&perfiles::carpeta(r, perfil)?, archivo)?;
            let m = ruta.metadata()?;
            let copia = dentro(&miniaturas(r), &format!("mod-{}-{}.png", mods::limpio(archivo), m.len()))?;
            if let Ok(b) = std::fs::read(&copia) {
                return if b.is_empty() { Err(no()) } else { Ok(b) };
            }
            // También se recuerda que no tiene ícono, para no abrir el archivo cada vez.
            let b = mods::icono(&ruta).and_then(|b| achicar(&b, 96)).unwrap_or_default();
            escribir(&copia, &b)?;
            if b.is_empty() { Err(no()) } else { Ok(b) }
        }
        ["traer", propuesta, pieza] => {
            let ruta = {
                let v = k.propuestas.lock().unwrap();
                let p = propuesta.parse::<usize>().ok().and_then(|i| v.get(i)).ok_or_else(no)?;
                p.origen.join(&pieza.parse::<usize>().ok().and_then(|i| p.piezas.get(i)).ok_or_else(no)?.ruta)
            };
            if ruta.is_dir() { Ok(std::fs::read(ruta.join("icon.png"))?) } else { mods::icono(&ruta).and_then(|b| achicar(&b, 96)).ok_or_else(no) }
        }
        _ => Err(no()),
    }
}

fn miniaturas(r: &Rutas) -> PathBuf {
    r.temporal().join("miniaturas")
}

fn chica(r: &Rutas, ruta: &Path, ancho: Option<u32>) -> Res<Vec<u8>> {
    let Some(ancho) = ancho else { return Ok(std::fs::read(ruta)?) };
    let nombre = ruta.file_name().unwrap_or_default().to_string_lossy();
    let copia = dentro(&miniaturas(r), &format!("{ancho}-{}-{nombre}.img", ruta.metadata()?.len()))?;
    if let Ok(b) = std::fs::read(&copia) {
        return Ok(b);
    }
    let b = achicar(&std::fs::read(ruta)?, ancho).ok_or_else(|| Falla::nueva("imagen_rota"))?;
    escribir(&copia, &b)?;
    Ok(b)
}

pub fn achicar(b: &[u8], ancho: u32) -> Option<Vec<u8>> {
    let mut lector = image::ImageReader::new(std::io::Cursor::new(b)).with_guessed_format().ok()?;
    let mut topes = image::Limits::default();
    topes.max_image_width = Some(16_384);
    topes.max_image_height = Some(16_384);
    lector.limits(topes);
    let i = lector.decode().ok()?;
    let i = if i.width() > ancho { i.thumbnail(ancho, ancho * 4) } else { i };
    let mut v = std::io::Cursor::new(vec![]);
    // Un fondo en PNG pesa diez veces más y no se nota la diferencia.
    if ancho > 256 {
        image::DynamicImage::from(i.to_rgb8()).write_with_encoder(image::codecs::jpeg::JpegEncoder::new_with_quality(&mut v, 90)).ok()?;
    } else {
        i.write_to(&mut v, image::ImageFormat::Png).ok()?;
    }
    Some(v.into_inner())
}
