//! La parte del ícono que solo existe en Windows, la barra de tareas y los accesos directos.
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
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

pub fn en_ventana(app: &AppHandle, ico: Option<&PathBuf>) {
    if let Some(v) = app.get_webview_window("principal").and_then(|v| v.hwnd().ok()) {
        for (cual, medida) in [(ICON_SMALL, SM_CXSMICON), (ICON_BIG, SM_CXICON)] {
            // SAFETY: la ventana existe en este hilo y el texto del archivo vive hasta después de la llamada.
            unsafe {
                let n = GetSystemMetrics(medida);
                let icono = match ico {
                    Some(p) => LoadImageW(None, &HSTRING::from(p.as_path()), IMAGE_ICON, n, n, LR_LOADFROMFILE),
                    None => LoadImageW(GetModuleHandleW(None).ok().map(Into::into), PCWSTR(DE_FABRICA as usize as *const u16), IMAGE_ICON, n, n, Default::default()),
                };
                if let Ok(i) = icono {
                    SendMessageW(v, WM_SETICON, Some(WPARAM(cual as usize)), Some(LPARAM(i.0 as isize)));
                }
            }
        }
    }
}

pub fn en_accesos(app: &AppHandle, ico: Option<&Path>) {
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
