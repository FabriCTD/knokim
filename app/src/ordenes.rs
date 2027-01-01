use crate::{Knokim, partida};
use base64::{Engine, engine::general_purpose::STANDARD};
use knokim_nucleo::{
    Falla, Res, arreglos, bloques,
    contenido::{self, Contenido},
    cuentas::Vista,
    descargas::Avance,
    diagnostico::Arreglo,
    historial::{self, Partida},
    importar::{self, Eleccion, Propuesta},
    loaders::{self, Loader},
    mitades,
    mods::{self, Mod},
    modrinth::{self, Clase, Completo, Hallazgos, Novedad},
    plan::{self, Pedido, Plan},
    mundos::{self, Mundo},
    compartir::{self, Receta, Vistazo},
    copias::{self, Guardado, Hecho},
    paquetes::{self, Abierto},
    perfiles::{self, Perfil},
    puntos::{self, Cambios, Punto},
    rendimiento,
    revision::{self, Falta, Revision},
    servidores::{self, Estado, Servidor},
    skins::{self, Skin},
    versiones,
    rutas::dentro,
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
    /// Los bloques que ya se pueden usar de ícono.
    bloques: Vec<&'static str>,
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
    Ok(Panorama { perfiles, fondos: imagenes(&r.base.join("fondos")), bloques: bloques::listos(r), jugando: k.partida.lock().unwrap().as_ref().map(|p| Jugando { perfil: p.perfil.clone(), abierta: p.abierta }) })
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

fn imagen_chica(a: &std::path::Path) -> Res<Vec<u8>> {
    if a.metadata()?.len() > 32 << 20 {
        return Err(Falla::nueva("imagen_rota"));
    }
    crate::imagenes::achicar(&std::fs::read(a)?, 256).ok_or_else(|| Falla::nueva("imagen_rota"))
}

/// La imagen elegida para un perfil que todavía no existe.
#[tauri::command]
pub async fn mirar_imagen(archivo: PathBuf) -> Res<String> {
    aparte(move || Ok(format!("data:image/png;base64,{}", STANDARD.encode(imagen_chica(&archivo)?)))).await
}

#[tauri::command]
pub async fn preparar_bloques(k: K<'_>) -> Res<Vec<&'static str>> {
    bloques::preparar(&k.descargador, &k.rutas).await
}

/// Con `archivo`, el ícono es una imagen de la persona y se guarda una copia chica.
#[tauri::command]
pub async fn icono_de_perfil(k: K<'_>, id: String, icono: String, archivo: Option<PathBuf>) -> Res<String> {
    let r = k.rutas.clone();
    aparte(move || {
        let mut p = perfiles::leer(&r, &id)?;
        p.icono = match archivo {
            Some(a) => {
                let b = imagen_chica(&a)?;
                knokim_nucleo::rutas::escribir(&perfiles::carpeta(&r, &id)?.join("icono.png"), &b)?;
                format!("propio/{}", perfiles::ahora())
            }
            None if icono.len() <= 40 && icono.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'/' || b == b'-') => icono,
            None => return Err(Falla::nueva("imagen_rota")),
        };
        perfiles::guardar(&r, &p)?;
        Ok(p.icono)
    })
    .await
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
pub async fn buscar_mods(k: K<'_>, perfil: String, clase: Clase, texto: String, desde: u32) -> Res<Hallazgos> {
    modrinth::buscar(&k.descargador, &texto, clase, para(&k, &perfil)?.as_ref(), desde).await
}

#[tauri::command]
pub async fn ver_mod(k: K<'_>, perfil: String, clase: Clase, proyecto: String) -> Res<Completo> {
    modrinth::completo(&k.descargador, &proyecto, clase, para(&k, &perfil)?.as_ref()).await
}

/// Los modpacks se miran sin ningún perfil elegido.
fn para(k: &Knokim, perfil: &str) -> Res<Option<Perfil>> {
    if perfil.is_empty() { Ok(None) } else { perfiles::leer(&k.rutas, perfil).map(Some) }
}

#[tauri::command]
pub async fn listar_contenido(k: K<'_>, perfil: String, clase: Clase, mundo: String) -> Res<Contenido> {
    let r = k.rutas.clone();
    aparte(move || contenido::listar(&r, &perfil, clase, &mundo)).await
}

#[tauri::command]
pub async fn instalar_contenido(k: K<'_>, perfil: String, clase: Clase, mundo: String, proyecto: String, version: Option<String>) -> Res<String> {
    k.libre(&perfil)?;
    contenido::instalar(&k.descargador, &k.rutas, &perfil, clase, &mundo, &proyecto, version.as_deref(), &Avance::default()).await
}

#[tauri::command]
pub fn ordenar_contenido(k: K<'_>, perfil: String, clase: Clase, mundo: String, puestas: Vec<String>) -> Res<()> {
    k.libre(&perfil)?;
    contenido::ordenar(&k.rutas, &perfil, clase, &mundo, &puestas)
}

#[tauri::command]
pub async fn quitar_contenido(k: K<'_>, perfil: String, clase: Clase, mundo: String, archivo: String) -> Res<()> {
    k.libre(&perfil)?;
    let r = k.rutas.clone();
    aparte(move || contenido::quitar(&r, &perfil, clase, &mundo, &archivo)).await
}

#[tauri::command]
pub fn calidad_shader(k: K<'_>, perfil: String, archivo: String, calidad: Option<String>) -> Res<()> {
    k.libre(&perfil)?;
    contenido::poner_calidad(&k.rutas, &perfil, &archivo, calidad.as_deref())
}

/// Un modpack de Modrinth o un archivo de la compu. Siempre arma un perfil nuevo: nunca toca los que ya están.
#[tauri::command]
pub async fn traer_paquete(app: AppHandle, k: K<'_>, proyecto: String, version: Option<String>, archivo: Option<PathBuf>) -> Res<Abierto> {
    con_avance(&app, &k, async |avance| match archivo {
        Some(a) => paquetes::abrir(&k.descargador, &k.rutas, &a, &avance).await,
        None => paquetes::traer(&k.descargador, &k.rutas, &proyecto, version.as_deref(), &avance).await,
    })
    .await
}

#[derive(Serialize)]
pub struct Compartido {
    receta: Receta,
    enlace: String,
    partes: Vec<String>,
}

#[tauri::command]
pub async fn compartir_perfil(k: K<'_>, perfil: String) -> Res<Compartido> {
    let (receta, enlace) = compartir::compartir(&k.descargador, &k.rutas, &perfil).await?;
    Ok(Compartido { receta, partes: compartir::partir(&enlace), enlace })
}

/// Lo mismo que el enlace y además la configuración. Devuelve lo que no está en Modrinth y por eso no va.
#[tauri::command]
pub async fn exportar_perfil(k: K<'_>, perfil: String, archivo: PathBuf) -> Res<Vec<String>> {
    paquetes::exportar(&k.descargador, &k.rutas, &perfil, &archivo).await
}

#[tauri::command]
pub async fn mirar_enlace(k: K<'_>, texto: String) -> Res<Vistazo> {
    compartir::mirar(&k.descargador, &texto).await
}

#[tauri::command]
pub async fn traer_enlace(app: AppHandle, k: K<'_>, texto: String) -> Res<Abierto> {
    con_avance(&app, &k, async |avance| compartir::traer(&k.descargador, &k.rutas, &texto, &avance).await).await
}

/// El enlace con el que se abrió Knokim desde el navegador. Se entrega una sola vez.
#[tauri::command]
pub fn enlace_pendiente(k: K<'_>) -> Option<String> {
    k.enlace.lock().unwrap().take()
}

#[tauri::command]
pub async fn traer_servidor(app: AppHandle, k: K<'_>, proyecto: String, perfil: String) -> Res<Abierto> {
    if !perfil.is_empty() {
        k.libre(&perfil)?;
    }
    con_avance(&app, &k, async |avance| paquetes::traer_servidor(&k.descargador, &k.rutas, &proyecto, (!perfil.is_empty()).then_some(perfil.as_str()), &avance).await).await
}

/// De a una copia grande a la vez, contando cómo va.
async fn con_avance<T>(app: &AppHandle, k: &Knokim, hacer: impl AsyncFnOnce(Arc<Avance>) -> Res<T>) -> Res<T> {
    let avance = Arc::new(Avance::default());
    {
        let mut t = k.trayendo.lock().unwrap();
        if t.is_some() {
            return Err(Falla::nueva("ya_trayendo"));
        }
        *t = Some(avance.clone());
    }
    let reloj = {
        let (app, avance) = (app.clone(), avance.clone());
        tauri::async_runtime::spawn(async move {
            loop {
                let _ = app.emit("avance_traer", avance.foto());
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        })
    };
    let hecho = hacer(avance).await;
    reloj.abort();
    *k.trayendo.lock().unwrap() = None;
    hecho
}

#[tauri::command]
pub async fn planear_mods(k: K<'_>, perfil: String, pedidos: Vec<Pedido>, apagar: Vec<String>) -> Res<Plan> {
    plan::planear(&k.descargador, &k.rutas, &perfil, &pedidos, &apagar, &Avance::default()).await
}

#[tauri::command]
pub async fn aplicar_plan(k: K<'_>, perfil: String, versiones: Vec<String>, apagar: Vec<String>, dormidos: Vec<String>, loader: Option<String>) -> Res<Vec<String>> {
    k.libre(&perfil)?;
    plan::aplicar(&k.descargador, &k.rutas, &perfil, &versiones, &apagar, &dormidos, loader.as_deref(), &Avance::default()).await
}

#[tauri::command]
pub fn fijar_mod(k: K<'_>, perfil: String, archivo: String, fijo: bool) -> Res<()> {
    mods::fijar(&perfiles::carpeta(&k.rutas, &perfil)?, &archivo, fijo)
}

#[tauri::command]
pub async fn arreglar(k: K<'_>, perfil: String, arreglo: Arreglo) -> Res<()> {
    k.libre(&perfil)?;
    arreglos::aplicar(&k.descargador, &k.rutas, &perfil, &arreglo, &Avance::default()).await
}

/// Sin respuesta empieza de nuevo; con respuesta anota si la última tanda anduvo y arma la siguiente.
#[tauri::command]
pub async fn buscar_culpable(k: K<'_>, perfil: String, anduvo: Option<bool>) -> Res<mitades::Estado> {
    k.libre(&perfil)?;
    let r = k.rutas.clone();
    aparte(move || match anduvo {
        None => mitades::empezar(&r, &perfil),
        Some(a) => mitades::responder(&r, &perfil, a),
    })
    .await
}

#[tauri::command]
pub async fn dejar_de_buscar(k: K<'_>, perfil: String) -> Res<()> {
    k.libre(&perfil)?;
    let r = k.rutas.clone();
    aparte(move || mitades::terminar(&r, &perfil)).await
}

/// Los dibujos llegan en base64, de menor a mayor. Sin ninguno vuelve el ícono original.
#[tauri::command]
pub async fn poner_icono(app: AppHandle, pngs: Vec<String>) -> Res<()> {
    if pngs.len() > 12 || pngs.iter().any(|p| p.len() > 400_000) {
        return Err(Falla::nueva("interno"));
    }
    aparte(move || {
        let pngs: Vec<_> = pngs.iter().map(|p| STANDARD.decode(p).map_err(|e| Falla::nueva("interno").por(e))).collect::<Res<_>>()?;
        crate::icono::cambiar(&app, &pngs)
    })
    .await
}

#[tauri::command]
pub async fn memoria_de(k: K<'_>, perfil: String) -> Res<rendimiento::Memoria> {
    let r = k.rutas.clone();
    aparte(move || rendimiento::memoria_para(&r, &perfil)).await
}

#[tauri::command]
pub async fn listar_puntos(k: K<'_>, perfil: String) -> Res<Vec<Punto>> {
    let r = k.rutas.clone();
    aparte(move || puntos::listar(&r, &perfil)).await
}

#[tauri::command]
pub async fn volver_a_punto(k: K<'_>, perfil: String, id: String) -> Res<()> {
    k.libre(&perfil)?;
    let r = k.rutas.clone();
    aparte(move || puntos::volver(&r, &perfil, &id)).await
}

#[tauri::command]
pub async fn mirar_punto(k: K<'_>, perfil: String, id: String) -> Res<Cambios> {
    let r = k.rutas.clone();
    aparte(move || puntos::mirar(&r, &perfil, &id)).await
}

/// Lee los registros de Minecraft de esta compu. Nada de esto sale de acá.
#[tauri::command]
pub async fn ver_historial(k: K<'_>) -> Res<Vec<Partida>> {
    let r = k.rutas.clone();
    aparte(move || Ok(historial::todo(&r, &importar::carpetas())?.into_iter().map(|p| Partida { carpeta: String::new(), ..p }).collect())).await
}

#[tauri::command]
pub async fn guardar_imagen(archivo: PathBuf, png: String) -> Res<()> {
    aparte(move || {
        let b = STANDARD.decode(png).map_err(|e| Falla::nueva("interno").por(e))?;
        // El nombre lo elige la persona, pero lo que se escribe solo puede ser una imagen.
        if !b.starts_with(b"\x89PNG\r\n") || !archivo.extension().is_some_and(|e| e.eq_ignore_ascii_case("png")) {
            return Err(Falla::nueva("imagen_rota"));
        }
        Ok(std::fs::write(archivo, b)?)
    })
    .await
}

#[tauri::command]
pub async fn revisar_servidor(k: K<'_>, perfil: String, direccion: String) -> Res<Revision> {
    revision::revisar(&k.descargador, &k.rutas, &perfil, &direccion).await
}

#[tauri::command]
pub async fn preparar_servidor(app: AppHandle, k: K<'_>, perfil: String, poner: Vec<Falta>, apagar: Vec<String>) -> Res<Vec<String>> {
    k.libre(&perfil)?;
    con_avance(&app, &k, async |avance| revision::preparar(&k.descargador, &k.rutas, &perfil, &poner, &apagar, &avance).await).await
}

const CONTACTO: &str = "mailto:contacto@lu1hpf.com";

/// Los enlaces salen de textos que escribe cualquiera: solo páginas web y el mail de Knokim, nunca archivos ni programas.
#[tauri::command]
pub fn abrir_enlace(app: AppHandle, url: String) -> Res<()> {
    let correo = url.strip_prefix(CONTACTO).is_some_and(|r| r.is_empty() || r.starts_with("?subject="));
    if !correo && !url.starts_with("https://") || url.contains(|c: char| c.is_whitespace() || c.is_control() || c == '"') {
        return Err(Falla::nueva("enlace_invalido"));
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| Falla::nueva("enlace_invalido").por(e))
}

#[tauri::command]
pub async fn novedades(k: K<'_>, perfil: String) -> Res<Vec<Novedad>> {
    modrinth::reconocer(&k.descargador, &k.rutas, &perfil).await?;
    modrinth::novedades(&k.descargador, &k.rutas, &perfil).await
}

#[derive(Default, Serialize)]
pub struct Soltado {
    puestos: usize,
    /// Un modpack arma un perfil nuevo: eso lo sigue la interfaz, que muestra cómo va.
    paquete: Option<PathBuf>,
    /// Había un datapack y no se sabe para qué mundo.
    sin_mundo: bool,
}

/// Lo que se suelta arriba de la ventana o se elige de la compu: cada archivo va a su lugar por lo que tiene adentro.
#[tauri::command]
pub async fn soltar(k: K<'_>, perfil: String, archivos: Vec<PathBuf>, mundo: String) -> Res<Soltado> {
    k.libre(&perfil)?;
    let (c, r, id) = (perfiles::carpeta(&k.rutas, &perfil)?, k.rutas.clone(), perfil.clone());
    let n = aparte(move || {
        let mut n = Soltado::default();
        for a in archivos {
            let nombre = a.file_name().unwrap_or_default().to_string_lossy().into_owned();
            if mods::es_mod(&nombre) {
                mods::leer_ficha(&a)?;
                std::fs::create_dir_all(c.join("juego").join("mods"))?;
                std::fs::copy(&a, mods::ruta(&c, &nombre)?)?;
                n.puestos += 1;
                continue;
            }
            match contenido::que_es(&a) {
                Some(Clase::Paquete) => n.paquete = Some(a),
                Some(Clase::Datos) if mundo.is_empty() => n.sin_mundo = true,
                Some(c) => {
                    contenido::sumar(&r, &id, c, &mundo, &a)?;
                    n.puestos += 1;
                }
                None => {}
            }
        }
        Ok(n)
    })
    .await?;
    // Sin internet igual quedan puestos: solo falta saber de dónde vienen.
    let _ = modrinth::reconocer(&k.descargador, &k.rutas, &perfil).await;
    let _ = contenido::reconocer(&k.descargador, &k.rutas, &perfil).await;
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

#[derive(Serialize)]
pub struct Foto {
    perfil: String,
    archivo: String,
    /// Segundos desde 1970.
    fecha: u64,
}

/// Las capturas de todos los perfiles, de la más nueva a la más vieja.
#[tauri::command]
pub async fn album(k: K<'_>) -> Res<Vec<Foto>> {
    let r = k.rutas.clone();
    aparte(move || {
        let mut v = vec![];
        for p in perfiles::todos(&r)? {
            let c = perfiles::carpeta_juego(&r, &p.id)?.join("screenshots");
            v.extend(imagenes(&c).into_iter().map(|archivo| {
                let fecha = c.join(&archivo).metadata().and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs());
                Foto { perfil: p.id.clone(), archivo, fecha }
            }));
        }
        v.sort_by_key(|f| std::cmp::Reverse(f.fecha));
        Ok(v)
    })
    .await
}

fn captura(k: &Knokim, perfil: &str, archivo: &str) -> Res<PathBuf> {
    let p = dentro(&perfiles::carpeta_juego(&k.rutas, perfil)?.join("screenshots"), archivo)?;
    if p.is_file() { Ok(p) } else { Err(Falla::nueva("no_existe")) }
}

/// Va a la papelera de Windows.
#[tauri::command]
pub async fn quitar_foto(k: K<'_>, perfil: String, archivo: String) -> Res<()> {
    let p = captura(&k, &perfil, &archivo)?;
    aparte(move || copias::a_la_papelera(&p)).await
}

#[tauri::command]
pub fn mostrar_foto(app: AppHandle, k: K<'_>, perfil: String, archivo: String) -> Res<()> {
    app.opener().reveal_item_in_dir(captura(&k, &perfil, &archivo)?).map_err(|e| Falla::nueva("archivo").por(e))
}

#[tauri::command]
pub async fn lugares_copia(k: K<'_>) -> Res<Vec<knokim_nucleo::sistema::Lugar>> {
    let r = k.rutas.clone();
    aparte(move || Ok(copias::lugares(&r))).await
}

#[tauri::command]
pub async fn ver_copias(k: K<'_>, carpeta: PathBuf) -> Res<Vec<Guardado>> {
    let r = k.rutas.clone();
    aparte(move || copias::sirve(&r, &carpeta).map(|()| copias::listar(&carpeta))).await
}

#[tauri::command]
pub async fn copiar_mundos(app: AppHandle, k: K<'_>, carpeta: PathBuf, perfil: Option<String>, cuantas: usize) -> Res<Hecho> {
    if k.partida.lock().unwrap().is_some() {
        return Err(Falla::nueva("ya_hay_partida"));
    }
    let r = k.rutas.clone();
    aparte(move || copias::copiar(&r, &carpeta, perfil.as_deref(), cuantas.clamp(1, 50), |van, total, nombre| {
        let _ = app.emit("avance_copia", serde_json::json!({ "van": van, "total": total, "nombre": nombre }));
    }))
    .await
}

#[tauri::command]
pub async fn traer_copia(k: K<'_>, carpeta: PathBuf, id: String, mundo: String, archivo: String, perfil: String) -> Res<String> {
    k.libre(&perfil)?;
    let r = k.rutas.clone();
    aparte(move || copias::traer(&r, &carpeta, &id, &mundo, &archivo, &perfil)).await
}

#[tauri::command]
pub fn abrir_copias(app: AppHandle, k: K<'_>, carpeta: PathBuf) -> Res<()> {
    copias::sirve(&k.rutas, &carpeta)?;
    let c = copias::raiz(&carpeta);
    std::fs::create_dir_all(&c)?;
    app.opener().open_path(c.to_string_lossy(), None::<&str>).map_err(|e| Falla::nueva("archivo").por(e))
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

/// Suma lo que haya en una carpeta elegida a mano. Las posiciones de antes no cambian, porque la pantalla ya las usa.
#[tauri::command]
pub async fn mirar_carpeta(k: K<'_>, carpeta: PathBuf) -> Res<Vec<Propuesta>> {
    let ultima = versiones::catalogo(&k.descargador, &k.rutas).await.map(|c| c.latest.release).unwrap_or_default();
    let nuevas = aparte(move || Ok(importar::buscar_en(&carpeta, &ultima))).await?;
    let mut v = k.propuestas.lock().unwrap();
    for n in nuevas {
        if !v.iter().any(|p| p.origen == n.origen && p.mc == n.mc && p.loader == n.loader) {
            v.push(n);
        }
    }
    Ok(v.clone())
}

#[tauri::command]
pub async fn traer(app: AppHandle, k: K<'_>, elecciones: Vec<Eleccion>) -> Res<Vec<Perfil>> {
    let (r, v) = (k.rutas.clone(), k.propuestas.lock().unwrap().clone());
    con_avance(&app, &k, async |avance| aparte(move || importar::traer(&r, &v, &elecciones, &avance)).await).await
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

/// La página que ve el navegador al volver de Microsoft. La sirve esta PC, así que la foto va adentro.
#[derive(serde::Deserialize)]
pub struct Vuelta {
    idioma: String,
    foto: String,
    acento: String,
    sobre: String,
    titulo: String,
    texto: String,
    titulo_no: String,
    texto_no: String,
    boton: String,
}

impl Vuelta {
    fn pagina(&self, app: &AppHandle, entro: bool) -> String {
        let limpio = |x: &str| x.replace('&', "&amp;").replace('<', "&lt;").replace('"', "&quot;");
        let simple = |x: &str| x.chars().filter(|c| c.is_ascii_alphanumeric() || matches!(c, '#' | '-')).collect::<String>();
        let foto = app.asset_resolver().get(format!("escenas/{}.webp", simple(&self.foto))).map(|a| format!("data:image/webp;base64,{}", STANDARD.encode(a.bytes))).unwrap_or_default();
        let (titulo, texto) = if entro { (&self.titulo, &self.texto) } else { (&self.titulo_no, &self.texto_no) };
        include_str!("vuelta.html")
            .replace("{idioma}", &simple(&self.idioma))
            .replace("{acento}", &simple(&self.acento))
            .replace("{sobre}", &simple(&self.sobre))
            .replace("{titulo}", &limpio(titulo))
            .replace("{texto}", &limpio(texto))
            .replace("{boton}", &limpio(&self.boton))
            .replace("{foto}", &foto)
    }
}

#[tauri::command]
pub async fn entrar_cuenta(app: AppHandle, k: K<'_>, vuelta: Vuelta) -> Res<Vec<Vista>> {
    let abrir = |u: &str| {
        // Las pruebas hacen de navegador: leen la dirección de un archivo.
        #[cfg(debug_assertions)]
        if let Some(f) = std::env::var_os("KNOKIM_NAVEGADOR") {
            return Ok(std::fs::write(f, u)?);
        }
        app.opener().open_url(u, None::<&str>).map_err(|e| Falla::nueva("archivo").por(e))
    };
    let r = k.cuentas.entrar(abrir, |entro| vuelta.pagina(&app, entro)).await;
    // También si falló: el motivo se lee en Knokim y la persona está mirando el navegador.
    crate::ventana::mostrar(&app);
    r?;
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
pub struct Skins {
    mias: Vec<Skin>,
    clasicas: Vec<String>,
}

#[tauri::command]
pub async fn ver_skins(k: K<'_>) -> Res<Skins> {
    let r = k.rutas.clone();
    aparte(move || Ok(Skins { mias: skins::listar(&r), clasicas: skins::clasicas(&r) })).await
}

#[tauri::command]
pub async fn sumar_skins(k: K<'_>, archivos: Vec<PathBuf>) -> Res<Vec<Skin>> {
    let r = k.rutas.clone();
    aparte(move || archivos.iter().map(|a| skins::sumar_archivo(&r, a)).collect()).await
}

#[tauri::command]
pub async fn skin_de_jugador(k: K<'_>, nombre: String) -> Res<Skin> {
    skins::de_jugador(&k.descargador, &k.rutas, &nombre).await
}

#[tauri::command]
pub fn cambiar_skin(k: K<'_>, archivo: String, nombre: String, fina: bool) -> Res<()> {
    skins::cambiar(&k.rutas, &archivo, &nombre, fina)
}

#[tauri::command]
pub async fn quitar_skin(k: K<'_>, archivo: String) -> Res<()> {
    let r = k.rutas.clone();
    aparte(move || skins::quitar(&r, &archivo)).await
}

#[tauri::command]
pub async fn textura(k: K<'_>, url: String) -> Res<String> {
    skins::textura(&k.descargador, &k.rutas, &url).await
}

#[tauri::command]
pub async fn mirar_cuenta(k: K<'_>) -> Res<Vec<Vista>> {
    k.cuentas.actualizar().await?;
    k.cuentas.ver()
}

#[tauri::command]
pub async fn poner_skin(k: K<'_>, archivo: String, fina: bool) -> Res<Vec<Vista>> {
    k.cuentas.poner_skin(skins::leer(&k.rutas, &archivo)?, fina).await?;
    k.cuentas.ver()
}

#[tauri::command]
pub async fn poner_capa(k: K<'_>, id: Option<String>) -> Res<Vec<Vista>> {
    k.cuentas.poner_capa(id.as_deref()).await?;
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
        Ok(Espacio { perfiles: p(&r.perfiles()), juego: p(&r.juego()), java: p(&r.java()), temporal: p(&r.temporal()), libre: knokim_nucleo::sistema::espacio_libre(&r.base).unwrap_or(0) })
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
