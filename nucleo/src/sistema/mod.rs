//! Lo que cambia de un sistema operativo a otro. El resto del núcleo no pregunta dónde está.
use serde::Serialize;
use std::path::PathBuf;

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::*;

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
pub use linux::*;

#[derive(Debug, Serialize, PartialEq)]
pub struct Lugar {
    pub que: &'static str,
    pub carpeta: PathBuf,
}

#[derive(Debug, Clone, Serialize)]
pub struct Pc {
    pub procesador: String,
    pub placas: Vec<String>,
    /// Tiene una placa de video con su propia memoria.
    pub dedicada: bool,
    pub memoria_mb: u32,
    pub hz: u32,
    pub ancho: u32,
    pub alto: u32,
    pub bateria: bool,
}

/// `es` o `en`, según el sistema.
pub fn idioma() -> String {
    if idioma_del_sistema().starts_with("es") { "es".into() } else { "en".into() }
}
