//! Versiones nuevas de Knokim. La firma se comprueba con la clave pública de `tauri.conf.json`: un archivo cambiado no se instala.
use crate::Knokim;
use knokim_nucleo::{Falla, Res, respaldo};
use serde::Serialize;
use std::{sync::Mutex, time::{Duration, Instant}};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

#[derive(Default)]
pub struct Pendiente(Mutex<Option<Update>>);

#[derive(Serialize)]
pub struct Nueva {
    version: String,
    notas: String,
}

fn falla(e: Error) -> Falla {
    let codigo = match &e {
        Error::Reqwest(_) | Error::Network(_) | Error::ReleaseNotFound => "sin_actualizador",
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) | Error::SignedVersionMismatch { .. } | Error::MissingSignedVersion => "firma_mala",
        _ => "no_se_actualizo",
    };
    Falla::nueva(codigo).por(e)
}

#[tauri::command]
pub async fn buscar_version(app: AppHandle, p: State<'_, Pendiente>) -> Res<Option<Nueva>> {
    let hay = app.updater_builder().timeout(Duration::from_secs(20)).build().map_err(falla)?.check().await.map_err(falla)?;
    let n = hay.as_ref().map(|u| Nueva { version: u.version.clone(), notas: u.body.clone().unwrap_or_default() });
    *p.0.lock().unwrap() = hay;
    Ok(n)
}

/// Con una partida o una copia en marcha no se cierra nada.
fn libre(k: &Knokim) -> Res<()> {
    if k.partida.lock().unwrap().is_some() {
        return Err(Falla::nueva("ya_hay_partida"));
    }
    if k.trayendo.lock().unwrap().is_some() {
        return Err(Falla::nueva("ya_trayendo"));
    }
    Ok(())
}

#[tauri::command]
pub async fn actualizar(app: AppHandle, k: State<'_, Knokim>, p: State<'_, Pendiente>) -> Res<()> {
    libre(&k)?;
    let Some(mut u) = p.0.lock().unwrap().clone() else { return Err(Falla::nueva("no_se_actualizo")) };
    u.timeout = Some(Duration::from_secs(900));
    let (mut hechos, mut avisado) = (0u64, Instant::now());
    let avisar = |h: u64, t: Option<u64>| {
        let _ = app.emit("actualizando", t.map_or(0.0, |t| h as f64 / t.max(1) as f64));
    };
    let datos = u
        .download(
            |n, total| {
                hechos += n as u64;
                if avisado.elapsed() > Duration::from_millis(60) {
                    avisado = Instant::now();
                    avisar(hechos, total);
                }
            },
            || avisar(1, Some(1)),
        )
        .await
        .map_err(falla)?;
    // Mientras bajaba se pudo abrir el juego.
    libre(&k)?;
    respaldo::antes_de(&k.rutas, &u.version)?;
    // En Windows abre el instalador y cierra Knokim; el instalador lo vuelve a abrir.
    u.install(datos).map_err(falla)?;
    app.state::<Pendiente>().0.lock().unwrap().take();
    app.restart()
}
