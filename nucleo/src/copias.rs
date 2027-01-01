//! Copias de los mundos en otro disco o en la carpeta de una nube. Nunca pisan un mundo: al recuperar una, aparece como otro.
use crate::{Falla, Res, historial::ahora_local, mundos, perfiles, rutas::{Rutas, dentro, escribir}, sistema::{self, Lugar, espacio_libre}};
use serde::{Deserialize, Serialize};
use std::{fs::File, io::{BufReader, BufWriter, Write}, path::{Path, PathBuf}, sync::Mutex, time::UNIX_EPOCH};
use zip::{CompressionMethod, ZipArchive, ZipWriter, write::SimpleFileOptions};

const CARPETA: &str = "Mundos de Knokim";
const FICHA: &str = "copias.json";
const AIRE: u64 = 256 << 20;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Copia {
    pub archivo: String,
    pub fecha: u64,
    pub tam: u64,
    /// Cómo estaba el mundo, para no guardar dos veces lo mismo.
    marca: String,
}

/// Lo que hay guardado de un mundo. Va en un archivo al lado de las copias, así se reconocen desde otra PC.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Guardado {
    pub id: String,
    pub perfil: String,
    pub carpeta: String,
    pub nombre: String,
    pub copias: Vec<Copia>,
}

#[derive(Debug, Default, Serialize)]
pub struct Hecho {
    pub copiados: usize,
    pub iguales: usize,
    pub fallas: Vec<(String, Falla)>,
}

/// Dos copias a la vez se pisarían la ficha.
static TURNO: Mutex<()> = Mutex::new(());

pub fn raiz(destino: &Path) -> PathBuf {
    destino.join(CARPETA)
}

fn leer_ficha(c: &Path) -> Option<Guardado> {
    let mut g: Guardado = serde_json::from_slice(&std::fs::read(c.join(FICHA)).ok()?).ok()?;
    g.copias.retain(|x| dentro(c, &x.archivo).is_ok_and(|p| p.is_file()));
    Some(g)
}

pub fn listar(destino: &Path) -> Vec<Guardado> {
    let hijos = |c: &Path| std::fs::read_dir(c).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect::<Vec<_>>();
    let mut v: Vec<_> = hijos(&raiz(destino)).iter().flat_map(|p| hijos(p)).filter_map(|c| leer_ficha(&c)).filter(|g| !g.copias.is_empty()).collect();
    v.sort_by_key(|g| std::cmp::Reverse(g.copias.iter().map(|c| c.fecha).max()));
    v
}

fn archivos(base: &Path, c: &Path, v: &mut Vec<(String, PathBuf, u64, u64)>) -> Res<()> {
    for e in std::fs::read_dir(c)? {
        let e = e?;
        let (t, p) = (e.file_type()?, e.path());
        if t.is_dir() {
            archivos(base, &p, v)?;
        } else if t.is_file() && e.file_name() != "session.lock" {
            let m = e.metadata()?;
            let cuando = m.modified()?.duration_since(UNIX_EPOCH).map_or(0, |d| d.as_millis() as u64);
            v.push((p.strip_prefix(base).unwrap_or(&p).to_string_lossy().replace('\\', "/"), p, m.len(), cuando));
        }
    }
    Ok(())
}

fn mirar(mundo: &Path) -> Res<(Vec<(String, PathBuf, u64, u64)>, String)> {
    use sha2::{Digest, Sha256};
    let mut v = vec![];
    archivos(mundo, mundo, &mut v)?;
    v.sort();
    let mut h = Sha256::new();
    for (n, _, tam, cuando) in &v {
        h.update(format!("{n}\0{tam}\0{cuando}\n"));
    }
    Ok((v, hex::encode(h.finalize())))
}

fn comprimir(lista: &[(String, PathBuf, u64, u64)], a: &Path) -> Res<()> {
    let mut z = ZipWriter::new(BufWriter::new(File::create(a)?));
    for (nombre, p, tam, _) in lista {
        // El terreno ya viene comprimido: apretarlo otra vez solo tarda.
        let modo = if nombre.ends_with(".mca") { CompressionMethod::Stored } else { CompressionMethod::Deflated };
        z.start_file(nombre.as_str(), SimpleFileOptions::default().compression_method(modo).large_file(*tam > 3 << 30))?;
        std::io::copy(&mut File::open(p)?, &mut z)?;
    }
    let mut f = z.finish()?;
    f.flush()?;
    f.get_ref().sync_all()?;
    Ok(())
}

fn nombre_libre(c: &Path) -> String {
    let (dia, s) = ahora_local();
    let base = format!("{dia} {:02}.{:02}.{:02}", s / 3600, s / 60 % 60, s % 60);
    (1..).map(|n| if n == 1 { format!("{base}.zip") } else { format!("{base} ({n}).zip") }).find(|n| !c.join(n).exists()).unwrap_or_default()
}

/// `true` si guardó una nueva; `false` si el mundo sigue como en la última.
fn copiar_uno(destino: &Path, p: &perfiles::Perfil, mundo: &Path, nombre: &str, cuantas: usize) -> Res<bool> {
    let carpeta = mundo.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let c = dentro(&dentro(&raiz(destino), &p.id)?, &carpeta)?;
    let (lista, marca) = mirar(mundo)?;
    let mut g = leer_ficha(&c).unwrap_or(Guardado { id: p.id.clone(), perfil: String::new(), carpeta, nombre: String::new(), copias: vec![] });
    if g.copias.first().is_some_and(|x| x.marca == marca) {
        return Ok(false);
    }
    std::fs::create_dir_all(&c)?;
    if espacio_libre(&c).is_some_and(|l| l < lista.iter().map(|x| x.2).sum::<u64>() + AIRE) {
        return Err(Falla::nueva("disco_lleno"));
    }
    let parcial = c.join("copiando.parcial");
    // Si se abrió el juego en el medio, quedaría mezclado: se tira y se avisa.
    let r = comprimir(&lista, &parcial).and_then(|()| if mirar(mundo)?.1 == marca { Ok(()) } else { Err(Falla::nueva("mundo_en_uso")) });
    if let Err(e) = r {
        let _ = std::fs::remove_file(&parcial);
        return Err(e);
    }
    let archivo = nombre_libre(&c);
    std::fs::rename(&parcial, c.join(&archivo))?;
    // La más nueva va primero aunque dos caigan en el mismo segundo.
    g.copias.insert(0, Copia { tam: c.join(&archivo).metadata()?.len(), archivo, fecha: perfiles::ahora(), marca });
    (g.perfil, g.nombre) = (p.nombre.clone(), nombre.into());
    let viejas = g.copias.split_off(cuantas.max(1).min(g.copias.len()));
    escribir(&c.join(FICHA), &serde_json::to_vec_pretty(&g)?)?;
    // Recién con la nueva anotada se van las de más, y solo las que hizo Knokim.
    for v in viejas {
        let _ = std::fs::remove_file(dentro(&c, &v.archivo)?);
    }
    Ok(true)
}

/// Un mundo que falla no corta a los demás. `avance` recibe cuántos van, cuántos son y el que sigue.
pub fn copiar(r: &Rutas, destino: &Path, perfil: Option<&str>, cuantas: usize, avance: impl Fn(usize, usize, &str)) -> Res<Hecho> {
    let _turno = TURNO.try_lock().map_err(|_| Falla::nueva("copiando"))?;
    sirve(r, destino)?;
    let perfiles = match perfil {
        Some(id) => vec![perfiles::leer(r, id)?],
        None => perfiles::todos(r)?,
    };
    let mut v = vec![];
    for p in &perfiles {
        let juego = perfiles::carpeta_juego(r, &p.id)?;
        v.extend(mundos::listar(&juego).into_iter().map(|m| (p, juego.join("saves").join(&m.carpeta), m.nombre)));
    }
    let mut h = Hecho::default();
    for (i, (p, c, nombre)) in v.iter().enumerate() {
        avance(i, v.len(), nombre);
        match copiar_uno(destino, p, c, nombre, cuantas) {
            Ok(true) => h.copiados += 1,
            Ok(false) => h.iguales += 1,
            Err(e) => h.fallas.push((nombre.clone(), e)),
        }
    }
    Ok(h)
}

/// Una copia adentro de los datos de Knokim se perdería junto con ellos.
pub fn sirve(r: &Rutas, destino: &Path) -> Res<()> {
    if !destino.is_absolute() || !destino.is_dir() {
        return Err(Falla::nueva("sin_destino"));
    }
    let real = |p: &Path| std::fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
    if real(destino).starts_with(real(&r.base)) { Err(Falla::nueva("copia_adentro")) } else { Ok(()) }
}

/// Devuelve la carpeta con la que quedó.
pub fn traer(r: &Rutas, destino: &Path, id: &str, mundo: &str, archivo: &str, a: &str) -> Res<String> {
    let c = dentro(&dentro(&raiz(destino), id)?, mundo)?;
    let mut z = ZipArchive::new(BufReader::new(File::open(dentro(&c, archivo)?)?))?;
    let saves = perfiles::carpeta_juego(r, a)?.join("saves");
    let tam: u64 = (0..z.len()).map(|i| z.by_index_raw(i).map_or(0, |f| f.size())).sum();
    std::fs::create_dir_all(&saves)?;
    if espacio_libre(&saves).is_some_and(|l| l < tam + AIRE) {
        return Err(Falla::nueva("disco_lleno"));
    }
    let aparte = vacia_en(&perfiles::carpeta(r, a)?)?;
    let mut armar = || -> Res<()> {
        for i in 0..z.len() {
            let mut f = z.by_index(i)?;
            if f.is_dir() {
                continue;
            }
            let p = dentro(&aparte, &f.name()?)?;
            std::fs::create_dir_all(p.parent().unwrap_or(&aparte))?;
            std::io::copy(&mut f, &mut File::create(p)?)?;
        }
        if aparte.join("level.dat").is_file() { Ok(()) } else { Err(Falla::nueva("comprimido_roto")) }
    };
    let lugar = (1..).map(|n| if n == 1 { mundo.to_owned() } else { format!("{mundo} ({n})") }).find(|n| !saves.join(n).exists()).unwrap_or_default();
    if let Err(e) = armar().and_then(|()| Ok(std::fs::rename(&aparte, dentro(&saves, &lugar)?)?)) {
        let _ = std::fs::remove_dir_all(&aparte);
        return Err(e);
    }
    Ok(lugar)
}

fn vacia_en(c: &Path) -> Res<PathBuf> {
    let p = c.join("trayendo-copia");
    if p.exists() {
        std::fs::remove_dir_all(&p)?;
    }
    std::fs::create_dir_all(&p)?;
    Ok(p)
}

pub fn a_la_papelera(p: &Path) -> Res<()> {
    trash::delete(p).map_err(|e| Falla::nueva("no_se_borro").por(e))
}

/// Carpetas que ya se suben solas a una nube y los otros discos de la PC.
pub fn lugares(r: &Rutas) -> Vec<Lugar> {
    sistema::lugares(&r.base, AIRE)
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use crate::loaders::Loader;

    fn mundo(c: &Path, nombre: &str) {
        use std::collections::HashMap;
        use fastnbt::Value;
        std::fs::create_dir_all(c.join("region")).unwrap();
        let d = Value::Compound(HashMap::from([("Data".to_owned(), Value::Compound(HashMap::from([("LevelName".to_owned(), Value::String(nombre.into()))])))]));
        let mut z = flate2::write::GzEncoder::new(vec![], flate2::Compression::fast());
        z.write_all(&fastnbt::to_bytes(&d).unwrap()).unwrap();
        std::fs::write(c.join("level.dat"), z.finish().unwrap()).unwrap();
        std::fs::write(c.join("session.lock"), "x").unwrap();
        std::fs::write(c.join("region/r.0.0.mca"), [7; 5000]).unwrap();
    }

    #[test]
    fn copia_no_repite_y_trae_al_lado() {
        let (t, d) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let r = Rutas::nuevas(t.path());
        let p = perfiles::crear(&r, "a", "1.21.1", Loader::Vanilla, "").unwrap();
        let saves = perfiles::carpeta_juego(&r, &p.id).unwrap().join("saves");
        mundo(&saves.join("Casa"), "La casa");
        let nada = |_: usize, _: usize, _: &str| {};
        let h = copiar(&r, d.path(), None, 2, nada).unwrap();
        assert_eq!((h.copiados, h.iguales, h.fallas.len()), (1, 0, 0));
        assert_eq!(copiar(&r, d.path(), Some(&p.id), 2, nada).unwrap().iguales, 1);
        for n in 1..4 {
            std::fs::write(saves.join("Casa/region/r.0.0.mca"), vec![n; 5000 + n as usize]).unwrap();
            assert_eq!(copiar(&r, d.path(), None, 2, nada).unwrap().copiados, 1);
        }
        let g = listar(d.path()).remove(0);
        assert_eq!((g.nombre.as_str(), g.perfil.as_str(), g.copias.len()), ("La casa", "a", 2));
        let c = raiz(d.path()).join(&p.id).join("Casa");
        assert_eq!(std::fs::read_dir(&c).unwrap().count(), 3);
        std::fs::write(saves.join("Casa/region/r.0.0.mca"), "hoy").unwrap();
        assert_eq!(traer(&r, d.path(), &p.id, "Casa", &g.copias[0].archivo, &p.id).unwrap(), "Casa (2)");
        assert_eq!(std::fs::read(saves.join("Casa/region/r.0.0.mca")).unwrap(), b"hoy");
        assert!(saves.join("Casa (2)/region/r.0.0.mca").metadata().unwrap().len() > 5000);
        assert!(!saves.join("Casa (2)/session.lock").exists());
        assert!(traer(&r, d.path(), &p.id, "../x", "y.zip", &p.id).is_err());
    }

    #[test]
    fn no_guarda_adentro_de_knokim() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        std::fs::create_dir_all(t.path().join("x")).unwrap();
        assert_eq!(sirve(&r, &t.path().join("x")).unwrap_err().codigo, "copia_adentro");
        assert_eq!(sirve(&r, &t.path().join("no")).unwrap_err().codigo, "sin_destino");
    }

    #[test]
    fn un_zip_ajeno_no_sale_de_la_carpeta() {
        let (t, d) = (tempfile::tempdir().unwrap(), tempfile::tempdir().unwrap());
        let r = Rutas::nuevas(t.path());
        let p = perfiles::crear(&r, "a", "1.21.1", Loader::Vanilla, "").unwrap();
        let c = raiz(d.path()).join("x/Casa");
        std::fs::create_dir_all(&c).unwrap();
        let mut z = ZipWriter::new(File::create(c.join("m.zip")).unwrap());
        z.start_file("../../../malo.txt", SimpleFileOptions::default()).unwrap();
        z.finish().unwrap();
        assert!(traer(&r, d.path(), "x", "Casa", "m.zip", &p.id).is_err());
        assert!(!t.path().join("malo.txt").exists());
        assert!(!perfiles::carpeta(&r, &p.id).unwrap().join("trayendo-copia").exists());
    }
}
