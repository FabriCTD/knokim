#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod actualizar;
mod icono;
mod imagenes;
mod ordenes;
mod partida;
mod ventana;

use knokim_nucleo::{Falla, Res, cuentas::{Cuentas, Servicios}, descargas::{Avance, Descargador}, importar::Propuesta, rutas::{Rutas, escribir}};
use serde_json::Value;
use std::sync::{Arc, Mutex};
use tauri::{Manager, RunEvent, tray::TrayIconBuilder};

#[derive(Clone)]
pub struct Knokim {
    pub rutas: Rutas,
    pub descargador: Arc<Descargador>,
    pub config: Arc<Mutex<Value>>,
    pub partida: Arc<Mutex<Option<partida::Partida>>>,
    /// Cómo terminó la última partida, para la ventana que se arma después.
    pub ultimo_final: Arc<Mutex<Option<Value>>>,
    pub idioma: String,
    pub cuentas: Arc<Cuentas>,
    /// Lo último que se encontró en otros launchers: la interfaz elige por posición y nunca manda rutas.
    pub propuestas: Arc<Mutex<Vec<Propuesta>>>,
    pub trayendo: Arc<Mutex<Option<Arc<Avance>>>>,
}

impl Knokim {
    fn nuevo() -> Res<Self> {
        let rutas = Rutas::del_sistema()?;
        let config = std::fs::read(rutas.base.join("config.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
        let descargador = Arc::new(Descargador::nuevo()?);
        let cuentas = Arc::new(Cuentas::nuevas(&rutas, descargador.cliente.clone(), Servicios::reales()));
        Ok(Self {
            rutas,
            descargador,
            config: Arc::new(Mutex::new(config)),
            partida: Arc::default(),
            ultimo_final: Arc::default(),
            idioma: knokim_nucleo::rendimiento::idioma(),
            cuentas,
            propuestas: Arc::default(),
            trayendo: Arc::default(),
        })
    }

    fn config(&self, clave: &str) -> Option<String> {
        self.config.lock().unwrap()[clave].as_str().map(String::from)
    }

    fn guardar_config(&self, v: Value) -> Res<()> {
        escribir(&self.rutas.base.join("config.json"), &serde_json::to_vec_pretty(&v)?)?;
        *self.config.lock().unwrap() = v;
        Ok(())
    }

    /// Con el juego abierto no se tocan sus archivos.
    fn libre(&self, perfil: &str) -> Res<()> {
        if self.partida.lock().unwrap().as_ref().is_some_and(|p| p.perfil == perfil) { Err(Falla::nueva("perfil_en_uso")) } else { Ok(()) }
    }
}

#[tauri::command]
async fn como_termino(k: tauri::State<'_, Knokim>) -> Res<Option<Value>> {
    if let Some(f) = k.ultimo_final.lock().unwrap().take() {
        return Ok(Some(f));
    }
    if k.partida.lock().unwrap().is_some() {
        return Ok(None);
    }
    let k = k.inner().clone();
    ordenes::aparte(move || Ok(partida::la_que_quedo(&k))).await
}

fn main() {
    let k = match Knokim::nuevo() {
        Ok(k) => k,
        Err(e) => {
            eprintln!("{e}");
            std::process::exit(1);
        }
    };
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| ventana::mostrar(app)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(k)
        .manage(actualizar::Pendiente::default())
        .register_asynchronous_uri_scheme_protocol("imagen", |ctx, pedido, responder| {
            let r = ctx.app_handle().state::<Knokim>().inner().clone();
            tauri::async_runtime::spawn_blocking(move || responder.respond(imagenes::responder(&r, pedido.uri())));
        })
        .invoke_handler(tauri::generate_handler![
            como_termino,
            actualizar::buscar_version,
            actualizar::actualizar,
            ordenes::ver,
            ordenes::guardar_config,
            ordenes::catalogo,
            ordenes::opciones_loader,
            ordenes::crear_perfil,
            ordenes::editar_perfil,
            ordenes::duplicar_perfil,
            ordenes::borrar_perfil,
            ordenes::listar_mods,
            ordenes::alternar_mod,
            ordenes::quitar_mod,
            ordenes::buscar_mods,
            ordenes::ver_mod,
            ordenes::listar_contenido,
            ordenes::instalar_contenido,
            ordenes::ordenar_contenido,
            ordenes::quitar_contenido,
            ordenes::calidad_shader,
            ordenes::traer_paquete,
            ordenes::traer_servidor,
            ordenes::planear_mods,
            ordenes::aplicar_plan,
            ordenes::fijar_mod,
            ordenes::arreglar,
            ordenes::buscar_culpable,
            ordenes::dejar_de_buscar,
            ordenes::listar_puntos,
            ordenes::memoria_de,
            ordenes::poner_icono,
            ordenes::volver_a_punto,
            ordenes::abrir_enlace,
            ordenes::novedades,
            ordenes::soltar,
            ordenes::consultar_servidor,
            ordenes::agregar_servidor,
            ordenes::quitar_servidor,
            ordenes::sumar_fondos,
            ordenes::ver_skins,
            ordenes::sumar_skins,
            ordenes::skin_de_jugador,
            ordenes::cambiar_skin,
            ordenes::quitar_skin,
            ordenes::textura,
            ordenes::mirar_cuenta,
            ordenes::poner_skin,
            ordenes::poner_capa,
            ordenes::abrir_carpeta,
            ordenes::jugar,
            ordenes::cancelar,
            ordenes::cuentas,
            ordenes::entrar_cuenta,
            ordenes::elegir_cuenta,
            ordenes::quitar_cuenta,
            ordenes::medir_espacio,
            ordenes::limpiar_temporal,
            ordenes::abrir_datos,
            ordenes::mirar_otros,
            ordenes::traer,
            ordenes::cancelar_traer,
        ])
        .setup(|app| {
            ventana::mostrar(app.handle());
            let mut t = TrayIconBuilder::with_id("knokim").tooltip("Knokim").on_tray_icon_event(|t, e| {
                if matches!(e, tauri::tray::TrayIconEvent::Click { .. }) {
                    ventana::mostrar(t.app_handle());
                }
            });
            if let Some(i) = app.default_window_icon() {
                t = t.icon(i.clone());
            }
            t.build(app)?.set_visible(false)?;
            icono::poner(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!());
    match app {
        Ok(app) => app.run(|app, e| {
            if let RunEvent::ExitRequested { api, code: None, .. } = e {
                // Sin ventana pero con el juego abierto: sigue dormido, con el ícono junto al reloj.
                let jugando = app.state::<Knokim>().partida.lock().unwrap().is_some();
                if jugando {
                    api.prevent_exit();
                }
                if let Some(t) = app.tray_by_id("knokim") {
                    let _ = t.set_visible(jugando);
                }
            }
        }),
        Err(e) => eprintln!("{e}"),
    }
}
