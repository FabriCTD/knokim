#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
//! La cara del instalador. El trabajo lo hace el instalador NSIS que arma Tauri, que va adentro y corre en silencio:
//! así desinstalar y actualizar siguen igual. Si hay una versión más nueva publicada, se baja y se pone esa.

mod paquete;
mod sistema;

use paquete::{Nueva, PAQUETE};
use serde::Serialize;
use std::{path::PathBuf, sync::{Mutex, atomic::{AtomicBool, Ordering}}};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder, WindowEvent, window::Color};

mod datos {
    include!(concat!(env!("OUT_DIR"), "/datos.rs"));
}

#[derive(Debug, Serialize)]
pub struct Falla {
    pub codigo: &'static str,
    pub causa: String,
}

impl Falla {
    fn nueva(codigo: &'static str, causa: impl ToString) -> Self {
        Self { codigo, causa: causa.to_string() }
    }
}

pub type Res<T> = Result<T, Falla>;

#[derive(Default)]
struct Estado {
    nueva: Mutex<Option<Nueva>>,
    instalando: AtomicBool,
}

#[derive(Serialize)]
struct Inicio {
    idioma: &'static str,
    producto: &'static str,
    /// La que se va a instalar si no aparece una más nueva. Nada es que no vino ninguna adentro.
    version: Option<&'static str>,
    instalada: Option<String>,
    carpeta: PathBuf,
}

fn inicio() -> Inicio {
    let i = sistema::instalado();
    Inicio {
        idioma: sistema::idioma(),
        producto: datos::PRODUCTO,
        version: (!PAQUETE.is_empty()).then_some(datos::VERSION),
        carpeta: i.as_ref().map_or_else(sistema::carpeta_comun, |i| i.carpeta.clone()),
        instalada: i.map(|i| i.version),
    }
}

/// La versión publicada, si es más nueva que la que vino adentro.
#[tauri::command]
async fn mirar(e: State<'_, Estado>) -> Result<Option<String>, ()> {
    let n = paquete::buscar().await;
    let v = n.as_ref().map(|n| n.version.to_string());
    *e.nueva.lock().unwrap() = n;
    Ok(v)
}

/// Abre el formulario de la web en el navegador.
#[tauri::command]
fn contacto(ingles: bool) {
    let _ = std::process::Command::new("explorer.exe").arg(if ingles { "https://knok.im/en/contact/" } else { "https://knok.im/contacto/" }).spawn();
}

#[tauri::command]
fn revisar_carpeta(carpeta: PathBuf) -> Res<PathBuf> {
    sistema::carpeta_propia(carpeta)
}

/// Baja la barrera aunque algo falle por el camino.
struct Turno<'a>(&'a AtomicBool);
impl Drop for Turno<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

#[tauri::command]
async fn instalar(app: AppHandle, e: State<'_, Estado>, carpeta: PathBuf, escritorio: bool) -> Res<String> {
    if e.instalando.swap(true, Ordering::SeqCst) {
        return Err(Falla::nueva("en_curso", ""));
    }
    let _turno = Turno(&e.instalando);
    let carpeta = sistema::carpeta_propia(carpeta)?;
    let nueva = e.nueva.lock().unwrap().clone();
    let avisar = |etapa: &str, avance: Option<f64>| {
        let _ = app.emit("avance", (etapa, avance));
    };
    let bajada = match &nueva {
        Some(n) => {
            avisar("baja", Some(0.0));
            match paquete::bajar(n, |v| avisar("baja", Some(v))).await {
                Ok(b) => Some((b, n.version.to_string())),
                // Sin internet, o con un archivo que no es el firmado, queda la que vino adentro.
                Err(x) if !PAQUETE.is_empty() => {
                    eprintln!("{}: {}", x.codigo, x.causa);
                    avisar("incluida", None);
                    None
                }
                Err(x) => return Err(x),
            }
        }
        None => None,
    };
    let (bytes, version) = match &bajada {
        Some((b, v)) => (b.as_slice(), v.as_str()),
        None if PAQUETE.is_empty() => return Err(Falla::nueva("sin_internet", "")),
        None => (PAQUETE, datos::VERSION),
    };
    avisar("instala", None);
    let habia = sistema::acceso_escritorio().is_some_and(|a| a.exists());
    paquete::correr(bytes, Some(&carpeta)).await?;
    if sistema::instalado().is_none_or(|i| !i.programa().exists()) {
        return Err(Falla::nueva("no_quedo", carpeta.display()));
    }
    // El instalador en silencio siempre lo crea. El que ya estaba es de la persona y se deja.
    if !escritorio && !habia && let Some(a) = sistema::acceso_escritorio() {
        let _ = std::fs::remove_file(a);
    }
    Ok(version.to_owned())
}

#[tauri::command]
fn abrir(app: AppHandle) -> Res<()> {
    let i = sistema::instalado().ok_or_else(|| Falla::nueva("no_quedo", ""))?;
    std::process::Command::new(i.programa()).current_dir(&i.carpeta).spawn().map_err(|e| Falla::nueva("no_abre", e))?;
    app.exit(0);
    Ok(())
}

/// El de siempre, con su ventana: por si este no puede.
#[tauri::command]
async fn usar_el_comun(app: AppHandle) -> Res<()> {
    paquete::correr(PAQUETE, None).await?;
    app.exit(0);
    Ok(())
}

fn main() {
    // Esta ventana se dibuja con WebView2, que a veces falta en Windows 10. El instalador común sabe ponerlo.
    if tauri::webview_version().is_err() && !PAQUETE.is_empty() {
        let _ = tauri::async_runtime::block_on(paquete::correr(PAQUETE, None));
        return;
    }
    let navegador = std::env::temp_dir().join("knokim-instalador");
    let basura = navegador.clone();
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(Estado::default())
        .invoke_handler(tauri::generate_handler![contacto, mirar, revisar_carpeta, instalar, abrir, usar_el_comun])
        .on_window_event(|v, e| {
            // Cortar por la mitad deja el programa a medio copiar.
            if let WindowEvent::CloseRequested { api, .. } = e && v.state::<Estado>().instalando.load(Ordering::SeqCst) {
                api.prevent_close();
            }
        })
        .setup(move |app| {
            let guion = format!("window.__INICIO__={}", serde_json::to_string(&inicio())?.replace("</", "<\\/"));
            WebviewWindowBuilder::new(app, "instalador", WebviewUrl::default())
                .title("Knokim")
                .inner_size(960.0, 600.0)
                .resizable(false)
                .maximizable(false)
                .center()
                .decorations(false)
                .shadow(true)
                .data_directory(navegador)
                .background_color(Color(20, 20, 20, 255))
                .initialization_script(guion)
                .on_navigation(|u| u.host_str() == Some("tauri.localhost"))
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!());
    match app {
        Ok(a) => {
            a.run(|_, _| {});
        }
        Err(e) => {
            eprintln!("{e}");
            let _ = tauri::async_runtime::block_on(paquete::correr(PAQUETE, None));
        }
    }
    let _ = std::fs::remove_dir_all(basura);
}
