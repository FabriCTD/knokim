use serde::Serialize;
use std::{collections::BTreeMap, fmt};

/// Un error con código fijo y datos sueltos. El texto lo pone la interfaz, en el idioma de cada uno.
#[derive(Debug, Clone, Serialize)]
pub struct Falla {
    pub codigo: &'static str,
    pub datos: BTreeMap<&'static str, String>,
    /// Detalle técnico, para el registro.
    pub causa: String,
}

pub type Res<T> = Result<T, Falla>;

impl Falla {
    pub fn nueva(codigo: &'static str) -> Self {
        Self { codigo, datos: BTreeMap::new(), causa: String::new() }
    }

    pub fn con(mut self, clave: &'static str, valor: impl ToString) -> Self {
        self.datos.insert(clave, valor.to_string());
        self
    }

    pub fn por(mut self, causa: impl fmt::Display) -> Self {
        self.causa = causa.to_string();
        self
    }
}

impl fmt::Display for Falla {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} {:?} {}", self.codigo, self.datos, self.causa)
    }
}

impl std::error::Error for Falla {}

impl From<std::io::Error> for Falla {
    fn from(e: std::io::Error) -> Self {
        let codigo = match e.kind() {
            std::io::ErrorKind::StorageFull => "disco_lleno",
            std::io::ErrorKind::PermissionDenied => "sin_permiso",
            _ => "archivo",
        };
        Self::nueva(codigo).por(e)
    }
}

impl From<reqwest::Error> for Falla {
    fn from(e: reqwest::Error) -> Self {
        let codigo = if e.is_connect() || e.is_timeout() { "sin_internet" } else { "servidor" };
        // La dirección puede llevar datos de la persona: no va al registro.
        Self::nueva(codigo).por(e.without_url())
    }
}

impl From<serde_json::Error> for Falla {
    fn from(e: serde_json::Error) -> Self {
        Self::nueva("datos_rotos").por(e)
    }
}

impl From<zip::result::ZipError> for Falla {
    fn from(e: zip::result::ZipError) -> Self {
        Self::nueva("comprimido_roto").por(e)
    }
}
