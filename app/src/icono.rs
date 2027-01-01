//! El ícono elegido, en la ventana, la barra de tareas, junto al reloj y en los accesos directos.
use crate::Knokim;
use knokim_nucleo::{Falla, Res, rutas::escribir};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager, image::Image};
use windows::{
    Win32::{
        Foundation::{LPARAM, WPARAM},
        Storage::FileSystem::WIN32_FIND_DATAW,
        System::{
            Com::{CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, STGM_READWRITE},
            LibraryLoader::GetModuleHandleW,
        },
        UI::{
            Shell::{IShellLinkW, SHCNE_UPDATEITEM, SHCNF_PATHW, SHChangeNotify, ShellLink},
            WindowsAndMessaging::{GetSystemMetrics, ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_LOADFROMFILE, LoadImageW, SM_CXICON, SM_CXSMICON, SendMessageW, WM_SETICON},
        },
    },
    core::{HSTRING, Interface, PCWSTR},
};

/// El que Tauri pone en el `.exe`.
const DE_FABRICA: u16 = 32512;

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
    if let Some(v) = app.get_webview_window("principal").and_then(|v| v.hwnd().ok()) {
        for (cual, medida) in [(ICON_SMALL, SM_CXSMICON), (ICON_BIG, SM_CXICON)] {
            // SAFETY: la ventana existe en este hilo y el texto del archivo vive hasta después de la llamada.
            unsafe {
                let n = GetSystemMetrics(medida);
                let icono = match &ico {
                    Some(p) => LoadImageW(None, &HSTRING::from(p.as_path()), IMAGE_ICON, n, n, LR_LOADFROMFILE),
                    None => LoadImageW(GetModuleHandleW(None).ok().map(Into::into), PCWSTR(DE_FABRICA as usize as *const u16), IMAGE_ICON, n, n, Default::default()),
                };
                if let Ok(i) = icono {
                    SendMessageW(v, WM_SETICON, Some(WPARAM(cual as usize)), Some(LPARAM(i.0 as isize)));
                }
            }
        }
    }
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

fn en_accesos(app: &AppHandle, ico: Option<&Path>) {
    let Ok(exe) = std::env::current_exe() else { return };
    let ruta = app.path();
    let datos = ruta.data_dir().ok().map(|d| d.join("Microsoft"));
    let carpetas = [
        ruta.desktop_dir().ok(),
        datos.as_ref().map(|d| d.join("Windows/Start Menu/Programs")),
        datos.as_ref().map(|d| d.join("Windows/Start Menu/Programs/Knokim")),
        datos.as_ref().map(|d| d.join("Internet Explorer/Quick Launch/User Pinned/TaskBar")),
    ];
    let accesos = carpetas.into_iter().flatten().filter_map(|c| std::fs::read_dir(c).ok()).flatten().flatten().map(|e| e.path());
    // SAFETY: COM se cierra en el mismo hilo que lo abrió, y solo si abrió.
    unsafe {
        let abrio = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        for p in accesos.filter(|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lnk"))) {
            let _ = en_acceso(&p, &exe, ico);
        }
        if abrio {
            CoUninitialize();
        }
    }
}

/// Solo toca un acceso directo que abre este mismo programa.
unsafe fn en_acceso(lnk: &Path, exe: &Path, ico: Option<&Path>) -> windows::core::Result<()> {
    unsafe {
        let acceso: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        let archivo: IPersistFile = acceso.cast()?;
        let ruta = HSTRING::from(lnk);
        archivo.Load(&ruta, STGM_READWRITE)?;
        let mut abre = [0u16; 1024];
        acceso.GetPath(&mut abre, std::ptr::null_mut::<WIN32_FIND_DATAW>(), 0)?;
        let abre = String::from_utf16_lossy(abre.split(|c| *c == 0).next().unwrap_or_default());
        if !Path::new(&abre).as_os_str().eq_ignore_ascii_case(exe.as_os_str()) {
            return Ok(());
        }
        acceso.SetIconLocation(&HSTRING::from(ico.unwrap_or(exe)), 0)?;
        archivo.Save(&ruta, true)?;
        SHChangeNotify(SHCNE_UPDATEITEM, SHCNF_PATHW, Some(ruta.as_ptr().cast()), None);
    }
    Ok(())
}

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
