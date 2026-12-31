//! Trae lo que ya hay en el launcher oficial y en Prism. Solo lee los originales y copia de verdad, sin enlaces.
use crate::{
    Falla, Res,
    descargas::Avance,
    loaders::Loader,
    mods, mundos,
    perfiles::{self, Perfil},
    rangos,
    rutas::Rutas,
    servidores,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    collections::HashSet,
    path::{Path, PathBuf},
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Tipo {
    Mundo,
    Mod,
    Servidor,
    Recurso,
    Shader,
    Capturas,
    Ajustes,
    Config,
}

/// Una sola cosa para traer o dejar. `ruta` es su lugar adentro de la carpeta del juego, o la dirección si es un servidor.
#[derive(Debug, Clone, Serialize)]
pub struct Pieza {
    pub tipo: Tipo,
    pub ruta: String,
    pub nombre: String,
    pub detalle: String,
    pub tam: u64,
    pub jugado: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Propuesta {
    pub nombre: String,
    pub mc: String,
    pub loader: Loader,
    pub loader_version: String,
    pub origen: PathBuf,
    pub de: &'static str,
    pub piezas: Vec<Pieza>,
}

/// Lo que se eligió de una propuesta: las posiciones de sus piezas.
#[derive(Debug, Clone, Deserialize)]
pub struct Eleccion {
    pub propuesta: usize,
    pub nombre: String,
    pub piezas: Vec<usize>,
}

pub fn buscar(ultima: &str) -> Vec<Propuesta> {
    let Some(datos) = std::env::var_os("APPDATA").map(PathBuf::from) else { return vec![] };
    let mut v = oficial(&datos.join(".minecraft"), ultima);
    v.extend(prism(&datos.join("PrismLauncher").join("instances")));
    completar(&mut v);
    v
}

fn pieza(tipo: Tipo, ruta: String, nombre: String) -> Pieza {
    Pieza { tipo, ruta, nombre, detalle: String::new(), tam: 0, jugado: 0 }
}

/// Suma lo que no depende de la versión, saca lo repetido y pesa cada cosa.
fn completar(v: &mut Vec<Propuesta>) {
    // Primero se van los vacíos: si no, se quedarían con las texturas y capturas de los demás.
    let tiene_algo = |p: &Propuesta| p.piezas.iter().any(|x| matches!(x.tipo, Tipo::Mundo | Tipo::Mod));
    v.retain(tiene_algo);
    let mut vistos: HashSet<PathBuf> = HashSet::new();
    for p in v.iter_mut() {
        if p.piezas.iter().any(|x| x.tipo == Tipo::Mod) && p.origen.join("config").is_dir() {
            p.piezas.push(pieza(Tipo::Config, "config".into(), "config".into()));
        }
        for (tipo, carpeta) in [(Tipo::Recurso, "resourcepacks"), (Tipo::Shader, "shaderpacks")] {
            for e in std::fs::read_dir(p.origen.join(carpeta)).into_iter().flatten().flatten() {
                let n = e.file_name().to_string_lossy().into_owned();
                if e.path().is_dir() || n.to_lowercase().ends_with(".zip") {
                    p.piezas.push(pieza(tipo, format!("{carpeta}/{n}"), n.trim_end_matches(".zip").to_owned()));
                }
            }
        }
        let fotos = std::fs::read_dir(p.origen.join("screenshots")).map_or(0, |l| l.count());
        if fotos > 0 {
            p.piezas.push(Pieza { detalle: fotos.to_string(), ..pieza(Tipo::Capturas, "screenshots".into(), "screenshots".into()) });
        }
        if p.origen.join("options.txt").exists() {
            p.piezas.push(pieza(Tipo::Ajustes, "options.txt".into(), "options.txt".into()));
        }
        for s in servidores::listar(&p.origen).unwrap_or_default() {
            p.piezas.push(Pieza { detalle: s.direccion.clone(), ..pieza(Tipo::Servidor, s.direccion, s.nombre) });
        }
        // Dos perfiles pueden apuntar a la misma carpeta con un acceso directo: cada mundo se ofrece una vez, en el más usado.
        // Los mods y los ajustes sí van en cada uno, porque sin ellos el perfil no es el mismo.
        p.piezas.retain(|x| match x.tipo {
            Tipo::Mundo | Tipo::Recurso | Tipo::Shader | Tipo::Capturas => std::fs::canonicalize(p.origen.join(&x.ruta)).is_ok_and(|c| vistos.insert(c)),
            _ => true,
        });
    }
    v.retain(tiene_algo);
    let mut todas: Vec<(PathBuf, &mut Pieza)> = v.iter_mut().flat_map(|p| {
        let origen = p.origen.clone();
        p.piezas.iter_mut().filter(|x| x.tipo != Tipo::Servidor).map(move |x| (origen.join(&x.ruta), x))
    }).collect();
    let siguiente = std::sync::Mutex::new(todas.iter_mut());
    std::thread::scope(|s| {
        for _ in 0..8 {
            s.spawn(|| {
                loop {
                    let Some((ruta, x)) = siguiente.lock().ok().and_then(|mut i| i.next()) else { break };
                    x.tam = peso(ruta);
                }
            });
        }
    });
}

fn json(p: &Path) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(p).ok()?).ok()
}

/// `neoforge-21.1.266`, `fabric-loader-0.19.3-26.2`, `1.20.1-forge-47.4.0` o una versión pelada.
fn entender(id: &str, ultima: &str) -> Option<(String, Loader, String)> {
    let numero = |s: &str| s.split('-').next().unwrap_or(s).to_owned();
    if id == "latest-release" {
        return (!ultima.is_empty()).then(|| (ultima.into(), Loader::Vanilla, String::new()));
    }
    if id == "latest-snapshot" {
        return None;
    }
    if let Some(v) = id.strip_prefix("neoforge-") {
        let v = numero(v);
        let p: Vec<u32> = v.split('.').filter_map(|x| x.parse().ok()).collect();
        let mc = match p[..] {
            [a, b, c, _] if a >= 26 => if c == 0 { format!("{a}.{b}") } else { format!("{a}.{b}.{c}") },
            [a, 0, ..] => format!("1.{a}"),
            [a, b, ..] => format!("1.{a}.{b}"),
            _ => return None,
        };
        return Some((mc, Loader::Neoforge, v));
    }
    for (pre, l) in [("fabric-loader-", Loader::Fabric), ("quilt-loader-", Loader::Quilt)] {
        if let Some((v, mc)) = id.strip_prefix(pre).and_then(|r| r.split_once('-')) {
            return Some((mc.into(), l, v.into()));
        }
    }
    if let Some((mc, v)) = id.split_once("-forge-") {
        return Some((mc.into(), Loader::Forge, v.into()));
    }
    Some((id.into(), Loader::Vanilla, String::new()))
}

pub fn oficial(base: &Path, ultima: &str) -> Vec<Propuesta> {
    let lista = json(&base.join("launcher_profiles.json")).or_else(|| json(&base.join("launcher_profiles_microsoft_store.json"))).unwrap_or_default();
    let mut v: Vec<(String, Propuesta)> = vec![];
    for (_, p) in lista["profiles"].as_object().into_iter().flatten() {
        let Some((mc, loader, loader_version)) = entender(p["lastVersionId"].as_str().unwrap_or_default(), ultima) else { continue };
        let origen = p["gameDir"].as_str().map_or_else(|| base.to_owned(), PathBuf::from);
        let usado = p["lastUsed"].as_str().unwrap_or_default().to_owned();
        let nombre = p["name"].as_str().filter(|n| !n.is_empty() && !n.starts_with("fabric-loader-") && !n.starts_with("quilt-loader-")).map_or_else(|| titulo(loader, &mc), String::from);
        if let Some((u, viejo)) = v.iter_mut().find(|(_, x)| x.mc == mc && x.loader == loader && x.origen == origen) {
            if usado > *u {
                (*u, viejo.loader_version, viejo.nombre) = (usado, loader_version, nombre);
            }
            continue;
        }
        v.push((usado, Propuesta { nombre, mc, loader, loader_version, origen, de: "oficial", piezas: vec![] }));
    }
    v.sort_by(|a, b| b.0.cmp(&a.0));
    let mut v: Vec<_> = v.into_iter().map(|(_, p)| p).collect();
    let mut carpetas: Vec<PathBuf> = v.iter().map(|p| p.origen.clone()).collect();
    carpetas.sort();
    carpetas.dedup();
    for c in carpetas {
        repartir(&c, &mut v);
    }
    v
}

fn titulo(l: Loader, mc: &str) -> String {
    let n = match l {
        Loader::Vanilla => "Minecraft",
        Loader::Fabric => "Fabric",
        Loader::Quilt => "Quilt",
        Loader::Forge => "Forge",
        Loader::Neoforge => "NeoForge",
    };
    format!("{n} {mc}")
}

/// Los perfiles del oficial comparten carpeta: cada mod y cada mundo se manda al perfil donde anda.
fn repartir(carpeta: &Path, v: &mut Vec<Propuesta>) {
    for m in mods::leer_carpeta(&carpeta.join("mods")) {
        let f = &m.ficha;
        for p in v.iter_mut().filter(|p| p.origen == carpeta && p.loader != Loader::Vanilla) {
            let suyo = f.loaders.contains(&p.loader) || (p.loader == Loader::Quilt && f.loaders.contains(&Loader::Fabric)) || f.loaders.is_empty();
            if suyo && rangos::cumple(&f.mc, &p.mc) != Some(false) {
                p.piezas.push(de_mod(&m));
            }
        }
    }
    for m in mundos::listar(carpeta) {
        let mejor = v
            .iter()
            .enumerate()
            .filter(|(_, p)| p.origen == carpeta && p.mc == m.version)
            .max_by_key(|(i, p)| (m.con_mods == (p.loader != Loader::Vanilla), p.piezas.iter().any(|x| x.tipo == Tipo::Mod), usize::MAX - i))
            .map(|(i, _)| i);
        match mejor {
            Some(i) => v[i].piezas.push(de_mundo(m)),
            // Abrir un mundo en una versión más nueva lo cambia para siempre: va con la suya.
            None if !m.version.is_empty() => v.push(Propuesta {
                nombre: titulo(Loader::Vanilla, &m.version),
                mc: m.version.clone(),
                loader: Loader::Vanilla,
                loader_version: String::new(),
                origen: carpeta.to_owned(),
                de: "oficial",
                piezas: vec![de_mundo(m)],
            }),
            None => {}
        }
    }
}

fn de_mundo(m: mundos::Mundo) -> Pieza {
    Pieza { jugado: m.jugado, detalle: m.dia.to_string(), ..pieza(Tipo::Mundo, format!("saves/{}", m.carpeta), m.nombre) }
}

fn de_mod(m: &mods::Mod) -> Pieza {
    Pieza { detalle: m.ficha.version.clone(), ..pieza(Tipo::Mod, format!("mods/{}", m.archivo), m.ficha.nombre.clone()) }
}

pub fn prism(instancias: &Path) -> Vec<Propuesta> {
    let mut v = vec![];
    for e in std::fs::read_dir(instancias).into_iter().flatten().flatten() {
        let Some(pack) = json(&e.path().join("mmc-pack.json")) else { continue };
        let version = |uid: &str| pack["components"].as_array()?.iter().find(|c| c["uid"] == uid)?["version"].as_str().map(String::from);
        let Some(mc) = version("net.minecraft") else { continue };
        let (loader, loader_version) = [("net.neoforged", Loader::Neoforge), ("net.fabricmc.fabric-loader", Loader::Fabric), ("org.quiltmc.quilt-loader", Loader::Quilt), ("net.minecraftforge", Loader::Forge)]
            .into_iter()
            .find_map(|(u, l)| Some((l, version(u)?)))
            .unwrap_or((Loader::Vanilla, String::new()));
        let origen = [".minecraft", "minecraft"].iter().map(|c| e.path().join(c)).find(|c| c.exists()).unwrap_or_else(|| e.path().join(".minecraft"));
        let cfg = std::fs::read_to_string(e.path().join("instance.cfg")).unwrap_or_default();
        let nombre = cfg.lines().find_map(|l| l.strip_prefix("name=")).map_or_else(|| e.file_name().to_string_lossy().into_owned(), String::from);
        let piezas = mundos::listar(&origen).into_iter().map(de_mundo).chain(mods::leer_carpeta(&origen.join("mods")).iter().map(de_mod)).collect();
        v.push(Propuesta { nombre, mc, loader, loader_version, de: "prism", piezas, origen });
    }
    v
}

pub fn peso(p: &Path) -> u64 {
    let Ok(m) = p.symlink_metadata() else { return 0 };
    if m.is_file() {
        return m.len();
    }
    if !m.is_dir() {
        return 0;
    }
    std::fs::read_dir(p).into_iter().flatten().flatten().map(|e| peso(&e.path())).sum()
}

pub fn traer(r: &Rutas, propuestas: &[Propuesta], elegidas: &[Eleccion], avance: &Avance) -> Res<Vec<Perfil>> {
    avance.etapa("copiando", "");
    let no = || Falla::nueva("datos_rotos");
    let mut lista = vec![];
    for e in elegidas {
        let p = propuestas.get(e.propuesta).ok_or_else(no)?;
        let piezas = e.piezas.iter().map(|i| p.piezas.get(*i).ok_or_else(no)).collect::<Res<Vec<_>>>()?;
        lista.push((e, p, piezas));
    }
    let total: u64 = lista.iter().flat_map(|(_, _, z)| z).map(|x| x.tam).sum();
    std::fs::create_dir_all(&r.base)?;
    // Mejor avisar antes que llenar el disco y fallar en el 90 %.
    if crate::rendimiento::espacio_libre(&r.base).is_some_and(|l| l < total + (1 << 30)) {
        return Err(Falla::nueva("disco_lleno"));
    }
    avance.esperar_bytes(total);
    let mut hechos = vec![];
    for (e, p, piezas) in lista {
        let nombre: String = if e.nombre.trim().is_empty() { &p.nombre } else { e.nombre.trim() }.chars().take(60).collect();
        let nuevo = perfiles::crear(r, &nombre, &p.mc, p.loader, &p.loader_version)?;
        let destino = perfiles::carpeta_juego(r, &nuevo.id)?;
        if let Err(e) = piezas.iter().try_for_each(|x| {
            avance.etapa_sin_borrar("copiando", &x.nombre);
            if x.tipo == Tipo::Servidor {
                return Ok(());
            }
            // Iris guarda los ajustes de cada shader en un .txt al lado.
            let al_lado = format!("{}.txt", x.ruta);
            if x.tipo == Tipo::Shader && p.origen.join(&al_lado).is_file() {
                copiar(&p.origen.join(&al_lado), &destino.join(&al_lado), avance)?;
            }
            copiar(&p.origen.join(&x.ruta), &destino.join(&x.ruta), avance)
        }).and_then(|()| copiar_servidores(&p.origen, &destino, &piezas)) {
            // Un perfil a medias confunde más que ayudar. Es una copia recién hecha: el original sigue en su lugar.
            std::fs::remove_dir_all(perfiles::carpeta(r, &nuevo.id)?)?;
            return Err(e);
        }
        hechos.push(nuevo);
    }
    Ok(hechos)
}

/// Copia la lista entera, que trae los íconos, y saca los que no se eligieron.
fn copiar_servidores(origen: &Path, destino: &Path, piezas: &[&Pieza]) -> Res<()> {
    let van: HashSet<&str> = piezas.iter().filter(|x| x.tipo == Tipo::Servidor).map(|x| x.ruta.as_str()).collect();
    if van.is_empty() {
        return Ok(());
    }
    std::fs::copy(origen.join("servers.dat"), destino.join("servers.dat"))?;
    for s in servidores::listar(destino)?.iter().filter(|s| !van.contains(s.direccion.as_str())) {
        servidores::quitar(destino, &s.direccion)?;
    }
    Ok(())
}

fn copiar(de: &Path, a: &Path, avance: &Avance) -> Res<()> {
    avance.seguir()?;
    let t = de.symlink_metadata()?;
    if t.is_dir() {
        std::fs::create_dir_all(a)?;
        for e in std::fs::read_dir(de)? {
            let e = e?;
            if e.file_name() != "session.lock" {
                copiar(&e.path(), &a.join(e.file_name()), avance)?;
            }
        }
    } else if t.is_file() {
        if let Some(c) = a.parent() {
            std::fs::create_dir_all(c)?;
        }
        avance.sumar(std::fs::copy(de, a)?);
    }
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn entiende_los_nombres_de_version() {
        let e = |s: &str| entender(s, "26.4.1").map(|(a, l, c)| (a, l, c));
        assert_eq!(e("neoforge-21.1.248-wrapper"), Some(("1.21.1".into(), Loader::Neoforge, "21.1.248".into())));
        assert_eq!(e("neoforge-21.0.10"), Some(("1.21".into(), Loader::Neoforge, "21.0.10".into())));
        assert_eq!(e("neoforge-26.1.2.5"), Some(("26.1.2".into(), Loader::Neoforge, "26.1.2.5".into())));
        assert_eq!(e("fabric-loader-0.19.3-26.2"), Some(("26.2".into(), Loader::Fabric, "0.19.3".into())));
        assert_eq!(e("1.20.1-forge-47.4.0"), Some(("1.20.1".into(), Loader::Forge, "47.4.0".into())));
        assert_eq!(e("latest-release"), Some(("26.4.1".into(), Loader::Vanilla, String::new())));
    }

    #[test]
    fn trae_solo_lo_elegido_y_no_toca_el_original() {
        let t = tempfile::tempdir().unwrap();
        let o = t.path().join("viejo");
        for (a, c) in [("saves/uno/level.dat", "1"), ("saves/dos/level.dat", "2"), ("mods/a.jar", "a"), ("options.txt", "x:1")] {
            std::fs::create_dir_all(o.join(a).parent().unwrap()).unwrap();
            std::fs::write(o.join(a), c).unwrap();
        }
        servidores::agregar(&o, "Si", "si.example.com").unwrap();
        servidores::agregar(&o, "No", "no.example.com").unwrap();
        let mut v = vec![Propuesta { nombre: "Viejo".into(), mc: "1.21.1".into(), loader: Loader::Fabric, loader_version: String::new(), origen: o.clone(), de: "oficial", piezas: vec![pieza(Tipo::Mundo, "saves/uno".into(), "uno".into()), pieza(Tipo::Mundo, "saves/dos".into(), "dos".into()), pieza(Tipo::Mod, "mods/a.jar".into(), "a".into())] }];
        completar(&mut v);
        let van = v[0].piezas.iter().enumerate().filter(|(_, x)| x.nombre == "dos" || x.nombre == "Si").map(|(i, _)| i).collect();
        let r = Rutas::nuevas(t.path().join("k"));
        let p = traer(&r, &v, &[Eleccion { propuesta: 0, nombre: String::new(), piezas: van }], &Avance::default()).unwrap();
        let j = perfiles::carpeta_juego(&r, &p[0].id).unwrap();
        assert!(j.join("saves/dos/level.dat").exists() && !j.join("saves/uno").exists() && !j.join("mods/a.jar").exists());
        assert_eq!(servidores::listar(&j).unwrap().iter().map(|s| s.nombre.as_str()).collect::<Vec<_>>(), ["Si"]);
        assert_eq!(servidores::listar(&o).unwrap().len(), 2);
        assert!(o.join("saves/uno/level.dat").exists());
    }
}
