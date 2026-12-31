//! Puntos de restauración: cómo estaban los mods y la configuración antes de un cambio. Los mundos nunca se tocan.
use crate::{Res, perfiles, rutas::{Rutas, dentro}};
use serde::{Deserialize, Serialize};
use std::path::Path;

const CUANTOS: usize = 10;
const PARTES: [&str; 2] = ["mods", "config"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Punto {
    pub id: String,
    pub motivo: String,
    pub fecha: u64,
    pub mods: usize,
}

fn guardar_parte(de: &Path, a: &Path, enlazar: bool) -> Res<usize> {
    std::fs::create_dir_all(a)?;
    let Ok(l) = std::fs::read_dir(de) else { return Ok(0) };
    let mut n = 0;
    for e in l {
        let e = e?;
        let destino = a.join(e.file_name());
        if e.file_type()?.is_dir() {
            n += guardar_parte(&e.path(), &destino, enlazar)?;
        } else {
            // Los .jar no se editan, se reemplazan: enlazarlos no ocupa lugar. La configuración sí cambia y se copia.
            if !enlazar || std::fs::hard_link(e.path(), &destino).is_err() {
                std::fs::copy(e.path(), &destino)?;
            }
            n += 1;
        }
    }
    Ok(n)
}

pub fn crear(r: &Rutas, perfil: &str, motivo: &str) -> Res<Punto> {
    let base = perfiles::carpeta(r, perfil)?;
    let todos = base.join("puntos");
    let fecha = perfiles::ahora();
    let mut id = fecha.to_string();
    let mut n = 1;
    while todos.join(&id).exists() {
        id = format!("{fecha}-{n}");
        n += 1;
    }
    let c = todos.join(&id);
    let mods = guardar_parte(&base.join("juego/mods"), &c.join("mods"), true)?;
    guardar_parte(&base.join("juego/config"), &c.join("config"), false)?;
    for f in ["mods.json", "juego/options.txt"] {
        let de = base.join(f);
        if de.exists() {
            std::fs::copy(&de, c.join(de.file_name().unwrap_or_default()))?;
        }
    }
    let p = Punto { id, motivo: motivo.into(), fecha, mods };
    crate::rutas::escribir(&c.join("punto.json"), &serde_json::to_vec(&p)?)?;
    for viejo in listar(r, perfil)?.into_iter().skip(CUANTOS) {
        std::fs::remove_dir_all(dentro(&todos, &viejo.id)?)?;
    }
    Ok(p)
}

pub fn listar(r: &Rutas, perfil: &str) -> Res<Vec<Punto>> {
    let Ok(l) = std::fs::read_dir(perfiles::carpeta(r, perfil)?.join("puntos")) else { return Ok(vec![]) };
    let mut v: Vec<Punto> = l.flatten().filter_map(|e| serde_json::from_slice(&std::fs::read(e.path().join("punto.json")).ok()?).ok()).collect();
    v.sort_by(|a, b| b.fecha.cmp(&a.fecha).then_with(|| b.id.cmp(&a.id)));
    Ok(v)
}

/// Lo que había se guarda en otro punto antes de volver: también se puede deshacer.
pub fn volver(r: &Rutas, perfil: &str, id: &str) -> Res<()> {
    let base = perfiles::carpeta(r, perfil)?;
    let c = dentro(&base.join("puntos"), id)?;
    let nuevo = base.join("volviendo");
    if nuevo.exists() {
        std::fs::remove_dir_all(&nuevo)?;
    }
    // Primero se arma aparte: si se corta acá, el perfil sigue entero. Y crear() podría borrar justo este punto por viejo.
    guardar_parte(&c, &nuevo, false)?;
    crear(r, perfil, "antes_de_volver")?;
    for parte in PARTES {
        let actual = base.join("juego").join(parte);
        if actual.exists() {
            std::fs::remove_dir_all(&actual)?;
        }
        std::fs::rename(nuevo.join(parte), actual)?;
    }
    for (de, a) in [("mods.json", "mods.json"), ("options.txt", "juego/options.txt")] {
        if nuevo.join(de).exists() {
            std::fs::rename(nuevo.join(de), base.join(a))?;
        }
    }
    std::fs::remove_dir_all(nuevo)?;
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use crate::loaders::Loader;

    #[test]
    fn vuelve_y_deja_los_mundos() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let p = perfiles::crear(&r, "a", "1.21.1", Loader::Fabric, "").unwrap();
        let j = perfiles::carpeta_juego(&r, &p.id).unwrap();
        std::fs::write(j.join("mods/a.jar"), "a").unwrap();
        let punto = crear(&r, &p.id, "prueba").unwrap();
        std::fs::remove_file(j.join("mods/a.jar")).unwrap();
        std::fs::write(j.join("mods/b.jar"), "b").unwrap();
        std::fs::create_dir_all(j.join("saves/m")).unwrap();
        volver(&r, &p.id, &punto.id).unwrap();
        assert!(j.join("mods/a.jar").exists() && !j.join("mods/b.jar").exists() && j.join("saves/m").exists());
        assert_eq!(listar(&r, &p.id).unwrap().len(), 2);
        for _ in 0..12 {
            crear(&r, &p.id, "x").unwrap();
        }
        assert_eq!(listar(&r, &p.id).unwrap().len(), CUANTOS);
    }
}
