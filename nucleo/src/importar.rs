//! Trae lo que ya hay en otros launchers. Solo lee los originales y copia de verdad, sin enlaces.
use crate::{
    Falla, Res,
    descargas::Avance,
    loaders::Loader,
    mods, mundos,
    perfiles::{self, Perfil},
    rangos,
    rutas::Rutas,
    servidores, sistema, sqlite,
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

/// Dónde guarda las cosas cada launcher si nadie lo cambió de lugar.
fn conocidos() -> Vec<PathBuf> {
    let mut v = vec![];
    for d in sistema::datos_de_otros() {
        v.extend(["PrismLauncher", "ModrinthApp", "ATLauncher"].map(|c| d.join(c)));
        // GDLauncher anota acá si movieron sus cosas de disco.
        let gd = d.join("gdlauncher_carbon");
        let movido = std::fs::read_to_string(gd.join("runtime_path_override")).ok().filter(|t| !t.trim().is_empty());
        v.push(movido.map_or_else(|| gd.join("data"), |t| PathBuf::from(t.trim())));
    }
    v.extend(sistema::curseforge());
    v
}

pub fn buscar(ultima: &str) -> Vec<Propuesta> {
    let mut v: Vec<_> = sistema::minecraft_oficial().iter().flat_map(|c| oficial(c, ultima)).collect();
    v.extend(conocidos().iter().flat_map(|c| launcher(c)));
    completar(&mut v);
    v
}

/// CurseForge la escribe con mayúscula, y en Linux son dos carpetas distintas.
fn en_instancias(base: &Path) -> PathBuf {
    let v = ["instances", "Instances"].map(|n| base.join(n));
    v.iter().find(|c| c.is_dir()).unwrap_or(&v[0]).clone()
}

/// Una carpeta elegida a mano: la de un launcher portable, la que se movió de disco o la de un solo perfil.
pub fn buscar_en(carpeta: &Path, ultima: &str) -> Vec<Propuesta> {
    let mut v: Vec<_> = instancia(carpeta).into_iter().collect();
    if v.is_empty() {
        v = oficial(carpeta, ultima);
    }
    if v.is_empty() {
        // También vale haber elegido la carpeta de afuera o la de los perfiles de Modrinth.
        v = [carpeta.to_owned(), carpeta.join("data"), carpeta.join("minecraft")].iter().chain(carpeta.parent().map(Path::to_owned).filter(|_| carpeta.ends_with("profiles")).iter()).flat_map(|c| launcher(c)).collect();
    }
    completar(&mut v);
    v
}

/// Carpetas de juego de otros launchers, para leer cuánto se jugó.
pub fn carpetas() -> Vec<PathBuf> {
    let mut v = sistema::minecraft_oficial();
    for lista in v.clone().iter().flat_map(|b| ["launcher_profiles.json", "launcher_profiles_microsoft_store.json"].map(|l| b.join(l))) {
        v.extend(json(&lista).unwrap_or_default()["profiles"].as_object().into_iter().flatten().filter_map(|(_, p)| p["gameDir"].as_str().map(PathBuf::from)));
    }
    for c in conocidos() {
        v.extend(modrinth(&c).into_iter().map(|p| p.origen));
        v.extend(hijas(&c).into_iter().filter_map(|h| Some(reconocer(&h)?.origen)));
    }
    v.retain(|c| c.join("logs").is_dir());
    v.sort();
    v.dedup();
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

/// Las carpetas que pueden ser un perfil, según dónde las pone cada launcher.
fn hijas(base: &Path) -> Vec<PathBuf> {
    let movida = ["prismlauncher.cfg", "multimc.cfg"].iter().find_map(|c| {
        let cfg = std::fs::read_to_string(base.join(c)).ok()?;
        Some(base.join(cfg.lines().find_map(|l| l.strip_prefix("InstanceDir="))?.trim_matches('"')))
    });
    let dentro = |c: &Path| std::fs::read_dir(c).into_iter().flatten().flatten().map(|e| e.path()).filter(|p| p.is_dir()).collect::<Vec<_>>();
    let mut v = dentro(base);
    v.extend(dentro(&movida.unwrap_or_else(|| en_instancias(base))));
    v
}

fn launcher(base: &Path) -> Vec<Propuesta> {
    let mut v = modrinth(base);
    for p in &mut v {
        llenar(p);
    }
    v.extend(hijas(base).iter().filter_map(|c| instancia(c)));
    v
}

fn instancia(c: &Path) -> Option<Propuesta> {
    let mut p = reconocer(c)?;
    llenar(&mut p);
    Some(p)
}

fn llenar(p: &mut Propuesta) {
    p.piezas = mundos::listar(&p.origen).into_iter().map(de_mundo).chain(mods::leer_carpeta(&p.origen.join("mods")).iter().map(de_mod)).collect();
}

fn que_loader(nombre: &str) -> Option<Loader> {
    Some(match nombre.to_lowercase().as_str() {
        "" | "vanilla" => Loader::Vanilla,
        "fabric" => Loader::Fabric,
        "quilt" => Loader::Quilt,
        "forge" => Loader::Forge,
        "neoforge" => Loader::Neoforge,
        _ => return None,
    })
}

/// Algunos guardan `1.20.1-47.4.0` y otros `47.4.0`. Un nombre sin números, como `latest`, queda vacío y se usa la recomendada.
fn pelada(version: &str, mc: &str) -> String {
    let v = version.strip_prefix(mc).and_then(|v| v.strip_prefix('-')).unwrap_or(version);
    let v = v.strip_suffix(mc).and_then(|v| v.strip_suffix('-')).unwrap_or(v);
    if v.bytes().any(|b| b.is_ascii_digit()) { v.to_owned() } else { String::new() }
}

fn propuesta(de: &'static str, origen: PathBuf, nombre: &str, mc: &str, loader: &str, version: &str) -> Option<Propuesta> {
    let loader = que_loader(loader)?;
    if mc.is_empty() {
        return None;
    }
    let nombre = if nombre.trim().is_empty() { titulo(loader, mc) } else { nombre.trim().to_owned() };
    let loader_version = if loader == Loader::Vanilla { String::new() } else { pelada(version, mc) };
    Some(Propuesta { nombre, mc: mc.into(), loader, loader_version, origen, de, piezas: vec![] })
}

/// De qué launcher es la carpeta de un perfil, por el archivo que deja cada uno.
fn reconocer(c: &Path) -> Option<Propuesta> {
    if let Some(pack) = json(&c.join("mmc-pack.json")) {
        return mmc(c, &pack);
    }
    if let Some(j) = json(&c.join("minecraftinstance.json")) {
        // `forge-47.4.0`, `fabric-0.19.3-1.21.1` o nada si es sin mods.
        let (loader, version) = j["baseModLoader"]["name"].as_str().unwrap_or_default().split_once('-').unwrap_or_default();
        return propuesta("curseforge", c.into(), j["name"].as_str().unwrap_or_default(), j["gameVersion"].as_str()?, loader, version);
    }
    let j = json(&c.join("instance.json"))?;
    if j["launcher"].is_object() {
        let l = &j["launcher"];
        let de = |k: &str| l["loaderVersion"][k].as_str().unwrap_or_default();
        return propuesta("atlauncher", c.into(), l["name"].as_str().unwrap_or_default(), j["id"].as_str()?, de("type"), de("version"));
    }
    let v = &j["game_configuration"]["version"];
    let l = &v["modloaders"][0];
    propuesta("gdlauncher", c.join("instance"), j["name"].as_str().unwrap_or_default(), v["release"].as_str()?, l["type"].as_str().unwrap_or_default(), l["version"].as_str().unwrap_or_default())
}

fn mmc(c: &Path, pack: &Value) -> Option<Propuesta> {
    let version = |uid: &str| pack["components"].as_array()?.iter().find(|c| c["uid"] == uid)?["version"].as_str().map(String::from);
    let mc = version("net.minecraft")?;
    let (loader, v) = [("net.neoforged", "neoforge"), ("net.fabricmc.fabric-loader", "fabric"), ("org.quiltmc.quilt-loader", "quilt"), ("net.minecraftforge", "forge")]
        .into_iter()
        .find_map(|(u, l)| Some((l, version(u)?)))
        .unwrap_or_default();
    let origen = [".minecraft", "minecraft"].iter().map(|j| c.join(j)).find(|j| j.exists()).unwrap_or_else(|| c.join(".minecraft"));
    let cfg = std::fs::read_to_string(c.join("instance.cfg")).unwrap_or_default();
    let nombre = cfg.lines().find_map(|l| l.strip_prefix("name=")).map_or_else(|| c.file_name().unwrap_or_default().to_string_lossy().into_owned(), String::from);
    let de = if c.ancestors().take(3).any(|a| a.join("multimc.cfg").exists()) { "multimc" } else { "prism" };
    propuesta(de, origen, &nombre, &mc, loader, &v)
}

/// Modrinth App guarda la lista en una base. En junio de 2026 cambió las tablas, y quien no actualizó tiene las viejas.
fn modrinth(base: &Path) -> Vec<Propuesta> {
    let Some(b) = Some(base.join("app.db")).filter(|p| p.is_file()).and_then(|p| sqlite::Base::abrir(&p)) else { return vec![] };
    let filas = b
        .filas("SELECT i.path, i.name, s.game_version, s.loader, s.loader_version FROM instances i JOIN instance_content_sets s ON s.id = i.applied_content_set_id ORDER BY i.last_played DESC")
        .or_else(|| b.filas("SELECT path, name, game_version, mod_loader, mod_loader_version FROM profiles ORDER BY last_played DESC"))
        .unwrap_or_default();
    let movida = b.filas("SELECT custom_dir FROM settings").and_then(|f| f.into_iter().flatten().find(|d| !d.is_empty()));
    let perfiles = movida.map_or_else(|| base.to_owned(), PathBuf::from).join("profiles");
    filas.iter().filter_map(|f| propuesta("modrinth", perfiles.join(&f[0]), &f[1], &f[2], &f[3], &f[4])).collect()
}

pub fn peso(p: &Path) -> u64 {
    let Ok(m) = (if p.is_file() { p.metadata() } else { p.symlink_metadata() }) else { return 0 };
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
    if crate::sistema::espacio_libre(&r.base).is_some_and(|l| l < total + (1 << 30)) {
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
    let mut t = de.symlink_metadata()?;
    // Si un mod es un enlace a otra carpeta, se copia el archivo de verdad.
    if t.is_symlink() && de.is_file() {
        t = de.metadata()?;
    }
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

    fn escribir(base: &Path, archivos: &[(&str, &str)]) {
        for (a, c) in archivos {
            let p = base.join(a);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, c).unwrap();
        }
    }

    fn resumen(v: &[Propuesta]) -> Vec<(&str, &str, &str, Loader, &str, usize)> {
        v.iter().map(|p| (p.de, p.nombre.as_str(), p.mc.as_str(), p.loader, p.loader_version.as_str(), p.piezas.iter().filter(|x| x.tipo == Tipo::Mod).count())).collect()
    }

    #[test]
    fn lee_modrinth_con_las_tablas_nuevas_y_las_viejas() {
        let t = tempfile::tempdir().unwrap();
        let (nueva, vieja, movida) = (t.path().join("nueva"), t.path().join("vieja"), t.path().join("otro disco"));
        escribir(&nueva, &[("profiles/Uno/mods/a.jar", "a"), ("profiles/Vacio/options.txt", "")]);
        sqlite::crear(&nueva.join("app.db"), "CREATE TABLE settings (custom_dir TEXT); INSERT INTO settings VALUES (NULL);
            CREATE TABLE instances (id TEXT, path TEXT, applied_content_set_id TEXT, name TEXT, last_played INTEGER);
            CREATE TABLE instance_content_sets (id TEXT, game_version TEXT, loader TEXT, loader_version TEXT);
            INSERT INTO instances VALUES ('1','Uno','s1','Mi modpack ñ',5),('2','Vacio','s2','Vacío',9);
            INSERT INTO instance_content_sets VALUES ('s1','1.20.1','forge','1.20.1-47.4.0'),('s2','1.21.1','vanilla',NULL);");
        assert_eq!(resumen(&buscar_en(&nueva, "")), [("modrinth", "Mi modpack ñ", "1.20.1", Loader::Forge, "47.4.0", 1)]);
        assert_eq!(buscar_en(&nueva.join("profiles"), "").len(), 1);

        escribir(&movida, &[("profiles/Dos/mods/b.jar", "b")]);
        std::fs::create_dir_all(&vieja).unwrap();
        sqlite::crear(&vieja.join("app.db"), &format!("CREATE TABLE settings (custom_dir TEXT); INSERT INTO settings VALUES ('{}');
            CREATE TABLE profiles (path TEXT, name TEXT, game_version TEXT, mod_loader TEXT, mod_loader_version TEXT, last_played INTEGER);
            INSERT INTO profiles VALUES ('Dos','Dos','1.21.1','neoforge','21.1.200',1);", movida.display()));
        assert_eq!(resumen(&buscar_en(&vieja, "")), [("modrinth", "Dos", "1.21.1", Loader::Neoforge, "21.1.200", 1)]);
    }

    #[test]
    fn reconoce_cada_launcher_por_su_archivo() {
        let t = tempfile::tempdir().unwrap();
        escribir(t.path(), &[
            ("cf/Instances/A/minecraftinstance.json", r#"{"name":"Cf","gameVersion":"1.21.1","baseModLoader":{"name":"fabric-0.19.3-1.21.1"}}"#),
            ("cf/Instances/A/mods/a.jar", "a"),
            ("at/instances/B/instance.json", r#"{"id":"1.20.1","launcher":{"name":"At","loaderVersion":{"type":"Forge","version":"47.4.0"}}}"#),
            ("at/instances/B/mods/b.jar", "b"),
            ("gd/data/instances/C/instance.json", r#"{"name":"Gd","game_configuration":{"version":{"release":"1.21.1","modloaders":[{"type":"Neoforge","version":"21.1.200"}]}}}"#),
            ("gd/data/instances/C/instance/mods/c.jar", "c"),
            ("mmc/multimc.cfg", "InstanceDir=cosas\n"),
            ("mmc/cosas/D/mmc-pack.json", r#"{"components":[{"uid":"net.minecraft","version":"1.21.1"},{"uid":"org.quiltmc.quilt-loader","version":"0.29.2"}]}"#),
            ("mmc/cosas/D/instance.cfg", "name=Mmc\n"),
            ("mmc/cosas/D/.minecraft/mods/d.jar", "d"),
        ]);
        let ver = |c: &str| buscar_en(&t.path().join(c), "");
        assert_eq!(resumen(&ver("cf")), [("curseforge", "Cf", "1.21.1", Loader::Fabric, "0.19.3", 1)]);
        assert_eq!(resumen(&ver("at")), [("atlauncher", "At", "1.20.1", Loader::Forge, "47.4.0", 1)]);
        assert_eq!(resumen(&ver("gd")), [("gdlauncher", "Gd", "1.21.1", Loader::Neoforge, "21.1.200", 1)]);
        assert_eq!(resumen(&ver("mmc")), [("multimc", "Mmc", "1.21.1", Loader::Quilt, "0.29.2", 1)]);
        assert_eq!(resumen(&ver("gd/data/instances/C")).len(), 1);
        assert!(ver("no existe").is_empty());
    }
}
