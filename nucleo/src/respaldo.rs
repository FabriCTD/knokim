//! Copia de lo que Knokim guarda de sí mismo, antes de pasar a otra versión. Los mundos no se copian: la actualización no los toca.
use crate::{Res, rutas::Rutas};
use std::{fs, path::{Path, PathBuf}};

const CUANTOS: usize = 3;

pub fn antes_de(r: &Rutas, version: &str) -> Res<PathBuf> {
    let todos = r.base.join("respaldos");
    let limpia: String = version.chars().filter(|c| c.is_ascii_alphanumeric() || ".-".contains(*c)).collect();
    let destino = todos.join(format!("antes-de-{}", limpia.trim_matches('.')));
    fs::create_dir_all(&destino)?;
    for n in ["config.json", "cuentas.bin"] {
        copiar(&r.base.join(n), &destino.join(n))?;
    }
    for p in fs::read_dir(r.perfiles()).into_iter().flatten().flatten() {
        let ficha = p.path().join("perfil.json");
        if ficha.is_file() {
            let d = destino.join("perfiles").join(p.file_name());
            fs::create_dir_all(&d)?;
            copiar(&ficha, &d.join("perfil.json"))?;
        }
    }
    let mut viejos: Vec<_> = fs::read_dir(&todos)?.flatten().filter(|e| e.path() != destino && e.file_name().to_string_lossy().starts_with("antes-de-")).filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path()))).collect();
    viejos.sort();
    for (_, v) in viejos.iter().rev().skip(CUANTOS - 1) {
        let _ = fs::remove_dir_all(v);
    }
    Ok(destino)
}

fn copiar(de: &Path, a: &Path) -> Res<()> {
    if de.is_file() {
        fs::copy(de, a)?;
    }
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn guarda_lo_propio_y_deja_tres() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let p = r.perfiles().join("uno");
        fs::create_dir_all(p.join("saves/Mundo")).unwrap();
        fs::write(p.join("perfil.json"), "{}").unwrap();
        fs::write(p.join("saves/Mundo/level.dat"), "x").unwrap();
        fs::write(t.path().join("config.json"), "{\"a\":1}").unwrap();
        for v in ["1.0.0", "1.1.0", "1.2.0", "../1.3.0"] {
            antes_de(&r, v).unwrap();
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        let hay: Vec<_> = fs::read_dir(t.path().join("respaldos")).unwrap().flatten().collect();
        assert_eq!(hay.len(), 3);
        let u = t.path().join("respaldos/antes-de-1.3.0");
        assert_eq!(fs::read_to_string(u.join("config.json")).unwrap(), "{\"a\":1}");
        assert!(u.join("perfiles/uno/perfil.json").is_file());
        assert!(!u.join("perfiles/uno/saves").exists());
        assert!(p.join("saves/Mundo/level.dat").is_file());
    }
}
