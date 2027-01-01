//! Texturas, shaders y datapacks de un perfil: cuáles hay, cuáles están puestos, en qué orden y con qué calidad.
//! El juego guarda la elección en sus propios archivos: se escribe ahí, así dentro del juego se ve lo mismo.
use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador, resumen},
    loaders::Loader,
    mods,
    modrinth::{self, Clase},
    perfiles,
    rutas::{Rutas, dentro, escribir},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha1::Sha1;
use std::{
    collections::{BTreeMap, HashSet},
    fs::File,
    io::{BufReader, Read},
    path::{Path, PathBuf},
};

const TOPE: u64 = 4 << 20;
const APAGADO: &str = ".disabled";
const IRIS: &str = "YL57xq9U";
const OCULUS: &str = "GchcoXML";

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Origen {
    pub proyecto: String,
    pub version: String,
    pub numero: String,
    pub nombre: String,
    pub icono: Option<String>,
}

type Indice = BTreeMap<String, Origen>;

#[derive(Debug, Clone, Serialize)]
pub struct Pieza {
    pub archivo: String,
    pub nombre: String,
    pub detalle: String,
    pub activo: bool,
    pub tam: u64,
    pub origen: Option<Origen>,
    /// Las calidades que trae armadas un shader, de la más liviana a la más pesada.
    pub calidades: Vec<String>,
    pub calidad: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Contenido {
    /// Primero las puestas: la de arriba tapa a las de abajo.
    pub piezas: Vec<Pieza>,
    /// El mod que hace falta para ver shaders y todavía no está.
    pub falta: Option<&'static str>,
}

/// Los datapacks no son del perfil sino de cada mundo.
fn carpeta(c: Clase, mundo: &str) -> Res<String> {
    match c {
        Clase::Recurso => Ok("resourcepacks".into()),
        Clase::Shader => Ok("shaderpacks".into()),
        Clase::Datos if mundo.is_empty() || mundo.contains(['/', '\\']) || mundo.starts_with('.') => Err(Falla::nueva("ruta_peligrosa").con("ruta", mundo)),
        Clase::Datos => Ok(format!("saves/{mundo}/datapacks")),
        _ => Err(Falla::nueva("datos_rotos")),
    }
}

fn ruta(juego: &Path, c: Clase, mundo: &str, archivo: &str) -> Res<PathBuf> {
    if archivo.contains(['/', '\\', '\n', '\r']) || archivo.starts_with('.') {
        return Err(Falla::nueva("ruta_peligrosa").con("ruta", archivo));
    }
    dentro(&dentro(juego, &carpeta(c, mundo)?)?, archivo)
}

/// Un datapack apagado queda en su carpeta con otra terminación: el juego solo mira los `.zip`.
fn apagado(p: &Path) -> PathBuf {
    let mut n = p.as_os_str().to_owned();
    n.push(APAGADO);
    n.into()
}

fn real(juego: &Path, c: Clase, mundo: &str, archivo: &str) -> Res<PathBuf> {
    let p = ruta(juego, c, mundo, archivo)?;
    let otra = apagado(&p);
    Ok(if c == Clase::Datos && !p.exists() && otra.exists() { otra } else { p })
}

fn leer_indice(base: &Path) -> Indice {
    std::fs::read(base.join("contenido.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn guardar_indice(base: &Path, i: &Indice) -> Res<()> {
    escribir(&base.join("contenido.json"), &serde_json::to_vec_pretty(i)?)
}

fn clave(c: Clase, mundo: &str, archivo: &str) -> Res<String> {
    Ok(format!("{}/{archivo}", carpeta(c, mundo)?))
}

/// Lee un archivo de un paquete, esté comprimido o suelto en una carpeta.
fn sacar(p: &Path, n: &str) -> Option<Vec<u8>> {
    let mut b = vec![];
    if p.is_dir() {
        File::open(dentro(p, n).ok()?).ok()?.take(TOPE).read_to_end(&mut b).ok()?;
    } else {
        let mut z = zip::ZipArchive::new(BufReader::new(File::open(p).ok()?)).ok()?;
        z.by_name(n).ok()?.take(TOPE).read_to_end(&mut b).ok()?;
    }
    Some(b)
}

pub fn icono(p: &Path) -> Option<Vec<u8>> {
    sacar(p, "pack.png").filter(|b| b.starts_with(b"\x89PNG"))
}

/// Qué es un archivo suelto, por lo que tiene adentro y no por el nombre.
pub fn que_es(p: &Path) -> Option<Clase> {
    let z = zip::ZipArchive::new(BufReader::new(File::open(p).ok()?)).ok()?;
    if crate::paquetes::es_paquete(p) {
        Some(Clase::Paquete)
    } else if z.file_names().any(|n| n.is_ok_and(|n| n.starts_with("shaders/") || n.contains("/shaders/") && !n.starts_with("assets/"))) {
        Some(Clase::Shader)
    } else {
        let tiene = |x: &str| z.file_names().any(|n| n.is_ok_and(|n| n.starts_with(x)));
        z.index_for_name("pack.mcmeta").map(|_| if tiene("data/") && !tiene("assets/") { Clase::Datos } else { Clase::Recurso })
    }
}

/// Saca los códigos de color y junta los textos, que pueden venir anidados.
fn llano(v: &Value) -> String {
    fn juntar(v: &Value) -> String {
        match v {
            Value::String(s) => s.clone(),
            Value::Array(l) => l.iter().map(juntar).collect(),
            Value::Object(o) => o.get("text").map(juntar).unwrap_or_default() + &o.get("extra").map(juntar).unwrap_or_default(),
            _ => String::new(),
        }
    }
    let t = juntar(v);
    let mut sale = String::new();
    let mut letras = t.chars();
    while let Some(c) = letras.next() {
        if c == '§' {
            letras.next();
        } else {
            sale.push(if c.is_control() { ' ' } else { c });
        }
    }
    sale.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn lineas(p: &Path) -> Vec<String> {
    std::fs::read(p).map(|b| String::from_utf8_lossy(&b).lines().map(String::from).collect()).unwrap_or_default()
}

/// Cambia una clave y deja el resto del archivo como estaba.
fn poner_linea(p: &Path, clave: &str, separa: char, valor: &str) -> Res<()> {
    let mut l = lineas(p);
    let nueva = format!("{clave}{separa}{valor}");
    match l.iter_mut().find(|x| x.split_once(separa).is_some_and(|(k, _)| k.trim() == clave)) {
        Some(x) => *x = nueva,
        None => l.push(nueva),
    }
    escribir(p, (l.join("\n") + "\n").as_bytes())
}

fn valor(p: &Path, clave: &str, separa: char) -> Option<String> {
    lineas(p).iter().filter_map(|x| x.split_once(separa)).find(|(k, _)| k.trim() == clave).map(|(_, v)| v.trim().to_owned())
}

fn lista_de(juego: &Path, clave: &str) -> Vec<String> {
    valor(&juego.join("options.txt"), clave, ':').and_then(|v| serde_json::from_str(&v).ok()).unwrap_or_default()
}

/// Hasta la 1.12 las texturas se anotan por el nombre solo; después llevan `file/` adelante.
fn prefijo(mc: &str) -> &'static str {
    let vieja = mc.strip_prefix("1.").and_then(|r| r.split(['.', '-', ' ']).next()).and_then(|n| n.parse::<u32>().ok()).is_some_and(|n| n < 13);
    if vieja || mc.starts_with(['a', 'b']) { "" } else { "file/" }
}

/// De arriba para abajo, al revés de como las guarda el juego.
fn texturas_puestas(juego: &Path, mc: &str) -> Vec<String> {
    let pre = prefijo(mc);
    lista_de(juego, "resourcePacks").iter().rev().filter_map(|x| x.strip_prefix(pre)).map(String::from).collect()
}

fn poner_texturas(juego: &Path, mc: &str, puestas: &[String]) -> Res<()> {
    let pre = prefijo(mc);
    // Las que pone el juego o un mod (`vanilla`, `fabric`) no se tocan.
    let mut todas: Vec<String> = lista_de(juego, "resourcePacks").into_iter().filter(|x| !pre.is_empty() && !x.starts_with(pre)).collect();
    if todas.is_empty() && !pre.is_empty() {
        todas.push("vanilla".into());
    }
    let nuestras: Vec<String> = puestas.iter().rev().map(|x| format!("{pre}{x}")).collect();
    todas.extend(nuestras.iter().cloned());
    let o = juego.join("options.txt");
    poner_linea(&o, "resourcePacks", ':', &serde_json::to_string(&todas)?)?;
    // Cuáles son de otra versión se sabe recién al abrir, con el juego ya bajado: ahí `afinar` corrige esta lista.
    poner_linea(&o, "incompatibleResourcePacks", ':', &serde_json::to_string(&nuestras)?)
}

fn mayor(v: &Value) -> Option<u64> {
    v.as_u64().or_else(|| v.as_f64().map(|x| x as u64)).or_else(|| v.get(0).and_then(mayor))
}

/// Si una textura es de la versión que se va a abrir, con las mismas cuentas que hace el juego.
fn corresponde(meta: &Value, juego: u64) -> bool {
    let p = &meta["pack"];
    let rango = |a: &Value, b: &Value| mayor(a).zip(mayor(b)).map(|(a, b)| (a..=b).contains(&juego));
    // Los rangos aparecieron en la 1.20.2 (formato 16) y cambiaron de nombre en la 1.21.9 (formato 65).
    let nuevo = (juego >= 65).then(|| rango(&p["min_format"], &p["max_format"])).flatten();
    let s = &p["supported_formats"];
    let medio = || if s.is_object() { rango(&s["min_inclusive"], &s["max_inclusive"]) } else if s.is_array() { rango(&s[0], &s[1]) } else { rango(s, s) };
    nuevo.or_else(|| (juego >= 16).then(medio).flatten()).unwrap_or_else(|| mayor(&p["pack_format"]) == Some(juego))
}

/// El juego no carga una textura de otra versión si no está en la lista de incompatibles, ni una compatible si está.
pub(crate) fn afinar(juego: &Path, jar: &Path) -> Res<()> {
    let puestas: Vec<String> = lista_de(juego, "resourcePacks").into_iter().filter(|x| x.starts_with("file/")).collect();
    if puestas.is_empty() {
        return Ok(());
    }
    // La 1.13 no trae `version.json`.
    let formato = sacar(jar, "version.json")
        .and_then(|b| serde_json::from_slice::<Value>(&b).ok())
        .and_then(|v| { let p = &v["pack_version"]; [&p["resource_major"], &p["resource"], p].into_iter().find_map(mayor) })
        .unwrap_or(4);
    let ajenas: Vec<&String> = puestas
        .iter()
        .filter(|x| {
            let meta = ruta(juego, Clase::Recurso, "", &x[5..]).ok().and_then(|p| sacar(&p, "pack.mcmeta"));
            !meta.and_then(|b| serde_json::from_slice(b.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&b)).ok()).is_some_and(|m| corresponde(&m, formato))
        })
        .collect();
    poner_linea(&juego.join("options.txt"), "incompatibleResourcePacks", ':', &serde_json::to_string(&ajenas)?)
}

/// Los archivos `.properties` de Java no aceptan letras con tilde tal cual.
fn a_java(s: &str) -> String {
    s.encode_utf16().map(|c| if (0x20..0x7f).contains(&c) { char::from(c as u8).to_string() } else { format!("\\u{c:04x}") }).collect()
}

fn de_java(s: &str) -> String {
    let mut v: Vec<u16> = vec![];
    let mut resto = s;
    while let Some(c) = resto.chars().next() {
        if let Some(n) = resto.strip_prefix("\\u").and_then(|r| r.get(..4)).and_then(|h| u16::from_str_radix(h, 16).ok()) {
            v.push(n);
            resto = &resto[6..];
            continue;
        }
        resto = &resto[c.len_utf8()..];
        if c != '\\' {
            v.extend(c.encode_utf16(&mut [0; 2]).iter());
        }
    }
    String::from_utf16_lossy(&v)
}

/// Dónde anota la elección cada mod de shaders.
fn ajustes_de_shader(juego: &Path, l: Loader) -> Vec<PathBuf> {
    let mut v = vec![juego.join("config").join(if l == Loader::Forge { "oculus.properties" } else { "iris.properties" })];
    let optifine = juego.join("optionsshaders.txt");
    let esta = std::fs::read_dir(juego.join("mods")).is_ok_and(|l| l.flatten().any(|e| e.file_name().to_string_lossy().to_lowercase().starts_with("optifine")));
    if esta || optifine.exists() {
        v.push(optifine);
    }
    v
}

fn shader_puesto(juego: &Path, l: Loader) -> Option<String> {
    ajustes_de_shader(juego, l).iter().find_map(|p| {
        let n = valor(p, "shaderPack", '=').map(|x| de_java(&x)).filter(|x| !x.is_empty() && x != "OFF" && x != "(internal)")?;
        (valor(p, "enableShaders", '=').as_deref() != Some("false")).then_some(n)
    })
}

fn poner_shader(juego: &Path, l: Loader, archivo: Option<&str>) -> Res<()> {
    for p in ajustes_de_shader(juego, l) {
        let optifine = p.ends_with("optionsshaders.txt");
        if let Some(a) = archivo {
            poner_linea(&p, "shaderPack", '=', &a_java(a))?;
        } else if optifine {
            poner_linea(&p, "shaderPack", '=', "OFF")?;
        }
        if !optifine {
            poner_linea(&p, "enableShaders", '=', if archivo.is_some() { "true" } else { "false" })?;
        }
    }
    Ok(())
}

type Opciones = BTreeMap<String, String>;

/// Las calidades armadas por el autor: cada una es una lista de opciones, y puede partir de otra.
fn leer_calidades(p: &Path) -> Vec<(String, Opciones)> {
    let Some(b) = sacar(p, "shaders/shaders.properties") else { return vec![] };
    let t = String::from_utf8_lossy(&b).replace("\\\r\n", " ").replace("\\\n", " ");
    let crudas: Vec<(String, Vec<String>)> = t
        .lines()
        .filter_map(|l| l.trim().strip_prefix("profile.")?.split_once('='))
        .map(|(n, v)| (n.trim().to_owned(), v.split_whitespace().map(String::from).collect()))
        .collect();
    fn armar(n: &str, todas: &[(String, Vec<String>)], sale: &mut Opciones, hondo: usize) {
        let Some((_, partes)) = todas.iter().find(|(x, _)| x == n).filter(|_| hondo < 12) else { return };
        for x in partes {
            if let Some(otro) = x.strip_prefix("profile.") {
                armar(otro, todas, sale, hondo + 1);
            } else if x.trim_start_matches('!').starts_with("program.") {
                continue;
            } else if let Some((k, v)) = x.split_once(['=', ':']) {
                sale.insert(k.into(), v.into());
            } else if let Some(k) = x.strip_prefix('!') {
                sale.insert(k.into(), "false".into());
            } else {
                sale.insert(x.clone(), "true".into());
            }
        }
    }
    crudas
        .iter()
        .map(|(n, _)| {
            let mut o = Opciones::new();
            armar(n, &crudas, &mut o, 0);
            (n.clone(), o)
        })
        .collect()
}

fn al_lado(p: &Path) -> PathBuf {
    let mut n = p.as_os_str().to_owned();
    n.push(".txt");
    n.into()
}

fn leer_opciones(p: &Path) -> Opciones {
    lineas(p).iter().filter(|l| !l.starts_with('#')).filter_map(|l| l.split_once('=')).map(|(k, v)| (k.trim().into(), v.trim().into())).collect()
}

/// Cambia solo lo que toca la calidad: el resto de lo que la persona ajustó en el juego queda. Sin calidad, vuelve a lo que eligió el autor.
pub fn poner_calidad(r: &Rutas, perfil: &str, archivo: &str, calidad: Option<&str>) -> Res<()> {
    let p = ruta(&perfiles::carpeta_juego(r, perfil)?, Clase::Shader, "", archivo)?;
    let todas = leer_calidades(&p);
    let mut o = leer_opciones(&al_lado(&p));
    let tocan: HashSet<&String> = todas.iter().flat_map(|(_, x)| x.keys()).collect();
    o.retain(|k, _| !tocan.contains(k));
    if let Some(c) = calidad {
        let (_, x) = todas.iter().find(|(n, _)| n == c).ok_or_else(|| Falla::nueva("datos_rotos"))?;
        o.extend(x.clone());
    }
    let t: String = o.iter().map(|(k, v)| format!("{k}={v}\n")).collect();
    escribir(&al_lado(&p), t.as_bytes())
}

pub fn listar(r: &Rutas, perfil: &str, c: Clase, mundo: &str) -> Res<Contenido> {
    let p = perfiles::leer(r, perfil)?;
    let base = perfiles::carpeta(r, perfil)?;
    let juego = perfiles::carpeta_juego(r, perfil)?;
    let indice = leer_indice(&base);
    let puestas = match c {
        Clase::Shader => shader_puesto(&juego, p.loader).into_iter().collect(),
        Clase::Datos => vec![],
        _ => texturas_puestas(&juego, &p.mc),
    };
    let mut piezas = vec![];
    for e in std::fs::read_dir(dentro(&juego, &carpeta(c, mundo)?)?).into_iter().flatten().flatten() {
        let (entero, ruta) = (e.file_name().to_string_lossy().into_owned(), e.path());
        let archivo = if c == Clase::Datos { entero.strip_suffix(APAGADO).unwrap_or(&entero).to_owned() } else { entero.clone() };
        let comprimido = archivo.to_lowercase().ends_with(".zip");
        let suelto = ruta.join(if c == Clase::Shader { "shaders" } else { "pack.mcmeta" }).exists();
        if !comprimido && !suelto {
            continue;
        }
        let origen = indice.get(&clave(c, mundo, &archivo)?).cloned();
        let detalle = (c != Clase::Shader)
            .then(|| sacar(&ruta, "pack.mcmeta").and_then(|b| serde_json::from_slice::<serde_json::Value>(b.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&b)).ok()))
            .flatten()
            .map(|v| llano(&v["pack"]["description"]))
            .unwrap_or_default();
        let (mut calidades, mut calidad) = (vec![], None);
        if c == Clase::Shader {
            let todas = leer_calidades(&ruta);
            let hoy = leer_opciones(&al_lado(&ruta));
            // Dos calidades pueden coincidir en parte: la que más opciones acierta es la que está puesta.
            calidad = todas.iter().filter(|(_, o)| !o.is_empty() && o.iter().all(|(k, v)| hoy.get(k) == Some(v))).max_by_key(|(_, o)| o.len()).map(|(n, _)| n.clone());
            calidades = todas.into_iter().map(|(n, _)| n).collect();
        }
        piezas.push(Pieza {
            nombre: origen.as_ref().map_or_else(|| archivo.trim_end_matches(".zip").to_owned(), |o| o.nombre.clone()),
            detalle,
            activo: if c == Clase::Datos { entero == archivo } else { puestas.contains(&archivo) },
            tam: e.metadata().map(|m| if m.is_file() { m.len() } else { 0 }).unwrap_or(0),
            origen,
            calidades,
            calidad,
            archivo,
        });
    }
    piezas.sort_by_cached_key(|x| (puestas.iter().position(|a| *a == x.archivo).unwrap_or(usize::MAX), x.nombre.to_lowercase()));
    let falta = if c != Clase::Shader || p.loader == Loader::Vanilla {
        None
    } else {
        let esta = mods::listar(&base)?.iter().any(|m| m.activo && (["iris", "oculus", "optifine"].contains(&m.ficha.id.as_str()) || m.archivo.to_lowercase().starts_with("optifine")));
        (!esta).then_some(if p.loader == Loader::Forge { OCULUS } else { IRIS })
    };
    Ok(Contenido { piezas, falta })
}

/// Deja puestas estas, en este orden. De shaders hay uno solo a la vez.
pub fn ordenar(r: &Rutas, perfil: &str, c: Clase, mundo: &str, puestas: &[String]) -> Res<()> {
    let p = perfiles::leer(r, perfil)?;
    let juego = perfiles::carpeta_juego(r, perfil)?;
    for a in puestas {
        if !real(&juego, c, mundo, a)?.exists() {
            return Err(Falla::nueva("no_existe"));
        }
    }
    match c {
        Clase::Shader => poner_shader(&juego, p.loader, puestas.first().map(String::as_str)),
        Clase::Datos => {
            for x in listar(r, perfil, c, mundo)?.piezas {
                let va = puestas.contains(&x.archivo);
                if va != x.activo {
                    let p = ruta(&juego, c, mundo, &x.archivo)?;
                    let (de, a) = if va { (apagado(&p), p) } else { (p.clone(), apagado(&p)) };
                    std::fs::rename(de, a)?;
                }
            }
            Ok(())
        }
        _ => poner_texturas(&juego, &p.mc, puestas),
    }
}

fn puestas(r: &Rutas, perfil: &str, c: Clase, mundo: &str) -> Res<Vec<String>> {
    Ok(listar(r, perfil, c, mundo)?.piezas.into_iter().filter(|x| x.activo).map(|x| x.archivo).collect())
}

fn activar(r: &Rutas, perfil: &str, c: Clase, mundo: &str, archivo: &str) -> Res<()> {
    let mut v = puestas(r, perfil, c, mundo)?;
    if !v.iter().any(|x| x == archivo) {
        v.insert(0, archivo.to_owned());
    }
    if c == Clase::Shader {
        v.retain(|x| x == archivo);
    }
    ordenar(r, perfil, c, mundo, &v)
}

#[allow(clippy::too_many_arguments)]
pub async fn instalar(d: &Descargador, r: &Rutas, perfil: &str, c: Clase, mundo: &str, proyecto: &str, version: Option<&str>, avance: &Avance) -> Res<String> {
    let p = perfiles::leer(r, perfil)?;
    let (base, juego) = (perfiles::carpeta(r, perfil)?, perfiles::carpeta_juego(r, perfil)?);
    let v = match version {
        Some(id) => modrinth::version(d, id).await?,
        None => modrinth::mejor(modrinth::versiones(d, proyecto, c, Some(&p)).await?).ok_or_else(|| Falla::nueva("sin_version_de_mod").con("mod", proyecto).con("version", &p.mc))?,
    };
    // Un proyecto puede publicar el mismo datapack también como mod: acá sirve solo el comprimido.
    let f = v.files.iter().filter(|f| f.filename.to_lowercase().ends_with(".zip")).max_by_key(|f| f.primary).map_or_else(|| modrinth::principal(&v), Ok)?;
    let destino = ruta(&juego, c, mundo, &f.filename)?;
    if c == Clase::Datos && !juego.join("saves").join(mundo).is_dir() {
        return Err(Falla::nueva("no_existe"));
    }
    if !f.filename.to_lowercase().ends_with(".zip") {
        return Err(Falla::nueva("datos_rotos"));
    }
    modrinth::sano(&v.id)?;
    let info = modrinth::proyectos(d, std::slice::from_ref(&v.project_id)).await?.into_iter().next().ok_or_else(|| Falla::nueva("no_existe"))?;
    let espera = r.temporal().join("contenido").join(&v.id);
    let a = Archivo { url: f.url.clone(), destino: espera.join(&f.filename), sha1: f.hashes.get("sha1").cloned(), sha512: f.hashes.get("sha512").cloned(), tam: Some(f.size) };
    d.uno(&a, avance).await?;
    let mut indice = leer_indice(&base);
    let mut orden = puestas(r, perfil, c, mundo)?;
    let pre = clave(c, mundo, "")?;
    let viejos: Vec<String> = indice.iter().filter(|(k, o)| o.proyecto == v.project_id && k.starts_with(&pre)).map(|(k, _)| k[pre.len()..].to_owned()).collect();
    for x in &viejos {
        indice.remove(&clave(c, mundo, x)?);
        let q = real(&juego, c, mundo, x)?;
        if q == destino {
            continue;
        }
        // Una versión nueva del mismo shader conserva los ajustes de la anterior.
        if al_lado(&q).exists() && !al_lado(&destino).exists() {
            std::fs::rename(al_lado(&q), al_lado(&destino))?;
        }
        if q.is_file() {
            std::fs::remove_file(q)?;
        }
        if let Some(i) = orden.iter().position(|o| o == x) {
            orden[i] = f.filename.clone();
        }
    }
    std::fs::create_dir_all(juego.join(carpeta(c, mundo)?))?;
    std::fs::copy(&a.destino, &destino)?;
    let _ = std::fs::remove_dir_all(espera);
    indice.insert(clave(c, mundo, &f.filename)?, Origen { proyecto: v.project_id.clone(), version: v.id.clone(), numero: v.version_number.clone(), nombre: info.title, icono: info.icon_url });
    guardar_indice(&base, &indice)?;
    orden.retain(|x| real(&juego, c, mundo, x).is_ok_and(|q| q.exists()));
    // Actualizar algo que estaba apagado no lo prende.
    if viejos.is_empty() {
        ordenar(r, perfil, c, mundo, &orden)?;
        activar(r, perfil, c, mundo, &f.filename)?;
    } else if c == Clase::Datos || !orden.is_empty() {
        ordenar(r, perfil, c, mundo, &orden)?;
    }
    Ok(f.filename.clone())
}

pub fn quitar(r: &Rutas, perfil: &str, c: Clase, mundo: &str, archivo: &str) -> Res<()> {
    let (base, juego) = (perfiles::carpeta(r, perfil)?, perfiles::carpeta_juego(r, perfil)?);
    let p = real(&juego, c, mundo, archivo)?;
    let mut v = puestas(r, perfil, c, mundo)?;
    trash::delete(&p).map_err(|e| Falla::nueva("no_se_borro").por(e))?;
    if v.iter().any(|x| x == archivo) {
        v.retain(|x| x != archivo);
        ordenar(r, perfil, c, mundo, &v)?;
    }
    let mut i = leer_indice(&base);
    i.remove(&clave(c, mundo, archivo)?);
    guardar_indice(&base, &i)
}

/// Un archivo de la compu. Queda puesto, igual que uno bajado.
pub fn sumar(r: &Rutas, perfil: &str, c: Clase, mundo: &str, de: &Path) -> Res<()> {
    let n = de.file_name().unwrap_or_default().to_string_lossy().into_owned();
    let juego = perfiles::carpeta_juego(r, perfil)?;
    let a = ruta(&juego, c, mundo, &n)?;
    std::fs::create_dir_all(juego.join(carpeta(c, mundo)?))?;
    if apagado(&a).exists() {
        std::fs::remove_file(apagado(&a))?;
    }
    std::fs::copy(de, a)?;
    activar(r, perfil, c, mundo, &n)
}

/// Busca en Modrinth de dónde salió lo que llegó suelto o adentro de un modpack.
pub async fn reconocer(d: &Descargador, r: &Rutas, perfil: &str) -> Res<()> {
    let (base, juego) = (perfiles::carpeta(r, perfil)?, perfiles::carpeta_juego(r, perfil)?);
    let mut indice = leer_indice(&base);
    let mut sueltos = BTreeMap::new();
    let mundos = std::fs::read_dir(juego.join("saves")).into_iter().flatten().flatten().map(|e| (Clase::Datos, e.file_name().to_string_lossy().into_owned()));
    for (c, mundo) in [(Clase::Recurso, String::new()), (Clase::Shader, String::new())].into_iter().chain(mundos) {
        for e in std::fs::read_dir(juego.join(carpeta(c, &mundo)?)).into_iter().flatten().flatten() {
            let n = e.file_name().to_string_lossy().into_owned();
            let k = clave(c, &mundo, &n)?;
            if n.to_lowercase().ends_with(".zip") && e.path().is_file() && !indice.contains_key(&k) {
                sueltos.insert(resumen::<Sha1>(&e.path())?, k);
            }
        }
    }
    if sueltos.is_empty() {
        return Ok(());
    }
    let hallados = modrinth::por_archivo(d, &sueltos.keys().cloned().collect::<Vec<_>>()).await?;
    let ids: Vec<String> = hallados.values().map(|v| v.project_id.clone()).collect::<HashSet<_>>().into_iter().collect();
    let info = modrinth::proyectos(d, &ids).await?;
    for (h, v) in hallados {
        if let (Some(k), Some(i)) = (sueltos.get(&h), info.iter().find(|i| i.id == v.project_id)) {
            indice.insert(k.clone(), Origen { proyecto: v.project_id, version: v.id, numero: v.version_number, nombre: i.title.clone(), icono: i.icon_url.clone() });
        }
    }
    guardar_indice(&base, &indice)
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::io::Write;

    fn zip_con(p: &Path, archivos: &[(&str, &str)]) {
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        let mut z = zip::ZipWriter::new(File::create(p).unwrap());
        for (n, c) in archivos {
            z.start_file(*n, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(c.as_bytes()).unwrap();
        }
        z.finish().unwrap();
    }

    fn nombres(r: &Rutas, p: &str, c: Clase) -> Vec<(String, bool)> {
        listar(r, p, c, "").unwrap().piezas.into_iter().map(|x| (x.archivo, x.activo)).collect()
    }

    #[test]
    fn texturas_en_orden_sin_tocar_lo_demas() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        for (mc, pre) in [("1.21.1", "file/"), ("1.12.2", "")] {
            let p = perfiles::crear(&r, mc, mc, Loader::Vanilla, "").unwrap().id;
            let j = perfiles::carpeta_juego(&r, &p).unwrap();
            for n in ["a.zip", "ñ b.zip"] {
                let de = t.path().join(n);
                zip_con(&de, &[("pack.mcmeta", r#"{"pack":{"pack_format":1,"description":["§aHola",{"text":" vos"}]}}"#)]);
                assert_eq!(que_es(&de), Some(Clase::Recurso));
            }
            std::fs::write(j.join("options.txt"), if pre.is_empty() { "fov:0.5\n" } else { "fov:0.5\nresourcePacks:[\"vanilla\",\"fabric\"]\n" }).unwrap();
            sumar(&r, &p, Clase::Recurso, "", &t.path().join("a.zip")).unwrap();
            sumar(&r, &p, Clase::Recurso, "", &t.path().join("ñ b.zip")).unwrap();
            assert_eq!(nombres(&r, &p, Clase::Recurso), [("ñ b.zip".into(), true), ("a.zip".into(), true)]);
            assert_eq!(listar(&r, &p, Clase::Recurso, "").unwrap().piezas[0].detalle, "Hola vos");
            let o = std::fs::read_to_string(j.join("options.txt")).unwrap();
            let fijas = if pre.is_empty() { "" } else { "\"vanilla\",\"fabric\"," };
            assert!(o.contains("fov:0.5") && o.contains(&format!("resourcePacks:[{fijas}\"{pre}a.zip\",\"{pre}ñ b.zip\"]")), "{o}");
            ordenar(&r, &p, Clase::Recurso, "", &["a.zip".into()]).unwrap();
            assert_eq!(nombres(&r, &p, Clase::Recurso), [("a.zip".into(), true), ("ñ b.zip".into(), false)]);
            assert!(ordenar(&r, &p, Clase::Recurso, "", &["../x.zip".into()]).is_err());
        }
    }

    #[test]
    fn solo_las_de_otra_version_van_como_incompatibles() {
        let t = tempfile::tempdir().unwrap();
        let (j, jar) = (t.path().join("j"), t.path().join("v.jar"));
        for (n, m) in [
            ("justa", r#"{"pack_format":34}"#),
            ("rango", r#"{"pack_format":15,"supported_formats":{"min_inclusive":15,"max_inclusive":75}}"#),
            ("lista", r#"{"pack_format":15,"supported_formats":[15,255]}"#),
            ("vieja", r#"{"pack_format":3}"#),
            ("nueva", r#"{"min_format":[80,1],"max_format":110}"#),
        ] {
            zip_con(&j.join(format!("resourcepacks/{n}.zip")), &[("pack.mcmeta", &format!(r#"{{"pack":{m}}}"#))]);
        }
        let todas: Vec<String> = ["justa", "rango", "lista", "vieja", "nueva"].iter().map(|n| format!("file/{n}.zip")).collect();
        let con = |version: &str| {
            zip_con(&jar, &[("version.json", version)]);
            std::fs::write(j.join("options.txt"), format!("resourcePacks:{}\n", serde_json::to_string(&todas).unwrap())).unwrap();
            afinar(&j, &jar).unwrap();
            lista_de(&j, "incompatibleResourcePacks")
        };
        assert_eq!(con(r#"{"pack_version":{"resource":34}}"#), ["file/vieja.zip", "file/nueva.zip"]);
        assert_eq!(con(r#"{"pack_version":{"resource_major":104,"resource_minor":0}}"#), ["file/justa.zip", "file/rango.zip", "file/vieja.zip"]);
        assert_eq!(con(r#"{"pack_version":3}"#).len(), 4);
    }

    #[test]
    fn datapacks_de_un_mundo() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let p = perfiles::crear(&r, "d", "1.21.1", Loader::Vanilla, "").unwrap().id;
        let m = perfiles::carpeta_juego(&r, &p).unwrap().join("saves/Mi mundo");
        std::fs::create_dir_all(&m).unwrap();
        let de = t.path().join("árbol.zip");
        zip_con(&de, &[("pack.mcmeta", r#"{"pack":{"pack_format":48,"description":"Tala"}}"#), ("data/x/a.json", "{}")]);
        assert_eq!(que_es(&de), Some(Clase::Datos));
        sumar(&r, &p, Clase::Datos, "Mi mundo", &de).unwrap();
        let ver = || listar(&r, &p, Clase::Datos, "Mi mundo").unwrap().piezas.into_iter().map(|x| (x.archivo, x.activo, x.detalle)).collect::<Vec<_>>();
        assert_eq!(ver(), [("árbol.zip".into(), true, "Tala".into())]);
        ordenar(&r, &p, Clase::Datos, "Mi mundo", &[]).unwrap();
        assert!(!ver()[0].1 && m.join("datapacks/árbol.zip.disabled").exists());
        ordenar(&r, &p, Clase::Datos, "Mi mundo", &["árbol.zip".into()]).unwrap();
        assert!(ver()[0].1);
        assert!(listar(&r, &p, Clase::Datos, "../x").is_err() && listar(&r, &p, Clase::Datos, "..").is_err());
    }

    #[test]
    fn shader_y_calidad() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let p = perfiles::crear(&r, "s", "1.21.1", Loader::Fabric, "").unwrap().id;
        let j = perfiles::carpeta_juego(&r, &p).unwrap();
        let de = t.path().join("Señal v1.zip");
        zip_con(&de, &[("shaders/shaders.properties", "#x\nprofile.BAJA=!BLOOM SOMBRA=1 !program.a\nprofile.ALTA = profile.BAJA \\\n BLOOM SOMBRA:4\n")]);
        assert_eq!(que_es(&de), Some(Clase::Shader));
        sumar(&r, &p, Clase::Shader, "", &de).unwrap();
        let ver = || listar(&r, &p, Clase::Shader, "").unwrap();
        assert_eq!((ver().falta, ver().piezas[0].activo, ver().piezas[0].calidad.clone()), (Some(IRIS), true, None));
        assert_eq!(ver().piezas[0].calidades, ["BAJA", "ALTA"]);
        let txt = j.join("shaderpacks/Señal v1.zip.txt");
        std::fs::write(&txt, "MIO=3\n").unwrap();
        poner_calidad(&r, &p, "Señal v1.zip", Some("ALTA")).unwrap();
        assert_eq!(std::fs::read_to_string(&txt).unwrap(), "BLOOM=true\nMIO=3\nSOMBRA=4\n");
        assert_eq!(ver().piezas[0].calidad.as_deref(), Some("ALTA"));
        poner_calidad(&r, &p, "Señal v1.zip", None).unwrap();
        assert_eq!(std::fs::read_to_string(&txt).unwrap(), "MIO=3\n");
        assert!(std::fs::read_to_string(j.join("config/iris.properties")).unwrap().contains("shaderPack=Se\\u00f1al v1.zip"));
        ordenar(&r, &p, Clase::Shader, "", &[]).unwrap();
        assert!(!ver().piezas[0].activo);
    }
}
