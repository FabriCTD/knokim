//! Un perfil entero en un enlace: versión, loader y qué versión exacta de cada mod. No pasa por ningún servidor.
use crate::{
    Falla, Res, contenido,
    descargas::{Avance, Descargador},
    loaders::Loader,
    modrinth::{self, Clase},
    mods,
    paquetes::{self, Abierto},
    perfiles,
    rutas::Rutas,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::Serialize;
use sha1::{Digest, Sha1};
use std::collections::HashMap;

const MARCA: &str = "#k1.";
/// Lo que entra en un mensaje de Discord sin pagar, con lugar para el encabezado.
const PARTE: usize = 1900;
const LETRAS: &[u8; 62] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LOADERS: [Loader; 5] = [Loader::Vanilla, Loader::Fabric, Loader::Quilt, Loader::Forge, Loader::Neoforge];
const PAGINA: &str = match option_env!("KNOKIM_ENLACES") {
    Some(p) => p,
    None => "https://knok.im/p/",
};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Receta {
    pub nombre: String,
    pub mc: String,
    pub loader: Loader,
    pub loader_version: String,
    pub mods: Vec<String>,
    /// De arriba para abajo, como están puestas.
    pub texturas: Vec<String>,
    pub shader: Option<String>,
    /// Lo que no está en Modrinth: se nombran para que la otra persona sepa qué le falta.
    pub faltan: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct Vistazo {
    pub receta: Receta,
    pub piezas: Vec<Cosa>,
    pub tam: u64,
    /// Lo que el autor borró de Modrinth después de que se armó el enlace.
    pub perdidas: usize,
}

#[derive(Debug, Serialize)]
pub struct Cosa {
    pub nombre: String,
    pub icono: Option<String>,
    pub tipo: Clase,
}

/// Antes de armar el enlace busca en Modrinth lo que se puso arrastrando: así viaja en vez de figurar como faltante.
pub async fn compartir(d: &Descargador, r: &Rutas, perfil: &str) -> Res<(Receta, String)> {
    modrinth::reconocer(d, r, perfil).await?;
    contenido::reconocer(d, r, perfil).await?;
    let x = receta(r, perfil)?;
    let e = enlazar(&x)?;
    Ok((x, e))
}

/// Qué trae un enlace, sin bajar nada.
pub async fn mirar(d: &Descargador, texto: &str) -> Res<Vistazo> {
    let receta = leer(texto)?;
    let tipos: Vec<(&String, Clase)> = receta.mods.iter().map(|m| (m, Clase::Mod)).chain(receta.texturas.iter().map(|m| (m, Clase::Recurso))).chain(receta.shader.iter().map(|m| (m, Clase::Shader))).collect();
    let ids: Vec<String> = tipos.iter().map(|(i, _)| (*i).clone()).collect();
    let v: HashMap<_, _> = modrinth::por_ids(d, &ids).await?.into_iter().map(|v| (v.id.clone(), v)).collect();
    let proyectos: Vec<String> = v.values().map(|v| v.project_id.clone()).collect();
    let fichas: HashMap<_, _> = modrinth::proyectos(d, &proyectos).await?.into_iter().map(|p| (p.id.clone(), p)).collect();
    let mut tam = 0;
    let mut piezas = vec![];
    for (id, tipo) in &tipos {
        let Some(v) = v.get(*id) else { continue };
        tam += modrinth::principal(v)?.size;
        let f = fichas.get(&v.project_id);
        piezas.push(Cosa { nombre: f.map_or_else(|| v.name.clone(), |f| f.title.clone()), icono: f.and_then(|f| f.icon_url.clone()), tipo: *tipo });
    }
    let perdidas = tipos.len() - piezas.len();
    Ok(Vistazo { receta, piezas, tam, perdidas })
}

/// Arma un perfil nuevo igual al del enlace. Si algo falla, no deja un perfil a medias.
pub async fn traer(d: &Descargador, r: &Rutas, texto: &str, avance: &Avance) -> Res<Abierto> {
    avance.etapa("paquete", "");
    let x = leer(texto)?;
    let nombre = if x.nombre.trim().is_empty() { format!("Minecraft {}", x.mc) } else { x.nombre.clone() };
    let p = perfiles::crear(r, &nombre, &x.mc, x.loader, &x.loader_version)?;
    let hecho = poner(d, r, &p.id, &x, avance).await;
    paquetes::cerrar(r, p, hecho.map(|()| vec![]))
}

async fn poner(d: &Descargador, r: &Rutas, perfil: &str, x: &Receta, avance: &Avance) -> Res<()> {
    if !x.mods.is_empty() {
        modrinth::instalar_lista(d, r, perfil, &x.mods, avance).await?;
    }
    let extra: Vec<String> = x.texturas.iter().chain(&x.shader).cloned().collect();
    if extra.is_empty() {
        return Ok(());
    }
    let hay: HashMap<_, _> = modrinth::por_ids(d, &extra).await?.into_iter().map(|v| (v.id, v.project_id)).collect();
    // Cada una que entra queda arriba de la anterior: se empieza por la de más abajo.
    let lista = x.texturas.iter().rev().map(|i| (i, Clase::Recurso)).chain(x.shader.iter().map(|i| (i, Clase::Shader)));
    for (id, clase) in lista {
        if let Some(proyecto) = hay.get(id) {
            contenido::instalar(d, r, perfil, clase, "", proyecto, Some(id), avance).await?;
        }
    }
    Ok(())
}

pub fn receta(r: &Rutas, perfil: &str) -> Res<Receta> {
    let p = perfiles::leer(r, perfil)?;
    let activos: Vec<_> = mods::listar(&perfiles::carpeta(r, perfil)?)?.into_iter().filter(|m| m.activo).collect();
    let (con, sin): (Vec<_>, Vec<_>) = activos.into_iter().partition(|m| m.origen.is_some());
    let mut faltan: Vec<String> = sin.into_iter().map(|m| m.ficha.nombre).collect();
    let mut puestas = |c| -> Res<Vec<String>> {
        let mut v = vec![];
        for x in contenido::listar(r, perfil, c, "")?.piezas.into_iter().filter(|x| x.activo) {
            match x.origen {
                Some(o) => v.push(o.version),
                None => faltan.push(x.nombre),
            }
        }
        Ok(v)
    };
    let (texturas, shaders) = (puestas(Clase::Recurso)?, puestas(Clase::Shader)?);
    Ok(Receta {
        nombre: p.nombre,
        mc: p.mc,
        loader: p.loader,
        loader_version: p.loader_version,
        mods: con.into_iter().filter_map(|m| m.origen).map(|o| o.version).collect(),
        texturas,
        shader: shaders.into_iter().next(),
        faltan,
    })
}

pub fn enlazar(x: &Receta) -> Res<String> {
    let mut b = vec![LOADERS.iter().position(|l| *l == x.loader).unwrap_or(0) as u8];
    let texto = |b: &mut Vec<u8>, s: &str| {
        let s: String = s.chars().take(60).collect();
        b.push(s.len() as u8);
        b.extend(s.as_bytes());
    };
    texto(&mut b, &x.nombre);
    texto(&mut b, &x.mc);
    texto(&mut b, &x.loader_version);
    for lista in [&x.mods[..], &x.texturas, x.shader.as_slice()] {
        b.extend((lista.len() as u16).to_be_bytes());
        for m in lista {
            b.extend(&achicar(m)?.to_be_bytes()[2..]);
        }
    }
    let faltan = &x.faltan[..x.faltan.len().min(40)];
    b.push(faltan.len() as u8);
    faltan.iter().for_each(|f| texto(&mut b, f));
    // Discord y WhatsApp a veces cortan un enlace largo: así se nota en vez de instalar la mitad.
    let control = Sha1::digest(&b);
    b.extend(&control[..4]);
    Ok(format!("{PAGINA}{MARCA}{}", URL_SAFE_NO_PAD.encode(b)))
}

/// El mismo enlace en mensajes que Discord deja mandar gratis. Vacío si entra en uno.
pub fn partir(enlace: &str) -> Vec<String> {
    let Some((_, codigo)) = enlace.split_once(MARCA).filter(|_| enlace.len() > 2000) else { return vec![] };
    let partes: Vec<&str> = codigo.as_bytes().chunks(PARTE).filter_map(|p| std::str::from_utf8(p).ok()).collect();
    let n = partes.len();
    // Entre comillas de código: suelto, Discord toma los guiones bajos como cursiva y se los come.
    partes.iter().enumerate().map(|(i, p)| format!("`Knokim {}/{n} {p}`", i + 1)).collect()
}

const fn de_codigo(c: char) -> bool {
    c.is_ascii_alphanumeric() || c == '-' || c == '_'
}

/// Las partes pueden venir en cualquier orden, con los nombres y las horas del chat en el medio.
fn juntar(texto: &str) -> Res<Option<String>> {
    let mut partes = std::collections::BTreeMap::new();
    let mut total = 0;
    for x in texto.split("Knokim ").skip(1) {
        let Some((cual, resto)) = x.split_once(' ') else { continue };
        let Some((i, n)) = cual.split_once('/').and_then(|(i, n)| Some((i.parse::<usize>().ok()?, n.parse::<usize>().ok()?))) else { continue };
        if i == 0 || i > n || (total != 0 && n != total) {
            return Err(Falla::nueva("enlace_roto"));
        }
        total = n;
        partes.insert(i, resto.chars().take_while(|c| de_codigo(*c)).collect::<String>());
    }
    if total == 0 {
        return Ok(None);
    }
    if partes.len() < total {
        return Err(Falla::nueva("enlace_incompleto").con("hay", partes.len()).con("n", total));
    }
    Ok(Some(partes.into_values().collect()))
}

pub fn leer(texto: &str) -> Res<Receta> {
    let malo = || Falla::nueva("enlace_roto");
    let codigo: String = match texto.split_once(MARCA) {
        Some((_, c)) => c.chars().take_while(|c| de_codigo(*c)).collect(),
        None => juntar(texto)?.ok_or_else(malo)?,
    };
    let b = URL_SAFE_NO_PAD.decode(codigo).map_err(|_| malo())?;
    let (cuerpo, control) = b.split_at_checked(b.len().saturating_sub(4)).ok_or_else(malo)?;
    if cuerpo.is_empty() || Sha1::digest(cuerpo)[..4] != *control {
        return Err(malo());
    }
    let mut resto = cuerpo;
    let mut tomar = |n: usize| -> Res<&[u8]> {
        let (a, z) = resto.split_at_checked(n).ok_or_else(malo)?;
        resto = z;
        Ok(a)
    };
    let loader = *LOADERS.get(tomar(1)?[0] as usize).ok_or_else(malo)?;
    macro_rules! cadena {
        () => {{
            let n = tomar(1)?[0] as usize;
            String::from_utf8(tomar(n)?.to_vec()).map_err(|_| malo())?
        }};
    }
    let (nombre, mc, loader_version) = (cadena!(), cadena!(), cadena!());
    let mut listas = [vec![], vec![], vec![]];
    for lista in &mut listas {
        for _ in 0..u16::from_be_bytes(tomar(2)?.try_into().map_err(|_| malo())?) {
            let mut e = [0; 8];
            e[2..].copy_from_slice(tomar(6)?);
            lista.push(agrandar(u64::from_be_bytes(e)));
        }
    }
    let [lista, texturas, shaders] = listas;
    let mut faltan = vec![];
    for _ in 0..tomar(1)?[0] {
        faltan.push(cadena!());
    }
    // Llegó de afuera: estos dos textos terminan en rutas y direcciones.
    if [&mc, &loader_version].iter().any(|s| !s.chars().all(|c| c.is_ascii_alphanumeric() || " .-_+".contains(c))) {
        return Err(malo());
    }
    Ok(Receta { nombre, mc, loader, loader_version, mods: lista, texturas, shader: shaders.into_iter().next(), faltan })
}

/// Los identificadores de Modrinth son 8 letras en base 62: entran en 6 bytes.
fn achicar(id: &str) -> Res<u64> {
    if id.len() != 8 {
        return Err(Falla::nueva("datos_rotos"));
    }
    id.bytes().try_fold(0, |n, c| Ok(n * 62 + LETRAS.iter().position(|l| *l == c).ok_or_else(|| Falla::nueva("datos_rotos"))? as u64))
}

fn agrandar(mut n: u64) -> String {
    let mut s = [b'0'; 8];
    for c in s.iter_mut().rev() {
        *c = LETRAS[(n % 62) as usize];
        n /= 62;
    }
    s.iter().map(|c| *c as char).collect()
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn va_y_vuelve_igual() {
        let x = Receta { nombre: "Ñandú con Create".into(), mc: "1.21.1".into(), loader: Loader::Neoforge, loader_version: "21.1.269".into(), mods: (0..124u64).map(|i| agrandar(i * 987_654_321_123 % 218_340_105_584_896)).collect(), texturas: vec!["AABBCCDD".into(), "00000001".into()], shader: Some("zzzzzzz9".into()), faltan: vec!["Raro".into()] };
        let e = enlazar(&x).unwrap();
        assert!(e.len() < 1150, "{}", e.len());
        assert_eq!(leer(&format!("mirá: <{e}> dale")).unwrap(), x);
        assert_eq!(leer(&e[..e.len() - 6]).unwrap_err().codigo, "enlace_roto");
        assert!(leer("hola").is_err());
        assert!(partir(&e).is_empty());
    }

    #[test]
    fn partido_para_discord() {
        let x = Receta { nombre: "Grande".into(), mc: "1.21.1".into(), loader: Loader::Fabric, loader_version: "0.16.9".into(), mods: (0..600u64).map(|i| agrandar(i * 363_900_175_974_827 % 218_340_105_584_896)).collect(), texturas: vec![], shader: None, faltan: vec![] };
        let p = partir(&enlazar(&x).unwrap());
        assert_eq!(p.len(), 3);
        assert!(p.iter().all(|m| m.len() <= 2000));
        // Así queda al copiar del chat: sin las comillas, con nombres y horas, y acá además desordenado.
        let chat = [1, 0, 2].map(|i: usize| format!("fabri — hoy a las 15:0{i}\n{}\n", p[i].trim_matches('`'))).concat();
        assert_eq!(leer(&chat).unwrap(), x);
        assert_eq!(leer(&p[..2].concat()).unwrap_err().codigo, "enlace_incompleto");
    }
}
