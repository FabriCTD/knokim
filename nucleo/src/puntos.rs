//! Puntos de restauración: cómo estaban los mods y la configuración antes de un cambio. Los mundos nunca se tocan.
use crate::{Res, mods, perfiles, rutas::{Rutas, dentro}};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{collections::BTreeMap, path::Path};

const CUANTOS: usize = 10;
const DIAS: usize = 30;
const DIA: &str = "dia";
const PARTES: [&str; 2] = ["mods", "config"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Punto {
    pub id: String,
    pub motivo: String,
    pub fecha: u64,
    pub mods: usize,
    /// Un punto de antes puede pedir otra versión del loader.
    #[serde(default)]
    pub loader_version: Option<String>,
    /// Día local en que se guardó, solo en los diarios.
    #[serde(default)]
    pub dia: String,
    /// Resumen de lo que había, para no repetir un día igual al anterior.
    #[serde(default)]
    pub huella: String,
}

/// Qué cambiaría al volver a un punto.
#[derive(Debug, Default, Serialize)]
pub struct Cambios {
    pub vuelven: Vec<String>,
    pub se_van: Vec<String>,
    pub config: bool,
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

fn nombres(c: &Path) -> BTreeMap<String, u64> {
    std::fs::read_dir(c).into_iter().flatten().flatten().filter_map(|e| Some((e.file_name().to_string_lossy().into_owned(), e.metadata().ok().filter(|m| m.is_file())?.len()))).collect()
}

/// Minecraft reescribe su configuración en cada arranque aunque no cambie nada: cuenta el contenido y no la fecha.
fn sumar(c: &Path, h: &mut Sha256) {
    let mut v: Vec<_> = std::fs::read_dir(c).into_iter().flatten().flatten().map(|e| e.path()).collect();
    v.sort();
    for p in v {
        h.update(p.file_name().unwrap_or_default().to_string_lossy().as_bytes());
        if p.is_dir() {
            sumar(&p, h);
        } else if let Ok(b) = std::fs::read(&p) {
            h.update((b.len() as u64).to_le_bytes());
            h.update(b);
        }
    }
}

fn huella(c: &Path) -> String {
    let mut h = Sha256::new();
    for (n, t) in nombres(&c.join("mods")) {
        h.update(n.as_bytes());
        h.update(t.to_le_bytes());
    }
    sumar(&c.join("config"), &mut h);
    hex::encode(h.finalize())
}

/// El primero de cada día, antes de jugar: cómo había quedado todo hasta ahí. Un día sin cambios no se repite.
pub fn del_dia(r: &Rutas, perfil: &str, dia: &str) -> Res<()> {
    let (base, antes) = (perfiles::carpeta(r, perfil)?, listar(r, perfil)?);
    if antes.iter().any(|p| p.dia == dia) {
        return Ok(());
    }
    let h = huella(&base.join("juego"));
    if antes.iter().find(|p| p.motivo == DIA).is_some_and(|p| p.huella == h) {
        return Ok(());
    }
    guardar(r, perfil, DIA, dia, h).map(|_| ())
}

pub fn crear(r: &Rutas, perfil: &str, motivo: &str) -> Res<Punto> {
    guardar(r, perfil, motivo, "", String::new())
}

fn guardar(r: &Rutas, perfil: &str, motivo: &str, dia: &str, huella: String) -> Res<Punto> {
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
    let p = Punto { id, motivo: motivo.into(), fecha, mods, loader_version: Some(perfiles::leer(r, perfil)?.loader_version), dia: dia.into(), huella };
    crate::rutas::escribir(&c.join("punto.json"), &serde_json::to_vec(&p)?)?;
    // Muchos cambios en una tarde no se llevan los días anteriores.
    let (dias, cambios): (Vec<_>, Vec<_>) = listar(r, perfil)?.into_iter().partition(|p| p.motivo == DIA);
    for viejo in dias.into_iter().skip(DIAS).chain(cambios.into_iter().skip(CUANTOS)) {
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

pub fn mirar(r: &Rutas, perfil: &str, id: &str) -> Res<Cambios> {
    let base = perfiles::carpeta(r, perfil)?;
    let c = dentro(&base.join("puntos"), id)?;
    let (antes, hoy) = (c.join("mods"), base.join("juego/mods"));
    let (a, b) = (nombres(&antes), nombres(&hoy));
    let faltan = |de: &Path, x: &BTreeMap<String, u64>, y: &BTreeMap<String, u64>| -> Vec<String> {
        // Uno apagado cuenta como que no está.
        let sirve = |n: &String| mods::es_mod(n) && mods::limpio(n) == n;
        let mut v: Vec<_> = x.keys().filter(|n| sirve(n) && !y.contains_key(*n)).map(|n| mods::leer_ficha(&de.join(n)).ok().map(|f| format!("{} {}", f.nombre, f.version).trim().to_owned()).filter(|s| !s.is_empty()).unwrap_or_else(|| n.clone())).collect();
        v.sort_by_key(|n| n.to_lowercase());
        v
    };
    let de_config = |c: &Path| {
        let mut h = Sha256::new();
        sumar(&c.join("config"), &mut h);
        h.finalize()
    };
    Ok(Cambios { vuelven: faltan(&antes, &a, &b), se_van: faltan(&hoy, &b, &a), config: de_config(&c) != de_config(&base.join("juego")) })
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
    let punto: Option<Punto> = std::fs::read(c.join("punto.json")).ok().and_then(|b| serde_json::from_slice(&b).ok());
    crear(r, perfil, "antes_de_volver")?;
    if let Some(v) = punto.and_then(|p| p.loader_version) {
        let mut p = perfiles::leer(r, perfil)?;
        p.loader_version = v;
        perfiles::guardar(r, &p)?;
    }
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

    #[test]
    fn guarda_un_dia_solo_si_cambio() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let mut p = perfiles::crear(&r, "a", "1.21.1", Loader::Fabric, "0.16.0").unwrap();
        let j = perfiles::carpeta_juego(&r, &p.id).unwrap();
        std::fs::write(j.join("mods/a.jar"), "a").unwrap();
        for d in ["2027-01-01", "2027-01-01", "2027-01-02"] {
            del_dia(&r, &p.id, d).unwrap();
        }
        assert_eq!(listar(&r, &p.id).unwrap().len(), 1);
        let primero = listar(&r, &p.id).unwrap().remove(0);
        std::fs::write(j.join("mods/b.jar"), "b").unwrap();
        std::fs::create_dir_all(j.join("config")).unwrap();
        std::fs::write(j.join("config/x.toml"), "1").unwrap();
        p.loader_version = "0.17.0".into();
        perfiles::guardar(&r, &p).unwrap();
        del_dia(&r, &p.id, "2027-01-03").unwrap();
        let c = mirar(&r, &p.id, &primero.id).unwrap();
        assert_eq!((c.vuelven.len(), c.se_van.len(), c.config), (0, 1, true));
        for _ in 0..12 {
            crear(&r, &p.id, "x").unwrap();
        }
        assert_eq!(listar(&r, &p.id).unwrap().iter().filter(|p| p.motivo == DIA).count(), 2);
        volver(&r, &p.id, &primero.id).unwrap();
        assert!(!j.join("mods/b.jar").exists());
        assert_eq!(perfiles::leer(&r, &p.id).unwrap().loader_version, "0.16.0");
    }
}
