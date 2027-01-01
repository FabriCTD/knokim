use crate::{Falla, Res, rutas::escribir};
use fastnbt::Value;
use serde::Serialize;
use std::{
    collections::HashMap,
    path::Path,
    time::{Duration, Instant},
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    time::timeout,
};

type Tabla = HashMap<String, Value>;

#[derive(Debug, Clone, Serialize)]
pub struct Servidor {
    pub nombre: String,
    pub direccion: String,
    /// PNG en base64, como lo guarda Minecraft.
    pub icono: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Estado {
    pub gente: i64,
    pub tope: i64,
    pub version: String,
    pub ping_ms: u64,
    pub icono: String,
}

fn leer_tabla(juego: &Path) -> Res<Tabla> {
    let b = match std::fs::read(juego.join("servers.dat")) {
        Ok(b) => b,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Tabla::new()),
        Err(e) => return Err(e.into()),
    };
    fastnbt::from_bytes(&b).map_err(|e| Falla::nueva("servidores_rotos").por(e))
}

pub fn listar(juego: &Path) -> Res<Vec<Servidor>> {
    let t = leer_tabla(juego)?;
    let Some(Value::List(l)) = t.get("servers") else { return Ok(vec![]) };
    let texto = |t: &Tabla, k: &str| if let Some(Value::String(s)) = t.get(k) { s.clone() } else { String::new() };
    Ok(l.iter()
        .filter_map(|v| if let Value::Compound(c) = v { Some(c) } else { None })
        .filter(|c| numero_byte(c.get("hidden")) == 0)
        .map(|c| Servidor { nombre: sin_colores(&texto(c, "name")), direccion: texto(c, "ip"), icono: texto(c, "icon") })
        .collect())
}

fn numero_byte(v: Option<&Value>) -> i8 {
    if let Some(Value::Byte(b)) = v { *b } else { 0 }
}

pub fn sin_colores(s: &str) -> String {
    let mut c = s.chars();
    let mut sale = String::new();
    while let Some(x) = c.next() {
        if x == '§' {
            c.next();
        } else {
            sale.push(x);
        }
    }
    sale
}

pub fn agregar(juego: &Path, nombre: &str, direccion: &str) -> Res<()> {
    let (host, puerto) = partir(direccion)?;
    let direccion = if puerto == PUERTO { host } else { format!("{host}:{puerto}") };
    let nombre = nombre.trim();
    let mut t = leer_tabla(juego)?;
    let nuevo = Value::Compound(Tabla::from([
        ("name".into(), Value::String(if nombre.is_empty() { direccion.clone() } else { nombre.chars().take(60).collect() })),
        ("ip".into(), Value::String(direccion)),
    ]));
    match t.entry("servers".into()).or_insert_with(|| Value::List(vec![])) {
        Value::List(l) => l.push(nuevo),
        _ => return Err(Falla::nueva("servidores_rotos")),
    }
    guardar(juego, &t)
}

pub fn quitar(juego: &Path, direccion: &str) -> Res<()> {
    let mut t = leer_tabla(juego)?;
    if let Some(Value::List(l)) = t.get_mut("servers") {
        l.retain(|v| !matches!(v, Value::Compound(c) if matches!(c.get("ip"), Some(Value::String(s)) if s == direccion)));
    }
    guardar(juego, &t)
}

fn guardar(juego: &Path, t: &Tabla) -> Res<()> {
    let b = fastnbt::to_bytes(t).map_err(|e| Falla::nueva("servidores_rotos").por(e))?;
    escribir(&juego.join("servers.dat"), &b)
}

const PUERTO: u16 = 25565;

fn partir(d: &str) -> Res<(String, u16)> {
    let mala = || Falla::nueva("direccion_invalida").con("direccion", d);
    let d = d.trim();
    let (h, p) = match d.rsplit_once(':') {
        Some((h, p)) => (h, p.parse().map_err(|_| mala())?),
        None => (d, PUERTO),
    };
    let sano = !h.is_empty() && h.len() < 254 && h.split('.').all(|x| !x.is_empty() && x.chars().all(|c| c.is_alphanumeric() || c == '-' || c == '_'));
    if sano { Ok((h.to_owned(), p)) } else { Err(mala()) }
}

pub async fn consultar(direccion: &str) -> Res<Estado> {
    let (v, ping_ms) = interrogar(direccion, -1).await?;
    Ok(Estado {
        gente: v["players"]["online"].as_i64().unwrap_or(0),
        tope: v["players"]["max"].as_i64().unwrap_or(0),
        version: sin_colores(v["version"]["name"].as_str().unwrap_or_default()),
        ping_ms,
        icono: v["favicon"].as_str().and_then(|f| f.strip_prefix("data:image/png;base64,")).unwrap_or_default().replace('\n', ""),
    })
}

/// La respuesta entera y el ping. Con el protocolo propio, un servidor que acepta varias versiones contesta con esa.
pub(crate) async fn interrogar(direccion: &str, protocolo: i64) -> Res<(serde_json::Value, u64)> {
    let (host, puerto) = partir(direccion)?;
    timeout(Duration::from_secs(5), preguntar(host, puerto, protocolo as i32)).await.map_err(|_| Falla::nueva("servidor_apagado"))?
}

async fn preguntar(host: String, puerto: u16, protocolo: i32) -> Res<(serde_json::Value, u64)> {
    let apagado = |e: std::io::Error| Falla::nueva("servidor_apagado").por(e);
    let (destino, puerto) = if puerto == PUERTO { srv(&host).await.unwrap_or((host.clone(), puerto)) } else { (host.clone(), puerto) };
    let mut s = TcpStream::connect((destino.as_str(), puerto)).await.map_err(apagado)?;
    let mut cuerpo = vec![0x00];
    varint(&mut cuerpo, protocolo);
    varint(&mut cuerpo, host.len() as i32);
    cuerpo.extend(host.as_bytes());
    cuerpo.extend(puerto.to_be_bytes());
    varint(&mut cuerpo, 1);
    let mut b = vec![];
    varint(&mut b, cuerpo.len() as i32);
    b.extend(cuerpo);
    b.extend([1, 0]);
    s.write_all(&b).await.map_err(apagado)?;
    leer_varint(&mut s).await?;
    leer_varint(&mut s).await?;
    let largo = leer_varint(&mut s).await?;
    if !(2..=1 << 20).contains(&largo) {
        return Err(Falla::nueva("servidor_apagado"));
    }
    let mut j = vec![0; largo as usize];
    s.read_exact(&mut j).await.map_err(apagado)?;
    let v: serde_json::Value = serde_json::from_slice(&j)?;
    let t = Instant::now();
    s.write_all(&[9, 1, 0, 0, 0, 0, 0, 0, 0, 0]).await.map_err(apagado)?;
    let mut vuelta = [0; 10];
    s.read_exact(&mut vuelta).await.map_err(apagado)?;
    Ok((v, t.elapsed().as_millis() as u64))
}

async fn srv(host: &str) -> Option<(String, u16)> {
    use hickory_resolver::proto::rr::RData;
    let r = hickory_resolver::TokioResolver::builder_tokio().ok()?.build().ok()?;
    let l = r.srv_lookup(format!("_minecraft._tcp.{host}.")).await.ok()?;
    l.answers().iter().find_map(|x| if let RData::SRV(s) = &x.data { Some((s.target.to_utf8().trim_end_matches('.').to_owned(), s.port)) } else { None })
}

fn varint(b: &mut Vec<u8>, n: i32) {
    let mut n = n as u32;
    loop {
        if n < 0x80 {
            b.push(n as u8);
            return;
        }
        b.push(n as u8 | 0x80);
        n >>= 7;
    }
}

async fn leer_varint(s: &mut TcpStream) -> Res<i32> {
    let mut n = 0u32;
    for i in 0..5 {
        let b = s.read_u8().await.map_err(|e| Falla::nueva("servidor_apagado").por(e))?;
        n |= u32::from(b & 0x7f) << (7 * i);
        if b & 0x80 == 0 {
            return Ok(n as i32);
        }
    }
    Err(Falla::nueva("servidor_apagado"))
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn agrega_y_quita_sin_perder_los_otros() {
        let t = tempfile::tempdir().unwrap();
        agregar(t.path(), "Uno", "mc.uno.com").unwrap();
        agregar(t.path(), "", "10.0.0.5:25570").unwrap();
        let l = listar(t.path()).unwrap();
        assert_eq!((l[0].nombre.as_str(), l[1].direccion.as_str()), ("Uno", "10.0.0.5:25570"));
        quitar(t.path(), "mc.uno.com").unwrap();
        assert_eq!(listar(t.path()).unwrap().len(), 1);
        assert!(agregar(t.path(), "x", "https://a/b").is_err());
    }
}
