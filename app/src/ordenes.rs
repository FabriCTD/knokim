use crate::{Knokim, partida};
use knokim_nucleo::{
    Falla, Res,
    cuentas::Vista,
    descargas::Avance,
    importar::{self, Eleccion, Propuesta},
    loaders::{self, Loader},
    mods::{self, Mod},
    modrinth::{self, Completo, Hallazgos, Novedad},
    plan::{self, Pedido, Plan},
    mundos::{self, Mundo},
    perfiles::{self, Perfil},
    rendimiento,
    servidores::{self, Estado, Servidor},
    versiones,
};
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::{sync::Arc, time::Duration};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_opener::OpenerExt;

type K<'a> = State<'a, Knokim>;

#[derive(Serialize)]
pub struct Tarjeta {
    #[serde(flatten)]
    perfil: Perfil,
    mundos: Vec<Mundo>,
    servidores: Vec<Servidor>,
    /// Capturas, de la más nueva a la más vieja.
    fotos: Vec<String>,
    mods: usize,
}

#[derive(Serialize)]
pub struct Panorama {
    perfiles: Vec<Tarjeta>,
    fondos: Vec<String>,
    jugando: Option<Jugando>,
}

#[derive(Serialize)]
pub struct Jugando {
    perfil: String,
    abierta: bool,
}

pub fn panorama(k: &Knokim) -> Res<Panorama> {
    let r = &k.rutas;
    let perfiles = perfiles::todos(r)?
        .into_iter()
        .map(|perfil| {
            let juego = perfiles::carpeta_juego(r, &perfil.id)?;
            Ok(Tarjeta {
                mundos: mundos::listar(&juego),
                servidores: servidores::listar(&juego).unwrap_or_default(),
                fotos: imagenes(&juego.join("screenshots")),
                mods: std::fs::read_dir(juego.join("mods")).map_or(0, |l| l.flatten().filter(|e| mods::es_mod(&e.file_name().to_string_lossy())).count()),
                perfil,
            })
        })
        .collect::<Res<_>>()?;
    Ok(Panorama { perfiles, fondos: imagenes(&r.base.join("fondos")), jugando: k.partida.lock().unwrap().as_ref().map(|p| Jugando { perfil: p.perfil.clone(), abierta: p.abierta }) })
}

fn imagenes(c: &Path) -> Vec<String> {
    let Ok(l) = std::fs::read_dir(c) else { return vec![] };
    let mut v: Vec<_> = l
        .flatten()
        .filter(|e| matches!(e.path().extension().and_then(|x| x.to_str()).map(str::to_lowercase).as_deref(), Some("png" | "jpg" | "jpeg" | "webp")))
        .map(|e| (e.metadata().and_then(|m| m.modified()).ok(), e.file_name().to_string_lossy().into_owned()))
        .collect();
    v.sort_by(|a, b| b.cmp(a));
    v.into_iter().map(|(_, n)| n).collect()
}

/// Lo que lee disco va a otro hilo: la ventana nunca espera.
pub async fn aparte<T: Send + 'static>(f: impl FnOnce() -> Res<T> + Send + 'static) -> Res<T> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| Falla::nueva("interno").por(e))?
}

#[tauri::command]
pub async fn ver(k: K<'_>) -> Res<Panorama> {
    let k = k.inner().clone();
    aparte(move || panorama(&k)).await
}

#[tauri::command]
pub fn guardar_config(k: K<'_>, config: Value) -> Res<()> {
    k.guardar_config(config)
}

#[tauri::command]
pub async fn catalogo(k: K<'_>) -> Res<versiones::Catalogo> {
    versiones::catalogo(&k.descargador, &k.rutas).await
}

#[tauri::command]
pub async fn opciones_loader(k: K<'_>, loader: Loader, mc: String) -> Res<Vec<loaders::Opcion>> {
    loaders::opciones(&k.descargador, loader, &mc).await
}

#[tauri::command]
pub fn crear_perfil(k: K<'_>, nombre: String, mc: String, loader: Loader, loader_version: String) -> Res<Perfil> {
    perfiles::crear(&k.rutas, &nombre, &mc, loader, &loader_version)
}

#[tauri::command]
pub fn editar_perfil(k: K<'_>, id: String, nombre: String, memoria_mb: Option<u32>, java_extra: Vec<String>) -> Res<()> {
    let mut p = perfiles::leer(&k.rutas, &id)?;
    if nombre.trim().is_empty() {
        return Err(Falla::nueva("nombre_invalido"));
    }
    p.nombre = nombre.trim().chars().take(60).collect();
    p.memoria_mb = memoria_mb.map(|m| m.clamp(512, 65_536));
    p.java_extra = java_extra.into_iter().filter(|a| a.starts_with('-')).collect();
    perfiles::guardar(&k.rutas, &p)
}

#[tauri::command]
pub async fn duplicar_perfil(k: K<'_>, id: String, nombre: String) -> Res<Perfil> {
    let r = k.rutas.clone();
    aparte(move || perfiles::duplicar(&r, &id, &nombre)).await
}

#[tauri::command]
pub async fn borrar_perfil(k: K<'_>, id: String) -> Res<()> {
    k.libre(&id)?;
    let r = k.rutas.clone();
    aparte(move || perfiles::borrar(&r, &id)).await
}

#[tauri::command]
pub async fn listar_mods(k: K<'_>, perfil: String) -> Res<Vec<Mod>> {
    let c = perfiles::carpeta(&k.rutas, &perfil)?;
    aparte(move || mods::listar(&c)).await
}

#[tauri::command]
pub fn alternar_mod(k: K<'_>, perfil: String, archivo: String, activo: bool) -> Res<String> {
    k.libre(&perfil)?;
    mods::alternar(&perfiles::carpeta(&k.rutas, &perfil)?, &archivo, activo)
}

#[tauri::command]
pub fn quitar_mod(k: K<'_>, perfil: String, archivo: String) -> Res<()> {
    k.libre(&perfil)?;
    mods::quitar(&perfiles::carpeta(&k.rutas, &perfil)?, &archivo)
}

#[tauri::command]
pub async fn buscar_mods(k: K<'_>, perfil: String, texto: String, desde: u32) -> Res<Hallazgos> {
    modrinth::buscar(&k.descargador, &texto, &perfiles::leer(&k.rutas, &perfil)?, desde).await
}

#[tauri::command]
pub async fn ver_mod(k: K<'_>, perfil: String, proyecto: String) -> Res<Completo> {
    modrinth::completo(&k.descargador, &k.rutas, &perfil, &proyecto).await
}

#[tauri::command]
pub async fn planear_mods(k: K<'_>, perfil: String, pedidos: Vec<Pedido>, apagar: Vec<String>) -> Res<Plan> {
    plan::planear(&k.descargador, &k.rutas, &perfil, &pedidos, &apagar, &Avance::default()).await
}

#[tauri::command]
pub async fn aplicar_plan(k: K<'_>, perfil: String, versiones: Vec<String>, apagar: Vec<String>, dormidos: Vec<String>) -> Res<Vec<String>> {
    k.libre(&perfil)?;
    plan::aplicar(&k.descargador, &k.rutas, &perfil, &versiones, &apagar, &dormidos, &Avance::default()).await
}

#[tauri::command]
pub fn fijar_mod(k: K<'_>, perfil: String, archivo: String, fijo: bool) -> Res<()> {
    mods::fijar(&perfiles::carpeta(&k.rutas, &perfil)?, &archivo, fijo)
}

/// Los enlaces salen de textos que escribe cualquiera: solo páginas web, nunca archivos ni programas.
#[tauri::command]
pub fn abrir_enlace(app: AppHandle, url: String) -> Res<()> {
    if !url.starts_with("https://") || url.contains(|c: char| c.is_whitespace() || c.is_control() || c == '"') {
        return Err(Falla::nueva("enlace_invalido"));
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| Falla::nueva("enlace_invalido").por(e))
}

#[tauri::command]
pub async fn novedades(k: K<'_>, perfil: String) -> Res<Vec<Novedad>> {
    modrinth::reconocer(&k.descargador, &k.rutas, &perfil).await?;
    modrinth::novedades(&k.descargador, &k.rutas, &perfil).await
}

/// Mods y mundos soltados arriba de la ventana.
#[tauri::command]
pub async fn soltar(k: K<'_>, perfil: String, archivos: Vec<PathBuf>) -> Res<usize> {
    k.libre(&perfil)?;
    let c = perfiles::carpeta(&k.rutas, &perfil)?;
    let n = aparte(move || {
        let mut n = 0;
        for a in archivos {
            let nombre = a.file_name().unwrap_or_default().to_string_lossy().into_owned();
            if mods::es_mod(&nombre) {
                mods::leer_ficha(&a)?;
                std::fs::create_dir_all(c.join("juego").join("mods"))?;
                std::fs::copy(&a, mods::ruta(&c, &nombre)?)?;
                n += 1;
            }
        }
        Ok(n)
    })
    .await?;
    // Sin internet igual quedan puestos: solo falta saber de dónde vienen.
    let _ = modrinth::reconocer(&k.descargador, &k.rutas, &perfil).await;
    Ok(n)
}

#[tauri::command]
pub async fn consultar_servidor(direccion: String) -> Res<Estado> {
    servidores::consultar(&direccion).await
}

#[tauri::command]
pub fn agregar_servidor(k: K<'_>, perfil: String, nombre: String, direccion: String) -> Res<()> {
    k.libre(&perfil)?;
    servidores::agregar(&perfiles::carpeta_juego(&k.rutas, &perfil)?, &nombre, &direccion)
}

#[tauri::command]
pub fn quitar_servidor(k: K<'_>, perfil: String, direccion: String) -> Res<()> {
    k.libre(&perfil)?;
    servidores::quitar(&perfiles::carpeta_juego(&k.rutas, &perfil)?, &direccion)
}

#[tauri::command]
pub async fn sumar_fondos(k: K<'_>, archivos: Vec<PathBuf>) -> Res<Vec<String>> {
    let c = k.rutas.base.join("fondos");
    aparte(move || {
        std::fs::create_dir_all(&c)?;
        let mut v = vec![];
        for a in archivos {
            let ext = a.extension().unwrap_or_default().to_string_lossy().to_lowercase();
            if !matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp") {
                return Err(Falla::nueva("imagen_rota"));
            }
            let nombre = format!("{}-{}.{ext}", perfiles::ahora(), v.len());
            std::fs::copy(a, c.join(&nombre))?;
            v.push(nombre);
        }
        Ok(v)
    })
    .await
}

#[tauri::command]
pub fn abrir_carpeta(app: AppHandle, k: K<'_>, perfil: String) -> Res<()> {
    let c = perfiles::carpeta_juego(&k.rutas, &perfil)?;
    std::fs::create_dir_all(&c)?;
    app.opener().open_path(c.to_string_lossy(), None::<&str>).map_err(|e| Falla::nueva("archivo").por(e))
}

#[tauri::command]
pub fn jugar(app: AppHandle, perfil: String, tipo: String, valor: String) -> Res<()> {
    partida::empezar(app, perfil, &tipo, valor)
}

#[tauri::command]
pub fn cancelar(k: K<'_>) {
    if let Some(p) = k.partida.lock().unwrap().as_ref() {
        p.avance.cancelar();
    }
}

/// Solo lee: los originales no se tocan.
#[tauri::command]
pub async fn mirar_otros(k: K<'_>) -> Res<Vec<Propuesta>> {
    // Sin internet solo se pierde el perfil que dice "la última versión".
    let ultima = versiones::catalogo(&k.descargador, &k.rutas).await.map(|c| c.latest.release).unwrap_or_default();
    let v = aparte(move || Ok(importar::buscar(&ultima))).await?;
    *k.propuestas.lock().unwrap() = v.clone();
    Ok(v)
}

#[tauri::command]
pub async fn traer(app: AppHandle, k: K<'_>, elecciones: Vec<Eleccion>) -> Res<Vec<Perfil>> {
    let avance = Arc::new(Avance::default());
    {
        let mut t = k.trayendo.lock().unwrap();
        if t.is_some() {
            return Err(Falla::nueva("ya_trayendo"));
        }
        *t = Some(avance.clone());
    }
    let reloj = {
        let avance = avance.clone();
        tauri::async_runtime::spawn(async move {
            loop {
                let _ = app.emit("avance_traer", avance.foto());
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        })
    };
    let (r, v) = (k.rutas.clone(), k.propuestas.lock().unwrap().clone());
    let hecho = aparte(move || importar::traer(&r, &v, &elecciones, &avance)).await;
    reloj.abort();
    *k.trayendo.lock().unwrap() = None;
    hecho
}

#[tauri::command]
pub fn cancelar_traer(k: K<'_>) {
    if let Some(a) = k.trayendo.lock().unwrap().as_ref() {
        a.cancelar();
    }
}

#[tauri::command]
pub fn cuentas(k: K<'_>) -> Res<Vec<Vista>> {
    k.cuentas.ver()
}

#[tauri::command]
pub async fn entrar_cuenta(app: AppHandle, k: K<'_>, listo: String) -> Res<Vec<Vista>> {
    k.cuentas.entrar(|u| app.opener().open_url(u, None::<&str>).map_err(|e| Falla::nueva("archivo").por(e)), &listo).await?;
    crate::ventana::mostrar(&app);
    k.cuentas.ver()
}

#[tauri::command]
pub fn elegir_cuenta(k: K<'_>, uuid: String) -> Res<Vec<Vista>> {
    k.cuentas.elegir(&uuid)?;
    k.cuentas.ver()
}

#[tauri::command]
pub fn quitar_cuenta(k: K<'_>, uuid: String) -> Res<Vec<Vista>> {
    k.cuentas.quitar(&uuid)?;
    k.cuentas.ver()
}

#[derive(Serialize)]
pub struct Espacio {
    perfiles: u64,
    juego: u64,
    java: u64,
    temporal: u64,
    libre: u64,
}

#[tauri::command]
pub async fn medir_espacio(k: K<'_>) -> Res<Espacio> {
    let r = k.rutas.clone();
    aparte(move || {
        std::fs::create_dir_all(&r.base)?;
        let p = importar::peso;
        Ok(Espacio { perfiles: p(&r.perfiles()), juego: p(&r.juego()), java: p(&r.java()), temporal: p(&r.temporal()), libre: rendimiento::espacio_libre(&r.base).unwrap_or(0) })
    })
    .await
}

/// Son miniaturas y descargas a medio hacer: se vuelven a crear solas.
#[tauri::command]
pub async fn limpiar_temporal(k: K<'_>) -> Res<()> {
    if k.partida.lock().unwrap().is_some() {
        return Err(Falla::nueva("ya_hay_partida"));
    }
    let t = k.rutas.temporal();
    aparte(move || if t.exists() { Ok(std::fs::remove_dir_all(t)?) } else { Ok(()) }).await
}

#[tauri::command]
pub fn abrir_datos(app: AppHandle, k: K<'_>) -> Res<()> {
    std::fs::create_dir_all(&k.rutas.base)?;
    app.opener().open_path(k.rutas.base.to_string_lossy(), None::<&str>).map_err(|e| Falla::nueva("archivo").por(e))
}
