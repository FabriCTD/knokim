//! Cuánto y dónde se jugó, para el resumen del año. Sale de los registros que deja Minecraft y no se manda a ningún lado.
use crate::{Res, perfiles, rutas::{Rutas, escribir}, sistema};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::{BTreeMap, HashSet},
    io::{BufRead, BufReader, Read},
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

const DIA: u32 = 86_400;
/// Abrir y cerrar no es jugar.
const MINIMO: u32 = 60;
const TOPE: u64 = 400 << 20;

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Tramo {
    /// "mundo" o "servidor".
    pub tipo: String,
    pub nombre: String,
    pub segundos: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Partida {
    pub perfil: String,
    pub mc: String,
    pub loader: String,
    /// Día local, `2027-01-31`.
    pub dia: String,
    /// Segundos desde la medianoche.
    pub hora: u32,
    pub segundos: u32,
    pub tramos: Vec<Tramo>,
    /// Lo que sumaron las estadísticas de los mundos: muertes, distancia, bloques.
    #[serde(default)]
    pub hazanas: BTreeMap<String, u64>,
    pub carpeta: String,
}

#[derive(Default, Serialize, Deserialize)]
struct Guardado {
    partidas: Vec<Partida>,
    /// Registros que ya se leyeron, con su fecha.
    leidos: BTreeMap<String, u64>,
}

fn archivo(r: &Rutas) -> PathBuf {
    r.base.join("historial.json")
}

fn leer_guardado(r: &Rutas) -> Guardado {
    std::fs::read(archivo(r)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

/// Hora local de ahora, como día y segundos.
pub fn ahora_local() -> (String, u32) {
    local(SystemTime::now()).unwrap_or_default()
}

fn local(t: SystemTime) -> Option<(String, u32)> {
    let [a, m, d, h, min, s] = sistema::hora_local(t.duration_since(UNIX_EPOCH).ok()?.as_secs())?;
    Some((format!("{a:04}-{m:02}-{d:02}"), h * 3600 + min * 60 + s))
}

fn dia_anterior(dia: &str) -> String {
    let n: Vec<i64> = dia.split('-').filter_map(|x| x.parse().ok()).collect();
    let [a, m, d] = n[..] else { return dia.into() };
    let (a, m, d) = match (m, d) {
        (1, 1) => (a - 1, 12, 31),
        (_, 1) => {
            let bisiesto = a % 4 == 0 && (a % 100 != 0 || a % 400 == 0);
            (a, m - 1, match m - 1 { 2 => if bisiesto { 29 } else { 28 }, 4 | 6 | 9 | 11 => 30, _ => 31 })
        }
        _ => (a, m, d - 1),
    };
    format!("{a:04}-{m:02}-{d:02}")
}

/// `[17:47:20]` en Fabric y vanilla, `[14nov2026 21:11:09.506]` en Forge y NeoForge.
fn hora_de(l: &str) -> Option<u32> {
    let dentro = l.strip_prefix('[')?.split_once(']')?.0;
    let h = dentro.rsplit(' ').next()?.split('.').next()?;
    let mut n = h.split(':').map(|x| x.parse::<u32>().ok());
    let (h, m, s) = (n.next()??, n.next()??, n.next()??);
    (n.next().is_none() && h < 24 && m < 60 && s < 61).then_some(h * 3600 + m * 60 + s)
}

fn entre<'a>(l: &'a str, a: &str, b: &str) -> Option<&'a str> {
    let r = &l[l.find(a)? + a.len()..];
    Some(&r[..r.find(b)?])
}

/// La dirección a la que entró el juego. Otros mods también escriben "Connecting to": solo vale la de Minecraft.
pub(crate) fn conexion(l: &str) -> Option<String> {
    let (host, puerto) = l.split_once("]: Connecting to ")?.1.rsplit_once(", ")?;
    let puerto: u16 = puerto.trim().parse().ok()?;
    let host = host.trim_end_matches('.');
    (!host.is_empty() && !host.contains([' ', '[', '/'])).then(|| if puerto == 25565 { host.to_owned() } else { format!("{host}:{puerto}") })
}

/// Lee una partida de su registro. `dia` es el día en que empezó.
pub fn leer_registro(f: impl Read, dia: &str) -> Option<Partida> {
    let mut p = Partida { dia: dia.into(), ..Default::default() };
    let mut f = BufReader::new(f.take(TOPE));
    let (mut b, mut primera, mut hoy, mut vueltas) = (vec![], None, 0, 0);
    let mut abierto: Option<(Tramo, u32)> = None;
    let cerrar = |a: &mut Option<(Tramo, u32)>, hasta: u32, p: &mut Partida| {
        if let Some((mut t, desde)) = a.take() {
            t.segundos = hasta.saturating_sub(desde);
            if t.segundos > 0 && !t.nombre.is_empty() {
                p.tramos.push(t);
            }
        }
    };
    loop {
        b.clear();
        // Un .gz cortado igual sirve hasta donde llega.
        if f.read_until(b'\n', &mut b).unwrap_or(0) == 0 {
            break;
        }
        let l = String::from_utf8_lossy(&b);
        if let Some(h) = hora_de(&l) {
            if primera.is_some() && h + DIA / 2 < hoy {
                vueltas += 1;
            }
            hoy = h;
            primera.get_or_insert(h);
        }
        let va = hoy + vueltas * DIA;
        if let Some(v) = entre(&l, "Starting integrated minecraft server version ", "\n").or_else(|| entre(&l, "Starting integrated minecraft server version ", "\r")) {
            p.mc = v.trim().into();
            cerrar(&mut abierto, va, &mut p);
            abierto = Some((Tramo { tipo: "mundo".into(), ..Default::default() }, va));
        } else if let Some(n) = entre(&l, "Saving chunks for level 'ServerLevel[", "]'") {
            if let Some((t, _)) = abierto.as_mut().filter(|(t, _)| t.tipo == "mundo") {
                t.nombre = n.into();
            }
        } else if let Some(d) = conexion(&l) {
            cerrar(&mut abierto, va, &mut p);
            abierto = Some((Tramo { tipo: "servidor".into(), nombre: d, segundos: 0 }, va));
        } else if l.contains("]: Stopping singleplayer server") || l.contains("]: Client disconnected with reason") {
            // Al salir se guarda todo una vez más y recién ahí puede aparecer el nombre: se cierra con lo que venga después.
            if abierto.as_ref().is_some_and(|(t, _)| !t.nombre.is_empty()) {
                cerrar(&mut abierto, va, &mut p);
            }
        } else if p.loader.is_empty() {
            if let Some((mc, resto)) = l.split_once("]: Loading Minecraft ").and_then(|x| x.1.split_once(" with ")) {
                p.mc = mc.into();
                p.loader = if resto.starts_with("Quilt") { "quilt" } else { "fabric" }.into();
            } else if l.contains("ModLauncher running: args") || l.contains("FancyModLoader") {
                p.loader = if l.to_lowercase().contains("neoforge") { "neoforge" } else { "forge" }.into();
                if let Some(mc) = entre(&l, "--fml.mcVersion, ", ",").or_else(|| entre(&l, "--fml.mcVersion, ", "]")) {
                    p.mc = mc.into();
                }
            }
        }
    }
    let hasta = hoy + vueltas * DIA;
    cerrar(&mut abierto, hasta, &mut p);
    p.hora = primera?;
    p.segundos = hasta.saturating_sub(p.hora);
    (p.segundos >= MINIMO).then_some(p)
}

/// El registro de la última partida, que Minecraft todavía no comprimió.
fn ultimo(juego: &Path) -> Option<Partida> {
    let a = juego.join("logs/latest.log");
    let fin = local(a.metadata().ok()?.modified().ok()?)?.0;
    let p = leer_registro(std::fs::File::open(&a).ok()?, &fin)?;
    // La fecha del archivo es la del final.
    let dias = (p.hora + p.segundos) / DIA;
    Some(Partida { dia: (0..dias).fold(fin, |d, _| dia_anterior(&d)), ..p })
}

/// Las estadísticas de todos los mundos del perfil, sumadas.
pub fn hazanas(juego: &Path) -> BTreeMap<String, u64> {
    let mut s = BTreeMap::new();
    for m in std::fs::read_dir(juego.join("saves")).into_iter().flatten().flatten() {
        for c in ["stats", "players/stats"] {
            for f in std::fs::read_dir(m.path().join(c)).into_iter().flatten().flatten() {
                let Some(v) = std::fs::read(f.path()).ok().and_then(|b| serde_json::from_slice::<Value>(&b).ok()) else { continue };
                let mut sumar = |k: &str, n: u64| *s.entry(k.to_owned()).or_default() += n;
                for (k, n) in v["stats"]["minecraft:custom"].as_object().into_iter().flatten() {
                    let n = n.as_u64().unwrap_or(0);
                    match k.trim_start_matches("minecraft:") {
                        "deaths" => sumar("muertes", n),
                        "mob_kills" => sumar("bichos", n),
                        "jump" => sumar("saltos", n),
                        k if k.ends_with("_one_cm") => sumar("distancia", n),
                        _ => {}
                    }
                }
                sumar("bloques", v["stats"]["minecraft:mined"].as_object().into_iter().flatten().filter_map(|(_, n)| n.as_u64()).sum());
            }
        }
    }
    s
}

fn misma(a: &Partida, b: &Partida) -> bool {
    a.carpeta == b.carpeta && a.dia == b.dia && a.hora.abs_diff(b.hora) <= 120
}

fn sumar(g: &mut Guardado, p: Partida) {
    match g.partidas.iter_mut().find(|x| misma(x, &p)) {
        // La que se anotó al jugar sabe más que su registro.
        Some(x) if x.hazanas.is_empty() && p.segundos > x.segundos => *x = p,
        Some(_) => {}
        None => g.partidas.push(p),
    }
}

/// Leer, sumar y guardar va de a uno: la portada puede pedir el resumen justo cuando se cierra el juego.
static TURNO: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Se llama al cerrar el juego. Devuelve cuánto duró, para quien tuvo Knokim cerrado mientras tanto.
pub fn anotar(r: &Rutas, perfil: &str, antes: &BTreeMap<String, u64>, desde: SystemTime) -> Res<u64> {
    let p = perfiles::leer(r, perfil)?;
    let juego = perfiles::carpeta_juego(r, perfil)?;
    let es_de_ahora = juego.join("logs/latest.log").metadata().and_then(|m| m.modified()).is_ok_and(|m| m >= desde);
    let Some(x) = es_de_ahora.then(|| ultimo(&juego)).flatten() else { return Ok(0) };
    let hazanas = hazanas(&juego).into_iter().filter_map(|(k, n)| Some((k.clone(), n.saturating_sub(*antes.get(&k).unwrap_or(&0)))).filter(|x| x.1 > 0)).collect();
    let segundos = x.segundos.into();
    let _turno = TURNO.lock().unwrap_or_else(|e| e.into_inner());
    let mut g = leer_guardado(r);
    sumar(&mut g, Partida { perfil: p.nombre, mc: p.mc, loader: serde_json::to_value(p.loader)?.as_str().unwrap_or_default().into(), hazanas, carpeta: juego.to_string_lossy().into_owned(), ..x });
    escribir(&archivo(r), &serde_json::to_vec(&g)?)?;
    Ok(segundos)
}

fn fecha_de(p: &Path) -> Option<u64> {
    Some(p.metadata().ok()?.modified().ok()?.duration_since(UNIX_EPOCH).ok()?.as_secs())
}

/// Todo lo jugado. Lee los registros nuevos de Knokim y de `otras`, las carpetas de otros launchers, que solo se leen.
pub fn todo(r: &Rutas, otras: &[PathBuf]) -> Res<Vec<Partida>> {
    let _turno = TURNO.lock().unwrap_or_else(|e| e.into_inner());
    let mut g = leer_guardado(r);
    let propias: Vec<(PathBuf, String)> = perfiles::todos(r)?.into_iter().filter_map(|p| Some((perfiles::carpeta_juego(r, &p.id).ok()?, p.nombre))).collect();
    let mut pendientes = vec![];
    let mut ya = HashSet::new();
    for (c, nombre) in propias.into_iter().chain(otras.iter().map(|c| (c.clone(), String::new()))) {
        if !ya.insert(c.clone()) {
            continue;
        }
        for e in std::fs::read_dir(c.join("logs")).into_iter().flatten().flatten() {
            let n = e.file_name().to_string_lossy().into_owned();
            let b = n.as_bytes();
            let es_dia = n.ends_with(".log.gz") && b.len() > 11 && b[4] == b'-' && b[7] == b'-' && b[10] == b'-' && b[..4].iter().all(u8::is_ascii_digit);
            if !es_dia && n != "latest.log" {
                continue;
            }
            let (ruta, Some(fecha)) = (e.path(), fecha_de(&e.path())) else { continue };
            if g.leidos.get(ruta.to_string_lossy().as_ref()) != Some(&fecha) {
                pendientes.push((c.clone(), nombre.clone(), ruta, fecha, es_dia.then(|| n[..10].to_owned())));
            }
        }
    }
    if pendientes.is_empty() {
        return Ok(g.partidas);
    }
    let hilos = std::thread::available_parallelism().map_or(4, |n| n.get()).min(6);
    let nuevas: Vec<Option<Partida>> = std::thread::scope(|s| {
        let partes: Vec<_> = pendientes
            .chunks(pendientes.len().div_ceil(hilos))
            .map(|t| {
                s.spawn(move || {
                    t.iter()
                        .map(|(c, nombre, ruta, _, dia)| {
                            let p = match dia {
                                Some(d) => leer_registro(flate2::read::MultiGzDecoder::new(std::fs::File::open(ruta).ok()?), d),
                                None => ultimo(c),
                            }?;
                            Some(Partida { perfil: nombre.clone(), carpeta: c.to_string_lossy().into_owned(), ..p })
                        })
                        .collect::<Vec<_>>()
                })
            })
            .collect();
        partes.into_iter().flat_map(|h| h.join().unwrap_or_default()).collect()
    });
    for p in nuevas.into_iter().flatten() {
        sumar(&mut g, p);
    }
    for (_, _, ruta, fecha, _) in pendientes {
        g.leidos.insert(ruta.to_string_lossy().into_owned(), fecha);
    }
    escribir(&archivo(r), &serde_json::to_vec(&g)?)?;
    Ok(g.partidas)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    const FABRIC: &str = "[23:50:00] [main/INFO]: Loading Minecraft 1.20.1 with Fabric Loader 0.19.3\n\
        [23:51:00] [Render thread/INFO]: [voicechat] Connecting to 1.2.3.4, 24454\n\
        [23:52:00] [Server Connector #1/INFO]: Connecting to mc.uno.com., 25565\n\
        [00:12:00] [Server thread/INFO]: Starting integrated minecraft server version 1.20.1\n\
        [00:20:00] [Server thread/INFO]: Stopping singleplayer server as player logged out\n\
        [00:20:01] [Server thread/INFO]: Saving chunks for level 'ServerLevel[Mi mundo]'/minecraft:overworld\n\
        [00:22:00] [Render thread/INFO]: Stopping!\n";

    #[test]
    fn lee_una_partida_que_cruza_la_medianoche() {
        let p = leer_registro(FABRIC.as_bytes(), "2026-12-31").unwrap();
        assert_eq!((p.mc.as_str(), p.loader.as_str(), p.segundos), ("1.20.1", "fabric", 32 * 60));
        let t: Vec<_> = p.tramos.iter().map(|t| (t.tipo.as_str(), t.nombre.as_str(), t.segundos)).collect();
        assert_eq!(t, [("servidor", "mc.uno.com", 1200), ("mundo", "Mi mundo", 600)]);
    }

    #[test]
    fn entiende_neoforge_y_los_dias() {
        let t = "[14nov2026 21:08:57.100] [main/INFO] [x/]: ModLauncher running: args [--version, neoforge-21.1.1, --fml.mcVersion, 1.21.1, --fml.x, 1]\n[14nov2026 21:30:57.100] [main/INFO] [x/]: Stopping!\n";
        let p = leer_registro(t.as_bytes(), "2026-11-14").unwrap();
        assert_eq!((p.mc.as_str(), p.loader.as_str(), p.segundos), ("1.21.1", "neoforge", 1320));
        assert_eq!(dia_anterior("2027-01-01"), "2026-12-31");
        assert_eq!(dia_anterior("2028-03-01"), "2028-02-29");
        assert!(leer_registro("nada".as_bytes(), "2026-11-14").is_none());
    }

    #[test]
    fn no_cuenta_dos_veces() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path().join("k"));
        let otra = t.path().join("otro");
        std::fs::create_dir_all(otra.join("logs")).unwrap();
        let gz = |n: &str| {
            use std::io::Write;
            let mut g = flate2::write::GzEncoder::new(std::fs::File::create(otra.join("logs").join(n)).unwrap(), flate2::Compression::fast());
            g.write_all(FABRIC.as_bytes()).unwrap();
            g.finish().unwrap();
        };
        gz("2026-12-30-1.log.gz");
        gz("debug-1.log.gz");
        assert_eq!(todo(&r, &[otra.clone()]).unwrap().len(), 1);
        gz("2026-12-30-2.log.gz");
        gz("2026-12-31-1.log.gz");
        assert_eq!(todo(&r, &[otra.clone(), otra.clone()]).unwrap().len(), 2);
    }
}
