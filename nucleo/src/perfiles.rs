use crate::{
    Falla, Res,
    descargas::{Avance, Descargador},
    java,
    juego::{self, Abierto, Entrada, Pedido, Sesion, Ventana},
    loaders::{self, Loader},
    rutas::{Rutas, dentro, escribir},
    versiones,
};
use serde::{Deserialize, Serialize};
use std::{
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Perfil {
    pub id: String,
    pub nombre: String,
    pub mc: String,
    pub loader: Loader,
    #[serde(default)]
    pub loader_version: String,
    /// `bloque/tnt`, `foto`, `loader` o `propio/<cuándo>`. Vacío elige la interfaz.
    #[serde(default)]
    pub icono: String,
    #[serde(default)]
    pub memoria_mb: Option<u32>,
    /// Lo que se le agregó a la automática porque no alcanzó.
    #[serde(default)]
    pub memoria_sumada: u32,
    #[serde(default)]
    pub java_extra: Vec<String>,
    pub creado: u64,
    #[serde(default)]
    pub jugado: Option<u64>,
    #[serde(default)]
    pub segundos: u64,
}

pub fn ahora() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs()
}

pub fn carpeta(r: &Rutas, id: &str) -> Res<PathBuf> {
    let sano = !id.is_empty() && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-');
    if sano { dentro(&r.perfiles(), id) } else { Err(Falla::nueva("ruta_peligrosa")) }
}

/// Lo que ve Minecraft: mundos, mods y configuración.
pub fn carpeta_juego(r: &Rutas, id: &str) -> Res<PathBuf> {
    Ok(carpeta(r, id)?.join("juego"))
}

pub fn leer(r: &Rutas, id: &str) -> Res<Perfil> {
    let b = std::fs::read(carpeta(r, id)?.join("perfil.json")).map_err(|e| Falla::nueva("sin_perfil").por(e))?;
    Ok(serde_json::from_slice(&b)?)
}

pub fn guardar(r: &Rutas, p: &Perfil) -> Res<()> {
    escribir(&carpeta(r, &p.id)?.join("perfil.json"), &serde_json::to_vec_pretty(p)?)
}

/// Lo último jugado va primero. Un perfil roto no esconde a los demás.
pub fn todos(r: &Rutas) -> Res<Vec<Perfil>> {
    let Ok(lista) = std::fs::read_dir(r.perfiles()) else { return Ok(vec![]) };
    let mut v: Vec<_> = lista.flatten().filter_map(|e| leer(r, &e.file_name().to_string_lossy()).ok()).collect();
    v.sort_by_key(|p| std::cmp::Reverse(p.jugado.unwrap_or(p.creado)));
    Ok(v)
}

pub fn crear(r: &Rutas, nombre: &str, mc: &str, loader: Loader, loader_version: &str) -> Res<Perfil> {
    let nombre = nombre.trim();
    if nombre.is_empty() || nombre.chars().count() > 60 {
        return Err(Falla::nueva("nombre_invalido"));
    }
    let base: String = nombre
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' => 'a',
            'é' => 'e',
            'í' => 'i',
            'ó' => 'o',
            'ú' | 'ü' => 'u',
            'ñ' => 'n',
            c if c.is_ascii_alphanumeric() => c,
            _ => '-',
        })
        .collect();
    let base = base.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-");
    // Windows reserva nombres como `con` o `nul`: con el prefijo no chocan.
    let base = format!("p-{}", if base.is_empty() { "perfil" } else { &base });
    let mut id = base.clone();
    let mut n = 2;
    while carpeta(r, &id)?.exists() {
        id = format!("{base}-{n}");
        n += 1;
    }
    let p = Perfil {
        id,
        nombre: nombre.into(),
        mc: mc.into(),
        loader,
        loader_version: loader_version.into(),
        icono: String::new(),
        memoria_mb: None,
        memoria_sumada: 0,
        java_extra: vec![],
        creado: ahora(),
        jugado: None,
        segundos: 0,
    };
    std::fs::create_dir_all(carpeta_juego(r, &p.id)?.join("mods"))?;
    guardar(r, &p)?;
    Ok(p)
}

pub fn duplicar(r: &Rutas, id: &str, nombre: &str) -> Res<Perfil> {
    let viejo = leer(r, id)?;
    let mut nuevo = crear(r, nombre, &viejo.mc, viejo.loader, &viejo.loader_version)?;
    nuevo.memoria_mb = viejo.memoria_mb;
    nuevo.memoria_sumada = viejo.memoria_sumada;
    nuevo.java_extra = viejo.java_extra;
    nuevo.icono = viejo.icono;
    guardar(r, &nuevo)?;
    copiar(&carpeta_juego(r, id)?, &carpeta_juego(r, &nuevo.id)?)?;
    for n in ["mods.json", "contenido.json", "icono.png"] {
        let indice = carpeta(r, id)?.join(n);
        if indice.exists() {
            std::fs::copy(indice, carpeta(r, &nuevo.id)?.join(n))?;
        }
    }
    Ok(nuevo)
}

/// Va a la papelera de Windows, no se borra para siempre: adentro hay mundos.
pub fn borrar(r: &Rutas, id: &str) -> Res<()> {
    let c = carpeta(r, id)?;
    leer(r, id)?;
    trash::delete(c).map_err(|e| Falla::nueva("no_se_borro").por(e))
}

/// Copia real, sin enlaces: un cambio en la copia nunca toca el original.
pub fn copiar(de: &Path, a: &Path) -> Res<()> {
    std::fs::create_dir_all(a)?;
    for e in std::fs::read_dir(de)? {
        let e = e?;
        let t = e.file_type()?;
        let destino = a.join(e.file_name());
        if t.is_dir() {
            copiar(&e.path(), &destino)?;
        } else if t.is_file() && e.file_name() != "session.lock" {
            std::fs::copy(e.path(), destino)?;
        }
    }
    Ok(())
}

pub async fn loader_sugerido(d: &Descargador, loader: Loader, mc: &str) -> Res<String> {
    let o = loaders::opciones(d, loader, mc).await?;
    o.iter().find(|x| x.estable).or(o.first()).map(|v| v.version.clone()).ok_or_else(|| Falla::nueva("sin_loader").con("version", mc))
}

pub async fn preparar(d: &Descargador, r: &Rutas, p: &mut Perfil, avance: &Avance) -> Res<(versiones::Preparada, PathBuf)> {
    if p.loader != Loader::Vanilla && p.loader_version.is_empty() {
        p.loader_version = loader_sugerido(d, p.loader, &p.mc).await?;
        guardar(r, p)?;
    }
    let id = loaders::instalar(d, r, p.loader, &p.mc, &p.loader_version, avance).await?;
    let lista = versiones::preparar(d, r, &id, avance).await?;
    let j = java::preparar(d, r, lista.version.java_version.as_ref(), avance).await?;
    Ok((lista, j))
}

/// Lo que vale para todos los perfiles, salvo el que tenga lo suyo.
#[derive(Debug, Clone, Default)]
pub struct General {
    pub memoria_mb: u32,
    pub java_extra: Vec<String>,
    pub ventana: Ventana,
}

pub async fn abrir(d: &Descargador, r: &Rutas, id: &str, sesion: &Sesion, general: &General, entrada: Entrada, avance: &Avance) -> Res<Abierto> {
    let mut p = leer(r, id)?;
    let (lista, j) = preparar(d, r, &mut p, avance).await?;
    avance.seguir()?;
    avance.etapa("abriendo", "");
    let carpeta = carpeta_juego(r, id)?;
    let abierto = juego::abrir(
        &lista,
        &Pedido { java: &j, carpeta: &carpeta, sesion, memoria_mb: p.memoria_mb.unwrap_or(general.memoria_mb), entrada, java_extra: if p.java_extra.is_empty() { &general.java_extra } else { &p.java_extra }, ventana: general.ventana },
    )?;
    p.jugado = Some(ahora());
    guardar(r, &p)?;
    Ok(abierto)
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn crea_duplica_y_no_pisa() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let a = crear(&r, "Ñandú!", "1.21.1", Loader::Fabric, "").unwrap();
        let b = crear(&r, "ñandu", "1.21.1", Loader::Vanilla, "").unwrap();
        assert_eq!((a.id.as_str(), b.id.as_str()), ("p-nandu", "p-nandu-2"));
        std::fs::write(carpeta_juego(&r, &a.id).unwrap().join("options.txt"), "x").unwrap();
        let c = duplicar(&r, &a.id, "Copia").unwrap();
        assert!(carpeta_juego(&r, &c.id).unwrap().join("options.txt").exists());
        assert_eq!(todos(&r).unwrap().len(), 3);
        assert!(leer(&r, "../x").is_err());
        assert!(crear(&r, "  ", "1", Loader::Vanilla, "").is_err());
    }
}
