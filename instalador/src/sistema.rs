//! Lo que ya hay instalado, según el registro que deja el instalador de Tauri.
use crate::{Falla, Res, datos};
use std::{path::PathBuf, ptr::null_mut};
use windows_sys::Win32::{Globalization::GetUserDefaultUILanguage, System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_SZ, RegGetValueW}};

pub struct Instalado {
    pub version: String,
    pub carpeta: PathBuf,
    principal: String,
}

impl Instalado {
    pub fn programa(&self) -> PathBuf {
        self.carpeta.join(&self.principal)
    }
}

fn ancho(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

fn registro(ruta: &str, nombre: &str) -> Option<String> {
    let (ruta, nombre) = (ancho(ruta), ancho(nombre));
    let mut b = [0u16; 2048];
    let mut n = size_of_val(&b) as u32;
    // SAFETY: los textos terminan en cero y `n` dice cuántos bytes entran en `b`.
    let r = unsafe { RegGetValueW(HKEY_CURRENT_USER, ruta.as_ptr(), nombre.as_ptr(), RRF_RT_REG_SZ, null_mut(), b.as_mut_ptr().cast(), &mut n) };
    let fin = (n as usize / 2).saturating_sub(1);
    (r == 0).then(|| String::from_utf16_lossy(&b[..fin.min(b.len())])).filter(|s| !s.is_empty())
}

pub fn instalado() -> Option<Instalado> {
    let ruta = format!(r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{}", datos::PRODUCTO);
    let carpeta = PathBuf::from(registro(&ruta, "InstallLocation")?.trim_matches('"'));
    let i = Instalado { version: registro(&ruta, "DisplayVersion")?, carpeta, principal: registro(&ruta, "MainBinaryName").unwrap_or_else(|| "knokim.exe".into()) };
    // Borrar la carpeta a mano deja el registro: eso no es tenerlo instalado.
    i.programa().exists().then_some(i)
}

pub fn carpeta_comun() -> PathBuf {
    std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_default().join(datos::PRODUCTO)
}

/// Siempre una carpeta solo para Knokim: desinstalar borra lo de adentro.
pub fn carpeta_propia(c: PathBuf) -> Res<PathBuf> {
    let propia = c.file_name().is_some_and(|n| n.to_string_lossy().eq_ignore_ascii_case(datos::PRODUCTO)) || instalado().is_some_and(|i| i.carpeta == c);
    let c = if propia { c } else { c.join(datos::PRODUCTO) };
    if !c.is_absolute() {
        return Err(Falla::nueva("carpeta_mala", c.display()));
    }
    let habia = c.exists();
    let prueba = c.join(".knokim-prueba");
    let r = std::fs::create_dir_all(&c).and_then(|()| std::fs::write(&prueba, b""));
    let _ = std::fs::remove_file(&prueba);
    if !habia {
        let _ = std::fs::remove_dir(&c);
    }
    r.map(|()| c).map_err(|e| Falla::nueva("carpeta_mala", e))
}

pub fn acceso_escritorio() -> Option<PathBuf> {
    let d = registro(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Shell Folders", "Desktop")?;
    Some(PathBuf::from(d).join(format!("{}.lnk", datos::PRODUCTO)))
}

pub fn idioma() -> &'static str {
    const ESPANOL: u16 = 0x0a;
    // SAFETY: no recibe nada. Los diez bits bajos son el idioma, sin el país.
    if unsafe { GetUserDefaultUILanguage() } & 0x3ff == ESPANOL { "es" } else { "en" }
}
