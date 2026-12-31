//! Núcleo de Knokim. No sabe nada de ventanas: se puede usar entero desde la consola.

pub mod descargas;
pub mod falla;
pub mod java;
pub mod juego;
pub mod loaders;
pub mod mods;
pub mod modrinth;
pub mod mundos;
pub mod perfiles;
pub mod rendimiento;
pub mod rutas;
pub mod servidores;
pub mod versiones;

pub use falla::{Falla, Res};
