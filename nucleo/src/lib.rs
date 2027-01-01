//! Núcleo de Knokim. No sabe nada de ventanas: se puede usar entero desde la consola.

pub mod arreglos;
pub mod bloques;
pub mod compartir;
pub mod contenido;
pub mod copias;
pub mod cuentas;
pub mod descargas;
pub mod diagnostico;
pub mod falla;
pub mod historial;
pub mod importar;
pub mod java;
pub mod juego;
pub mod loaders;
pub mod mitades;
pub mod mods;
pub mod modrinth;
pub mod mundos;
pub mod paquetes;
pub mod perfiles;
pub mod plan;
pub mod puntos;
pub mod rangos;
pub mod rendimiento;
pub mod respaldo;
pub mod revision;
pub mod rutas;
pub mod servidores;
pub mod sistema;
pub mod skins;
mod sqlite;
pub mod versiones;

pub use falla::{Falla, Res};
