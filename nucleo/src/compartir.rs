//! Un perfil entero en un enlace: versión, loader y qué versión exacta de cada mod. No pasa por ningún servidor.
use crate::{Falla, Res, loaders::Loader, mods, perfiles, rutas::Rutas};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::Serialize;
use sha1::{Digest, Sha1};

const MARCA: &str = "#k1.";
const LETRAS: &[u8; 62] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LOADERS: [Loader; 5] = [Loader::Vanilla, Loader::Fabric, Loader::Quilt, Loader::Forge, Loader::Neoforge];
/// La página todavía no existe: hasta que se publique, el enlace se pega en Knokim.
const PAGINA: &str = match option_env!("KNOKIM_ENLACES") {
    Some(p) => p,
    None => "knokim://perfil",
};

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Receta {
    pub nombre: String,
    pub mc: String,
    pub loader: Loader,
    pub loader_version: String,
    pub mods: Vec<String>,
    /// Mods que no están en Modrinth: se nombran para que la otra persona sepa qué le falta.
    pub faltan: Vec<String>,
}

pub fn receta(r: &Rutas, perfil: &str) -> Res<Receta> {
    let p = perfiles::leer(r, perfil)?;
    let activos: Vec<_> = mods::listar(&perfiles::carpeta(r, perfil)?)?.into_iter().filter(|m| m.activo).collect();
    let (con, sin): (Vec<_>, Vec<_>) = activos.into_iter().partition(|m| m.origen.is_some());
    Ok(Receta {
        nombre: p.nombre,
        mc: p.mc,
        loader: p.loader,
        loader_version: p.loader_version,
        mods: con.into_iter().filter_map(|m| m.origen).map(|o| o.version).collect(),
        faltan: sin.into_iter().map(|m| m.ficha.nombre).collect(),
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
    b.extend((x.mods.len() as u16).to_be_bytes());
    for m in &x.mods {
        b.extend(&achicar(m)?.to_be_bytes()[2..]);
    }
    let faltan = &x.faltan[..x.faltan.len().min(40)];
    b.push(faltan.len() as u8);
    faltan.iter().for_each(|f| texto(&mut b, f));
    // Discord y WhatsApp a veces cortan un enlace largo: así se nota en vez de instalar la mitad.
    let control = Sha1::digest(&b);
    b.extend(&control[..4]);
    Ok(format!("{PAGINA}{MARCA}{}", URL_SAFE_NO_PAD.encode(b)))
}

pub fn leer(texto: &str) -> Res<Receta> {
    let malo = || Falla::nueva("enlace_roto");
    let (_, codigo) = texto.trim().split_once(MARCA).ok_or_else(malo)?;
    let codigo: String = codigo.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').collect();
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
    let n = u16::from_be_bytes(tomar(2)?.try_into().map_err(|_| malo())?);
    let mut lista = vec![];
    for _ in 0..n {
        let mut e = [0; 8];
        e[2..].copy_from_slice(tomar(6)?);
        lista.push(agrandar(u64::from_be_bytes(e)));
    }
    let mut faltan = vec![];
    for _ in 0..tomar(1)?[0] {
        faltan.push(cadena!());
    }
    // Llegó de afuera: estos dos textos terminan en rutas y direcciones.
    if [&mc, &loader_version].iter().any(|s| !s.chars().all(|c| c.is_ascii_alphanumeric() || " .-_+".contains(c))) {
        return Err(malo());
    }
    Ok(Receta { nombre, mc, loader, loader_version, mods: lista, faltan })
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
        let x = Receta { nombre: "Ñandú con Create".into(), mc: "1.21.1".into(), loader: Loader::Neoforge, loader_version: "21.1.269".into(), mods: (0..124u64).map(|i| agrandar(i * 987_654_321_123 % 218_340_105_584_896)).collect(), faltan: vec!["Raro".into()] };
        let e = enlazar(&x).unwrap();
        assert!(e.len() < 1100, "{}", e.len());
        assert_eq!(leer(&format!("mirá: <{e}> dale")).unwrap(), x);
        assert_eq!(leer(&e[..e.len() - 6]).unwrap_err().codigo, "enlace_roto");
        assert!(leer("hola").is_err());
    }
}
