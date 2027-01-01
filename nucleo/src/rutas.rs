use crate::{Falla, Res, sistema};
use std::path::{Component, Path, PathBuf};

/// Carpetas de Knokim. `juego` tiene la misma forma que un `.minecraft`, así los instaladores oficiales de Forge y NeoForge andan sin trucos.
#[derive(Debug, Clone)]
pub struct Rutas {
    pub base: PathBuf,
}

impl Rutas {
    pub fn nuevas(base: impl Into<PathBuf>) -> Self {
        Self { base: base.into() }
    }

    /// `KNOKIM_DATOS` permite probar sin tocar los datos reales.
    pub fn del_sistema() -> Res<Self> {
        if let Some(p) = std::env::var_os("KNOKIM_DATOS") {
            // Java arranca parado en la carpeta del perfil: una ruta relativa ahí apuntaría a otro lado.
            return Ok(Self::nuevas(std::path::absolute(p)?));
        }
        let datos = sistema::datos().ok_or_else(|| Falla::nueva("sin_carpeta"))?;
        Ok(Self::nuevas(datos.join("Knokim")))
    }

    pub fn juego(&self) -> PathBuf {
        self.base.join("juego")
    }
    pub fn versiones(&self) -> PathBuf {
        self.juego().join("versions")
    }
    pub fn librerias(&self) -> PathBuf {
        self.juego().join("libraries")
    }
    pub fn recursos(&self) -> PathBuf {
        self.juego().join("assets")
    }
    pub fn java(&self) -> PathBuf {
        self.base.join("java")
    }
    pub fn perfiles(&self) -> PathBuf {
        self.base.join("perfiles")
    }
    pub fn temporal(&self) -> PathBuf {
        self.base.join("temporal")
    }
}

/// Une una ruta que vino de afuera y rechaza las que intentan salir de la carpeta.
pub fn dentro(base: &Path, relativa: &str) -> Res<PathBuf> {
    // En Linux la barra invertida es una letra más, y un archivo armado en Windows la usa para separar.
    let relativa = relativa.replace('\\', "/");
    let r = Path::new(&relativa);
    let sana = !relativa.is_empty()
        && !relativa.contains(':')
        && r.components().all(|c| matches!(c, Component::Normal(_) | Component::CurDir));
    if sana { Ok(base.join(r)) } else { Err(Falla::nueva("ruta_peligrosa").con("ruta", relativa)) }
}

/// Escribe al lado y después reemplaza: un corte de luz no deja el archivo por la mitad.
pub fn escribir(destino: &Path, datos: &[u8]) -> Res<()> {
    use std::io::Write;
    if let Some(p) = destino.parent() {
        std::fs::create_dir_all(p)?;
    }
    let mut nombre = destino.file_name().unwrap_or_default().to_os_string();
    nombre.push(".nuevo");
    let al_lado = destino.with_file_name(nombre);
    let mut f = std::fs::File::create(&al_lado)?;
    f.write_all(datos)?;
    f.sync_all()?;
    drop(f);
    std::fs::rename(&al_lado, destino)?;
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn no_deja_salir_de_la_carpeta() {
        let b = Path::new("C:/datos");
        for mala in ["../x", "a/../../x", "/x", "C:/x", "C:x", "\\\\servidor\\x", "a\\..\\..\\x", "x.txt:oculto", ""] {
            assert!(dentro(b, mala).is_err(), "{mala}");
        }
        assert!(dentro(b, "mods/a.jar").is_ok());
    }
}
