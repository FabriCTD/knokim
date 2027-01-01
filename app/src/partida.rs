//! Una partida: preparar, abrir, dormir o cerrar la ventana, y volver cuando termina el juego.
use crate::{Knokim, ventana};
use knokim_nucleo::{
    Falla, Res,
    descargas::Avance,
    diagnostico,
    juego::{self, Entrada, Ventana},
    mitades,
    perfiles::{self, General}, rendimiento,
    rutas::escribir,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{os::windows::fs::OpenOptionsExt, path::PathBuf, sync::Arc, time::{Duration, Instant, SystemTime}};
use tauri::{AppHandle, Emitter, Manager};

pub struct Partida {
    pub perfil: String,
    pub avance: Arc<Avance>,
    pub abierta: bool,
}

/// Lo que hace falta para revisar una partida que siguió con Knokim cerrado.
#[derive(Serialize, Deserialize)]
struct Pendiente {
    perfil: String,
    tipo: String,
    valor: String,
    desde: SystemTime,
}

/// Cómo cerró el juego. `None` en el código es que hubo que cerrarlo porque quedó trabado en un cartel de error.
struct Fin {
    codigo: Option<i32>,
    desde: SystemTime,
}

/// "prueba" es una partida de la búsqueda por mitades: abre en el menú, para no tocar mundos con mods de menos.
const PRUEBA: &str = "prueba";

pub fn empezar(app: AppHandle, perfil: String, tipo: &str, valor: String) -> Res<()> {
    let k = app.state::<Knokim>().inner().clone();
    let tipo = tipo.to_owned();
    let entrada = match tipo.as_str() {
        "mundo" => Entrada::Mundo(valor.clone()),
        "servidor" => Entrada::Servidor(valor.clone()),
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
        let tipo_de = tipo.clone();
        let pedido = Pendiente { perfil: perfil.clone(), tipo, valor, desde: SystemTime::now() };
        let r = correr(&app, &k, &pedido, entrada, &avance).await;
        *k.partida.lock().unwrap() = None;
        ventana::mostrar(&app);
        let aviso = match r {
            Ok(fin) => {
                let k = k.clone();
                let codigo = fin.codigo;
                crate::ordenes::aparte(move || Ok(explicar(&k, &Pendiente { desde: fin.desde, ..pedido }, codigo))).await.unwrap_or_else(|_| json!({ "estado": "cerrado", "perfil": perfil, "codigo": codigo }))
            }
            Err(falla) => json!({ "estado": "fallo", "perfil": perfil, "tipo": tipo_de, "falla": falla }),
        };
        // La ventana puede estar recién creada y todavía sin escuchar: también queda guardado.
        *k.ultimo_final.lock().unwrap() = Some(aviso.clone());
        let _ = app.emit("juego", aviso);
    });
    Ok(())
}

fn explicar(k: &Knokim, p: &Pendiente, codigo: Option<i32>) -> Value {
    let mut v = json!({ "estado": "cerrado", "perfil": p.perfil, "codigo": codigo, "tipo": p.tipo, "valor": p.valor });
    let Ok(carpeta) = perfiles::carpeta(&k.rutas, &p.perfil) else { return v };
    let fallo = codigo != Some(0) || diagnostico::hubo_falla(&carpeta.join("juego"), p.desde);
    v["fallo"] = fallo.into();
    if p.tipo == PRUEBA {
        v["busqueda"] = json!(mitades::ver(&k.rutas, &p.perfil).ok().flatten());
    } else if fallo {
        v["diagnostico"] = json!(diagnostico::revisar(&carpeta, p.desde).ok());
    }
    v
}

fn pendiente(k: &Knokim) -> PathBuf {
    k.rutas.base.join("partida.json")
}

/// Una partida que terminó con Knokim cerrado. Solo avisa si falló.
pub fn la_que_quedo(k: &Knokim) -> Option<Value> {
    let p: Pendiente = serde_json::from_slice(&std::fs::read(pendiente(k)).ok()?).ok()?;
    let juego = perfiles::carpeta_juego(&k.rutas, &p.perfil).ok()?;
    // El juego tiene tomado su registro mientras está abierto.
    let salida = juego.join("logs/knokim-salida.log");
    if salida.exists() && std::fs::OpenOptions::new().read(true).share_mode(0).open(salida).is_err() {
        return None;
    }
    let _ = std::fs::remove_file(pendiente(k));
    diagnostico::hubo_falla(&juego, p.desde).then(|| explicar(k, &p, None))
}

async fn correr(app: &AppHandle, k: &Knokim, pedido: &Pendiente, entrada: Entrada, avance: &Arc<Avance>) -> Res<Fin> {
    let perfil = pedido.perfil.as_str();
    let prueba = pedido.tipo == PRUEBA;
    if !prueba && mitades::ver(&k.rutas, perfil)?.is_some() {
        // Quedó una búsqueda a medias: entrar así a un mundo le borraría los bloques de los mods apagados.
        mitades::terminar(&k.rutas, perfil)?;
    }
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
    let justa = rendimiento::memoria_para(&k.rutas, perfil)?.mb;
    let general = {
        let c = k.config.lock().unwrap();
        let n = |x: &str| c[x].as_u64().unwrap_or(0) as u32;
        General {
            memoria_mb: c["memoria"].as_f64().map_or(justa, |g| ((g * 1024.0) as u32).max(512)),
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
    let desde = SystemTime::now() - Duration::from_secs(2);
    let carpeta = perfiles::carpeta_juego(&k.rutas, perfil)?;
    let trabado = || inicio.elapsed() < Duration::from_secs(300) && diagnostico::trabado(&carpeta, desde);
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
        None if trabado() => {
            g.proceso.kill().await?;
            return Ok(Fin { codigo: None, desde });
        }
        None => {
            if let Some(p) = k.partida.lock().unwrap().as_mut() {
                p.abierta = true;
            }
            let _ = app.emit("juego", json!({ "estado": "abierto", "perfil": perfil }));
            // Tiempo para que se vea la salida antes de irse.
            tokio::time::sleep(Duration::from_millis(1600)).await;
            match k.config("alJugar").as_deref() {
                // Buscando un culpable hace falta quedarse para ver cómo termina.
                Some("cierra") if !prueba => {
                    escribir(&pendiente(k), &serde_json::to_vec(&json!({ "perfil": perfil, "tipo": pedido.tipo, "valor": pedido.valor, "desde": desde }))?)?;
                    app.exit(0);
                }
                Some("queda") => {}
                _ => ventana::dormir(app),
            }
            loop {
                tokio::select! {
                    s = g.proceso.wait() => break s?,
                    () = tokio::time::sleep(Duration::from_secs(1)) => {
                        juego::firmar_ventanas(pid);
                        if trabado() {
                            g.proceso.kill().await?;
                            return Ok(Fin { codigo: None, desde });
                        }
                    }
                }
            }
        }
    };
    if let Ok(mut p) = perfiles::leer(&k.rutas, perfil) {
        p.segundos += inicio.elapsed().as_secs();
        perfiles::guardar(&k.rutas, &p)?;
    }
    if k.config.lock().unwrap()["memoria"].is_null() {
        let _ = rendimiento::aprender(&k.rutas, perfil, g.memoria_mb);
    }
    Ok(Fin { codigo: Some(fin.code().unwrap_or(-1)), desde })
}
