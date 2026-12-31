use crate::{Falla, Res};
use fastnbt::Value;
use serde::Serialize;
use std::{collections::HashMap, io::Read, path::Path};

#[derive(Debug, Clone, Serialize)]
pub struct Mundo {
    pub carpeta: String,
    pub nombre: String,
    pub version: String,
    /// 0 supervivencia, 1 creativo, 2 aventura, 3 espectador.
    pub modo: i64,
    pub extremo: bool,
    pub dia: i64,
    /// Segundos desde 1970.
    pub jugado: i64,
    pub con_foto: bool,
    /// Se abrió alguna vez con un loader.
    pub con_mods: bool,
}

type Tabla = HashMap<String, Value>;

pub fn listar(juego: &Path) -> Vec<Mundo> {
    let Ok(l) = std::fs::read_dir(juego.join("saves")) else { return vec![] };
    let mut v: Vec<_> = l.flatten().filter_map(|e| leer(&e.path()).ok()).collect();
    v.sort_by_key(|m| std::cmp::Reverse(m.jugado));
    v
}

fn numero(v: Option<&Value>) -> i64 {
    match v {
        Some(Value::Byte(n)) => (*n).into(),
        Some(Value::Short(n)) => (*n).into(),
        Some(Value::Int(n)) => (*n).into(),
        Some(Value::Long(n)) => *n,
        _ => 0,
    }
}

fn leer(p: &Path) -> Res<Mundo> {
    let carpeta = p.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let mut b = vec![];
    flate2::read::GzDecoder::new(std::fs::File::open(p.join("level.dat"))?).take(64 << 20).read_to_end(&mut b)?;
    let raiz: Tabla = fastnbt::from_bytes(&b).map_err(|e| Falla::nueva("mundo_roto").con("mundo", &carpeta).por(e))?;
    let Some(Value::Compound(d)) = raiz.get("Data") else { return Err(Falla::nueva("mundo_roto").con("mundo", carpeta)) };
    let texto = |v: Option<&Value>| if let Some(Value::String(s)) = v { s.clone() } else { String::new() };
    let nombre = texto(d.get("LevelName"));
    Ok(Mundo {
        nombre: if nombre.is_empty() { carpeta.clone() } else { nombre },
        version: if let Some(Value::Compound(v)) = d.get("Version") { texto(v.get("Name")) } else { String::new() },
        modo: numero(d.get("GameType")),
        extremo: numero(d.get("hardcore")) == 1,
        dia: numero(d.get("Time")) / 24_000 + 1,
        jugado: numero(d.get("LastPlayed")) / 1000,
        con_mods: matches!(d.get("WasModded"), Some(Value::Byte(1))),
        con_foto: p.join("icon.png").exists(),
        carpeta,
    })
}
