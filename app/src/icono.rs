//! El ícono elegido, en la ventana, la barra de tareas, junto al reloj y en los accesos directos.
use crate::Knokim;
#[cfg(windows)]
use crate::icono_windows::{en_accesos, en_ventana};
use knokim_nucleo::{Falla, Res, rutas::escribir};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, image::Image};
/// Windows recuerda los íconos por nombre de archivo: cada cambio usa uno nuevo.
fn guardado(base: &Path) -> Option<PathBuf> {
    std::fs::read_dir(base).ok()?.flatten().map(|e| e.path()).find(|p| p.extension().is_some_and(|x| x == "ico"))
}

/// Un `.ico` con cada medida en PNG.
fn armar_ico(pngs: &[Vec<u8>]) -> Res<Vec<u8>> {
    let mut cabeza = vec![0, 0, 1, 0];
    cabeza.extend((pngs.len() as u16).to_le_bytes());
    let mut lugar = 6 + 16 * pngs.len();
    for b in pngs {
        let (w, h) = image::load_from_memory_with_format(b, image::ImageFormat::Png).map(|i| (i.width(), i.height())).map_err(|e| Falla::nueva("interno").por(e))?;
        // 256 se escribe como 0.
        cabeza.extend([w as u8, h as u8, 0, 0, 1, 0, 32, 0]);
        cabeza.extend((b.len() as u32).to_le_bytes());
        cabeza.extend((lugar as u32).to_le_bytes());
        lugar += b.len();
    }
    cabeza.extend(pngs.concat());
    Ok(cabeza)
}

/// Sin dibujos vuelve el original.
pub fn cambiar(app: &AppHandle, pngs: &[Vec<u8>]) -> Res<()> {
    let base = app.state::<Knokim>().rutas.base.clone();
    let viejo = guardado(&base);
    if !pngs.is_empty() {
        let n = std::time::UNIX_EPOCH.elapsed().unwrap_or_default().as_millis();
        escribir(&base.join(format!("icono-{n}.ico")), &armar_ico(pngs)?)?;
    }
    if let Some(v) = viejo {
        let _ = std::fs::remove_file(v);
    }
    let ico = guardado(&base);
    let a = app.clone();
    app.run_on_main_thread(move || poner(&a)).map_err(|e| Falla::nueva("interno").por(e))?;
    // Con otra carpeta de datos es una prueba: los accesos directos de la persona no se tocan.
    if std::env::var_os("KNOKIM_DATOS").is_none() {
        en_accesos(app, ico.as_deref());
    }
    Ok(())
}

/// En la ventana abierta y junto al reloj. Va en el hilo de la ventana.
pub fn poner(app: &AppHandle) {
    let ico = guardado(&app.state::<Knokim>().rutas.base);
    en_ventana(app, ico.as_ref());
    if let Some(t) = app.tray_by_id("knokim") {
        let _ = t.set_icon(ico.and_then(|p| para_el_reloj(&p)).or_else(|| app.default_window_icon().cloned()));
    }
}

/// La medida de 32, que es la cuarta.
fn para_el_reloj(p: &Path) -> Option<Image<'static>> {
    let b = std::fs::read(p).ok()?;
    let entrada = b.get(6 + 16 * 3..6 + 16 * 4)?;
    let n = |i: usize| u32::from_le_bytes(entrada[i..i + 4].try_into().unwrap()) as usize;
    let i = image::load_from_memory(b.get(n(12)..n(12) + n(8))?).ok()?.into_rgba8();
    Some(Image::new_owned(i.to_vec(), i.width(), i.height()))
}

#[cfg(not(windows))]
fn en_ventana(app: &AppHandle, ico: Option<&PathBuf>) {
    let cual = ico.and_then(|p| para_el_reloj(p)).or_else(|| app.default_window_icon().cloned());
    if let (Some(v), Some(i)) = (app.get_webview_window("principal"), cual) {
        let _ = v.set_icon(i);
    }
}

/// En Linux el menú de aplicaciones usa el ícono del paquete, que es de solo lectura.
#[cfg(not(windows))]
fn en_accesos(_: &AppHandle, _: Option<&Path>) {}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn arma_un_ico_que_se_lee() {
        let pngs: Vec<_> = [16u32, 20, 24, 32, 256]
            .iter()
            .map(|n| {
                let mut b = std::io::Cursor::new(vec![]);
                image::RgbaImage::from_pixel(*n, *n, image::Rgba([255, 214, 10, 255])).write_to(&mut b, image::ImageFormat::Png).unwrap();
                b.into_inner()
            })
            .collect();
        let ico = armar_ico(&pngs).unwrap();
        assert_eq!(&ico[..6], &[0, 0, 1, 0, 5, 0]);
        assert_eq!(ico.len(), 6 + 16 * 5 + pngs.iter().map(Vec::len).sum::<usize>());
        let t = std::env::temp_dir().join(format!("knokim-{}.ico", std::process::id()));
        std::fs::write(&t, &ico).unwrap();
        let i = para_el_reloj(&t).unwrap();
        std::fs::remove_file(t).unwrap();
        assert_eq!((i.width(), i.height()), (32, 32));
    }
}
