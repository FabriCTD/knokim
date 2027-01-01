//! Una partida: preparar, abrir, dormir o cerrar la ventana, y volver cuando termina el juego.
use crate::{Knokim, ventana};
use knokim_nucleo::{
    Falla, Res,
    descargas::Avance,
    juego::{self, Entrada, Ventana},
    perfiles::{self, General}, rendimiento,
};
use serde_json::json;
use std::{sync::Arc, time::{Duration, Instant}};
use tauri::{AppHandle, Emitter, Manager};

pub struct Partida {
    pub perfil: String,
    pub avance: Arc<Avance>,
    pub abierta: bool,
}

pub fn empezar(app: AppHandle, perfil: String, tipo: &str, valor: String) -> Res<()> {
    let k = app.state::<Knokim>().inner().clone();
    let entrada = match tipo {
        "mundo" => Entrada::Mundo(valor),
        "servidor" => Entrada::Servidor(valor),
        _ => Entrada::Menu,
    };
    let avance = Arc::new(Avance::default());
    {
        let mut p = k.partida.lock().unwrap();
        if p.is_some() {
            return Err(Falla::nueva("ya_hay_partida"));
        }
        *p = Some(Partida { perfil: perfil.clone(), avance: avance.clone(), abierta: false });
    }
    tauri::async_runtime::spawn(async move {
        let r = correr(&app, &k, &perfil, entrada, &avance).await;
        *k.partida.lock().unwrap() = None;
        ventana::mostrar(&app);
        let aviso = match r {
            Ok(codigo) => json!({ "estado": "cerrado", "perfil": perfil, "codigo": codigo }),
            Err(falla) => json!({ "estado": "fallo", "perfil": perfil, "falla": falla }),
        };
        // La ventana puede estar recién creada y todavía sin escuchar: también queda guardado.
        *k.ultimo_final.lock().unwrap() = Some(aviso.clone());
        let _ = app.emit("juego", aviso);
    });
    Ok(())
}

async fn correr(app: &AppHandle, k: &Knokim, perfil: &str, entrada: Entrada, avance: &Arc<Avance>) -> Res<i32> {
    let reloj = {
        let (app, avance) = (app.clone(), avance.clone());
        tauri::async_runtime::spawn(async move {
            loop {
                let _ = app.emit("avance", avance.foto());
                tokio::time::sleep(Duration::from_millis(80)).await;
            }
        })
    };
    let sesion = match k.cuentas.sesion().await {
        Ok(s) => s,
        Err(e) => {
            reloj.abort();
            return Err(e);
        }
    };
    let cuantos = std::fs::read_dir(perfiles::carpeta_juego(&k.rutas, perfil)?.join("mods")).map_or(0, |l| l.count());
    let general = {
        let c = k.config.lock().unwrap();
        let n = |x: &str| c[x].as_u64().unwrap_or(0) as u32;
        General {
            memoria_mb: c["memoria"].as_f64().map_or_else(|| rendimiento::memoria_sugerida(rendimiento::memoria_total_mb(), cuantos), |g| ((g * 1024.0) as u32).max(512)),
            java_extra: c["javaExtra"].as_str().unwrap_or_default().split_whitespace().filter(|a| a.starts_with('-')).map(String::from).collect(),
            ventana: match c["ventana"].as_str() {
                Some("completa") => Ventana::Completa,
                Some("medida") => Ventana::Medida(n("ancho").clamp(320, 8192), n("alto").clamp(240, 8192)),
                _ => Ventana::Normal,
            },
        }
    };
    let abierto = perfiles::abrir(&k.descargador, &k.rutas, perfil, &sesion, &general, entrada, avance).await;
    let mut g = match abierto {
        Ok(g) => g,
        Err(e) => {
            reloj.abort();
            return Err(e);
        }
    };
    let inicio = Instant::now();
    let pid = g.proceso.id().unwrap_or_default();
    let fin = loop {
        if let Some(s) = g.proceso.try_wait()? {
            break Some(s);
        }
        if avance.seguir().is_err() {
            g.proceso.kill().await?;
            reloj.abort();
            return Err(Falla::nueva("cancelado"));
        }
        if juego::tiene_ventana(pid) {
            juego::firmar_ventanas(pid);
            break None;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    };
    reloj.abort();
    let fin = match fin {
        Some(s) => s,
        None => {
            if let Some(p) = k.partida.lock().unwrap().as_mut() {
                p.abierta = true;
            }
            let _ = app.emit("juego", json!({ "estado": "abierto", "perfil": perfil }));
            // Tiempo para que se vea la salida antes de irse.
            tokio::time::sleep(Duration::from_millis(1600)).await;
            match k.config("alJugar").as_deref() {
                Some("cierra") => app.exit(0),
                Some("queda") => {}
                _ => ventana::dormir(app),
            }
            loop {
                tokio::select! {
                    s = g.proceso.wait() => break s?,
                    () = tokio::time::sleep(Duration::from_secs(1)) => juego::firmar_ventanas(pid),
                }
            }
        }
    };
    if let Ok(mut p) = perfiles::leer(&k.rutas, perfil) {
        p.segundos += inicio.elapsed().as_secs();
        perfiles::guardar(&k.rutas, &p)?;
    }
    Ok(fin.code().unwrap_or(-1))
}
