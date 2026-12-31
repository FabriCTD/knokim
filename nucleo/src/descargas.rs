use crate::{Falla, Res, rutas};
use futures_util::{StreamExt, TryStreamExt, stream};
use serde::{Serialize, de::DeserializeOwned};
use sha1::{Digest, Sha1};
use sha2::Sha512;
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU64, Ordering::Relaxed},
    },
    time::Duration,
};
use tokio::io::AsyncWriteExt;

const JUNTAS: usize = 16;
const INTENTOS: u32 = 5;

#[derive(Debug, Clone, Default)]
pub struct Archivo {
    pub url: String,
    pub destino: PathBuf,
    pub sha1: Option<String>,
    pub sha512: Option<String>,
    pub tam: Option<u64>,
}

/// Lo que va mostrando la interfaz. Se puede leer desde cualquier hilo.
#[derive(Debug, Default)]
pub struct Avance {
    etapa: Mutex<(&'static str, String)>,
    hechos: AtomicU64,
    total: AtomicU64,
    esperando: AtomicBool,
    cancelado: AtomicBool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Foto {
    pub etapa: &'static str,
    pub detalle: String,
    pub hechos: u64,
    pub total: u64,
    pub esperando: bool,
}

impl Avance {
    pub fn etapa(&self, nombre: &'static str, detalle: impl Into<String>) {
        *self.etapa.lock().unwrap() = (nombre, detalle.into());
        self.hechos.store(0, Relaxed);
        self.total.store(0, Relaxed);
    }

    /// Cambia el texto y deja la barra donde iba.
    pub fn etapa_sin_borrar(&self, nombre: &'static str, detalle: &str) {
        *self.etapa.lock().unwrap() = (nombre, detalle.into());
    }

    pub fn cancelar(&self) {
        self.cancelado.store(true, Relaxed);
    }

    pub fn seguir(&self) -> Res<()> {
        if self.cancelado.load(Relaxed) { Err(Falla::nueva("cancelado")) } else { Ok(()) }
    }

    pub fn esperar_bytes(&self, n: u64) {
        self.total.fetch_add(n, Relaxed);
    }

    pub fn sumar(&self, n: u64) {
        self.hechos.fetch_add(n, Relaxed);
    }

    pub fn foto(&self) -> Foto {
        let (etapa, detalle) = self.etapa.lock().unwrap().clone();
        Foto { etapa, detalle, hechos: self.hechos.load(Relaxed), total: self.total.load(Relaxed), esperando: self.esperando.load(Relaxed) }
    }
}

pub struct Descargador {
    pub cliente: reqwest::Client,
    candados: Mutex<HashMap<PathBuf, Arc<tokio::sync::Mutex<()>>>>,
}

impl Descargador {
    pub fn nuevo() -> Res<Self> {
        let cliente = reqwest::Client::builder()
            .user_agent(concat!("Knokim/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(10))
            .read_timeout(Duration::from_secs(20))
            .build()?;
        Ok(Self { cliente, candados: Mutex::default() })
    }

    pub async fn json<T: DeserializeOwned>(&self, url: &str) -> Res<T> {
        Ok(serde_json::from_slice(&self.bytes(url).await?)?)
    }

    pub async fn bytes(&self, url: &str) -> Res<Vec<u8>> {
        let mut intento = 0;
        loop {
            let r = async { self.cliente.get(url).send().await?.error_for_status()?.bytes().await }.await;
            match r {
                Ok(b) => return Ok(b.to_vec()),
                Err(e) if e.status().is_some_and(|s| s.is_client_error() && s != 429) => return Err(Falla::nueva("no_existe").por(e.without_url())),
                Err(e) => {
                    intento += 1;
                    if intento >= 3 {
                        return Err(e.into());
                    }
                    tokio::time::sleep(Duration::from_millis(400 << intento)).await;
                }
            }
        }
    }

    /// Usa la copia guardada si no hay internet.
    pub async fn json_guardado<T: DeserializeOwned>(&self, url: &str, copia: &Path) -> Res<T> {
        match self.bytes(url).await {
            Ok(b) => {
                let v = serde_json::from_slice(&b)?;
                rutas::escribir(copia, &b)?;
                Ok(v)
            }
            Err(e) => match std::fs::read(copia) {
                Ok(b) => Ok(serde_json::from_slice(&b)?),
                Err(_) => Err(e),
            },
        }
    }

    pub async fn todos(&self, archivos: Vec<Archivo>, avance: &Avance) -> Res<()> {
        let faltan: Vec<_> = tokio::task::spawn_blocking(move || archivos.into_iter().filter(|a| !parece_estar(a)).collect())
            .await
            .map_err(|e| Falla::nueva("interno").por(e))?;
        avance.total.fetch_add(faltan.iter().map(|a: &Archivo| a.tam.unwrap_or(0)).sum(), Relaxed);
        stream::iter(faltan.into_iter().map(Ok))
            .try_for_each_concurrent(JUNTAS, |a| async move { self.uno(&a, avance).await })
            .await
    }

    pub async fn uno(&self, a: &Archivo, avance: &Avance) -> Res<()> {
        // Un archivo lo escribe una sola descarga, aunque lo pidan varios perfiles a la vez.
        let candado = self.candados.lock().unwrap().entry(a.destino.clone()).or_default().clone();
        let _turno = candado.lock().await;
        if comprobar(a).await? {
            avance.hechos.fetch_add(a.tam.unwrap_or(0), Relaxed);
            return Ok(());
        }
        if let Some(p) = a.destino.parent() {
            tokio::fs::create_dir_all(p).await?;
        }
        let mut intento = 0;
        loop {
            avance.seguir()?;
            let antes = avance.hechos.load(Relaxed);
            match self.bajar(a, avance).await {
                Ok(()) => {
                    avance.esperando.store(false, Relaxed);
                    return Ok(());
                }
                Err(e) if matches!(e.codigo, "sin_internet" | "servidor" | "no_coincide") => {
                    if e.codigo == "sin_internet" {
                        avance.esperando.store(true, Relaxed);
                    }
                    // Si avanzó algo, el corte no cuenta como intento perdido.
                    intento = if avance.hechos.load(Relaxed) > antes && e.codigo != "no_coincide" { 1 } else { intento + 1 };
                    if intento >= INTENTOS {
                        return Err(e.con("archivo", nombre(&a.destino)));
                    }
                    tokio::time::sleep(Duration::from_millis(500 << intento)).await;
                }
                Err(e) => return Err(e.con("archivo", nombre(&a.destino))),
            }
        }
    }

    async fn bajar(&self, a: &Archivo, avance: &Avance) -> Res<()> {
        let mut parte = a.destino.clone().into_os_string();
        parte.push(".parte");
        let parte = PathBuf::from(parte);
        let mut tengo = tokio::fs::metadata(&parte).await.map(|m| m.len()).unwrap_or(0);
        if tengo > 0 && a.tam.is_some_and(|t| tengo >= t) {
            tokio::fs::remove_file(&parte).await?;
            tengo = 0;
        }
        let mut pedido = self.cliente.get(&a.url);
        if tengo > 0 {
            pedido = pedido.header("Range", format!("bytes={tengo}-"));
        }
        let r = pedido.send().await?;
        if r.status() == 416 {
            tokio::fs::remove_file(&parte).await?;
            return Err(Falla::nueva("servidor"));
        }
        if r.status().is_client_error() && r.status() != 429 {
            return Err(Falla::nueva("no_existe").por(r.status()));
        }
        let r = r.error_for_status()?;
        let sigue = r.status() == 206;
        let mut f = tokio::fs::OpenOptions::new().create(true).write(true).append(sigue).truncate(!sigue).open(&parte).await?;
        if sigue {
            avance.hechos.fetch_add(tengo, Relaxed);
        }
        let mut sumado = if sigue { tengo } else { 0 };
        let mut flujo = r.bytes_stream();
        let resultado: Res<()> = async {
            while let Some(trozo) = flujo.next().await {
                avance.seguir()?;
                let trozo = trozo.map_err(|e| Falla::nueva("sin_internet").por(e.without_url()))?;
                f.write_all(&trozo).await?;
                sumado += trozo.len() as u64;
                avance.hechos.fetch_add(trozo.len() as u64, Relaxed);
            }
            f.sync_all().await?;
            Ok(())
        }
        .await;
        drop(f);
        if let Err(e) = resultado {
            avance.hechos.fetch_sub(sumado, Relaxed);
            return Err(e);
        }
        let revisado = Archivo { destino: parte.clone(), ..a.clone() };
        if !comprobar(&revisado).await? {
            avance.hechos.fetch_sub(sumado, Relaxed);
            tokio::fs::remove_file(&parte).await?;
            return Err(Falla::nueva("no_coincide"));
        }
        tokio::fs::rename(&parte, &a.destino).await?;
        Ok(())
    }
}

fn nombre(p: &Path) -> String {
    p.file_name().unwrap_or_default().to_string_lossy().into_owned()
}

/// Revisión rápida para abrir el juego sin leer gigas: cada archivo ya se verificó al bajarlo.
fn parece_estar(a: &Archivo) -> bool {
    std::fs::metadata(&a.destino).is_ok_and(|m| a.tam.is_none_or(|t| t == m.len()))
}

async fn comprobar(a: &Archivo) -> Res<bool> {
    let a = a.clone();
    tokio::task::spawn_blocking(move || {
        if !parece_estar(&a) {
            return Ok(false);
        }
        if let Some(h) = &a.sha512 {
            return Ok(resumen::<Sha512>(&a.destino)?.eq_ignore_ascii_case(h));
        }
        if let Some(h) = &a.sha1 {
            return Ok(resumen::<Sha1>(&a.destino)?.eq_ignore_ascii_case(h));
        }
        Ok(true)
    })
    .await
    .map_err(|e| Falla::nueva("interno").por(e))?
}

pub fn resumen<D: Digest>(ruta: &Path) -> Res<String> {
    use std::io::Read;
    let mut f = std::fs::File::open(ruta)?;
    let mut d = D::new();
    let mut b = vec![0u8; 1 << 16];
    loop {
        let n = f.read(&mut b)?;
        if n == 0 {
            return Ok(hex::encode(d.finalize()));
        }
        d.update(&b[..n]);
    }
}
