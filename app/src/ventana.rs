use crate::{Knokim, ordenes};
use serde_json::json;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, window::Color};

const NOMBRE: &str = "principal";

/// Trae la ventana al frente, o la arma de nuevo si Knokim estaba dormido.
pub fn mostrar(app: &AppHandle) {
    if let Some(v) = app.get_webview_window(NOMBRE) {
        let _ = v.show();
        let _ = v.unminimize();
        let _ = v.set_focus();
        return;
    }
    let k = app.state::<Knokim>();
    // Los datos viajan con la página: el primer cuadro ya sale con el perfil y los colores de cada uno.
    let datos = json!({
        "config": *k.config.lock().unwrap(),
        "panorama": ordenes::panorama(&k).ok(),
        "idioma": k.idioma,
        "cuentas": k.cuentas.ver().unwrap_or_default(),
        "demo": cfg!(feature = "demo"),
        "ram": (f64::from(knokim_nucleo::rendimiento::memoria_total_mb()) / 1024.0).round(),
    });
    let guion = format!("window.__KNOKIM__={}", datos.to_string().replace("</", "<\\/"));
    let v = WebviewWindowBuilder::new(app, NOMBRE, WebviewUrl::default())
        .title("Knokim")
        .inner_size(1280.0, 780.0)
        .min_inner_size(960.0, 620.0)
        .center()
        .decorations(false)
        .shadow(true)
        .background_color(Color(20, 20, 20, 255))
        .initialization_script(guion)
        .on_navigation(|u| u.host_str().is_some_and(|h| h == "tauri.localhost" || (cfg!(debug_assertions) && h == "localhost")))
        .build();
    match v {
        Ok(_) => crate::icono::poner(app),
        Err(e) => {
            eprintln!("no se pudo abrir la ventana: {e}");
            app.exit(1);
        }
    }
}

/// Se destruye la interfaz entera: mientras se juega queda solo el núcleo.
pub fn dormir(app: &AppHandle) {
    if let Some(v) = app.get_webview_window(NOMBRE) {
        let _ = v.destroy();
    }
}
