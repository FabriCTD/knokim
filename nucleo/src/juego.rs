use crate::{
    Falla, Res,
    versiones::{Argumento, Preparada, Valor, cumple},
};
use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    process::Stdio,
};
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM},
    UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, SetWindowTextW},
};

pub const SIN_CONSOLA: u32 = 0x0800_0000;

#[derive(Clone)]
pub struct Sesion {
    pub nombre: String,
    pub uuid: String,
    pub token: String,
    pub xuid: String,
    pub demo: bool,
}

impl Sesion {
    /// Modo de prueba que trae el propio juego para quien no lo compró.
    #[cfg(feature = "demo")]
    pub fn demo() -> Self {
        Self { nombre: "Player".into(), uuid: "00000000000000000000000000000000".into(), token: "0".into(), xuid: "0".into(), demo: true }
    }
}

#[derive(Debug, Clone)]
pub enum Entrada {
    Menu,
    Mundo(String),
    Servidor(String),
}

pub struct Pedido<'a> {
    pub java: &'a Path,
    pub carpeta: &'a Path,
    pub sesion: &'a Sesion,
    pub memoria_mb: u32,
    pub entrada: Entrada,
    pub java_extra: &'a [String],
    pub ventana: Ventana,
}

#[derive(Debug, Clone, Copy, Default)]
pub enum Ventana {
    #[default]
    Normal,
    Medida(u32, u32),
    Completa,
}

pub struct Abierto {
    pub memoria_mb: u32,
    pub proceso: tokio::process::Child,
    pub salida: PathBuf,
}

/// Arma los argumentos sin abrir nada, así se puede probar.
pub fn argumentos(p: &Preparada, q: &Pedido<'_>) -> Res<Vec<String>> {
    let v = &p.version;
    // El modo demo existe desde la 1.3.1. Antes de esa, abrir sin cuenta sería regalar el juego completo.
    if q.sesion.demo && v.release_time.as_deref().is_none_or(|f| f < "2012-07-31") {
        return Err(Falla::nueva("hace_falta_cuenta").con("version", &v.id));
    }
    let ruta = |x: &Path| x.to_string_lossy().into_owned();
    let clases = p.camino_clases.iter().map(|x| ruta(x)).collect::<Vec<_>>().join(";");
    let base = p.camino_clases.last().and_then(|j| j.ancestors().nth(3)).ok_or_else(|| Falla::nueva("interno"))?;
    let quick = q.carpeta.join("quickPlay").join("knokim.json");
    let (mundo, servidor) = match &q.entrada {
        Entrada::Menu => ("", ""),
        Entrada::Mundo(m) => (m.as_str(), ""),
        Entrada::Servidor(s) => ("", s.as_str()),
    };
    let cambios: BTreeMap<&str, String> = BTreeMap::from([
        ("auth_player_name", q.sesion.nombre.clone()),
        ("auth_uuid", q.sesion.uuid.clone()),
        ("auth_access_token", q.sesion.token.clone()),
        ("auth_session", format!("token:{}:{}", q.sesion.token, q.sesion.uuid)),
        ("auth_xuid", q.sesion.xuid.clone()),
        ("clientid", "0".into()),
        ("user_type", "msa".into()),
        ("user_properties", "{}".into()),
        ("version_name", v.id.clone()),
        ("version_type", v.tipo.clone().unwrap_or_else(|| "release".into())),
        ("game_directory", ruta(q.carpeta)),
        ("assets_root", ruta(&p.recursos)),
        ("game_assets", ruta(&p.recursos)),
        ("assets_index_name", v.asset_index.as_ref().and_then(|a| a.id.clone()).or(v.assets.clone()).unwrap_or_default()),
        ("natives_directory", ruta(&p.nativas)),
        ("library_directory", ruta(&base.join("libraries"))),
        ("classpath_separator", ";".into()),
        ("classpath", clases),
        ("launcher_name", "Knokim".into()),
        ("launcher_version", env!("CARGO_PKG_VERSION").into()),
        ("quickPlayPath", ruta(&quick)),
        ("quickPlaySingleplayer", mundo.into()),
        ("quickPlayMultiplayer", servidor.into()),
    ]);
    let opciones = BTreeMap::from([
        ("is_demo_user", q.sesion.demo),
        ("has_quick_plays_support", !mundo.is_empty() || !servidor.is_empty()),
        ("is_quick_play_singleplayer", !mundo.is_empty()),
        ("is_quick_play_multiplayer", !servidor.is_empty()),
    ]);
    let juntar = |lista: &[Argumento]| -> Vec<String> {
        lista
            .iter()
            .flat_map(|a| match a {
                Argumento::Fijo(s) => vec![s.clone()],
                Argumento::Segun { rules, value } if cumple(rules, &opciones) => match value {
                    Valor::Uno(s) => vec![s.clone()],
                    Valor::Varios(s) => s.clone(),
                },
                Argumento::Segun { .. } => vec![],
            })
            .map(|s| reemplazar(&s, &cambios))
            .collect()
    };

    let mut a = vec![format!("-Xmx{}M", q.memoria_mb), format!("-Xms{}M", q.memoria_mb.min(1024))];
    // Java 8 no conoce esta opción y no abriría.
    if v.java_version.as_ref().is_some_and(|j| j.major_version >= 9) {
        a.push(format!("-Xlog:gc:file={}:none:filecount=0", crate::rendimiento::REGISTRO_MEMORIA));
    }
    a.extend(q.java_extra.iter().cloned());
    a.extend(p.registro.clone());
    let nuevos = v.arguments.clone().unwrap_or_default();
    if nuevos.jvm.is_empty() {
        let viejos = ["-Djava.library.path=${natives_directory}", "-Dminecraft.launcher.brand=${launcher_name}", "-cp", "${classpath}"];
        a.extend(viejos.iter().map(|s| reemplazar(s, &cambios)));
    } else {
        a.extend(juntar(&nuevos.jvm));
    }
    a.push(v.main_class.clone().ok_or_else(|| Falla::nueva("datos_rotos").con("version", &v.id))?);
    match &v.minecraft_arguments {
        Some(m) if nuevos.game.is_empty() => {
            a.extend(m.split_whitespace().map(|s| reemplazar(s, &cambios)));
            if q.sesion.demo {
                a.push("--demo".into());
            }
        }
        _ => a.extend(juntar(&nuevos.game)),
    }
    match q.ventana {
        Ventana::Normal => {}
        Ventana::Medida(w, h) => a.extend(["--width".into(), w.to_string(), "--height".into(), h.to_string()]),
        Ventana::Completa => a.push("--fullscreen".into()),
    }
    if !servidor.is_empty() && !a.iter().any(|x| x == "--quickPlayMultiplayer") {
        let (host, puerto) = servidor.rsplit_once(':').unwrap_or((servidor, "25565"));
        a.extend(["--server", host, "--port", puerto].map(String::from));
    }
    Ok(a)
}

fn reemplazar(s: &str, cambios: &BTreeMap<&str, String>) -> String {
    let mut sale = String::with_capacity(s.len());
    let mut resto = s;
    // Una sola pasada: un valor que contenga `${` no se vuelve a interpretar.
    while let Some(i) = resto.find("${") {
        sale.push_str(&resto[..i]);
        let Some(f) = resto[i..].find('}') else { break };
        let clave = &resto[i + 2..i + f];
        match cambios.get(clave) {
            Some(v) => sale.push_str(v),
            None => sale.push_str(&resto[i..=i + f]),
        }
        resto = &resto[i + f + 1..];
    }
    sale.push_str(resto);
    sale
}

pub fn abrir(p: &Preparada, q: &Pedido<'_>) -> Res<Abierto> {
    std::fs::create_dir_all(q.carpeta.join("logs"))?;
    if p.recursos_en_perfil {
        copiar_faltantes(&p.recursos, &q.carpeta.join("resources"))?;
    }
    if let Some(jar) = p.camino_clases.last() {
        // Si no sale, el juego abre igual: a lo sumo descarta una textura.
        let _ = crate::contenido::afinar(q.carpeta, jar);
    }
    let args = argumentos(p, q)?;
    let salida = q.carpeta.join("logs").join("knokim-salida.log");
    let f = std::fs::File::create(&salida)?;
    let proceso = tokio::process::Command::new(q.java)
        .args(&args)
        .current_dir(q.carpeta)
        .stdin(Stdio::null())
        .stdout(f.try_clone()?)
        .stderr(f)
        .creation_flags(SIN_CONSOLA)
        .spawn()
        .map_err(|e| Falla::nueva("java_no_abre").por(e))?;
    Ok(Abierto { memoria_mb: q.memoria_mb, proceso, salida })
}

fn copiar_faltantes(de: &Path, a: &Path) -> Res<()> {
    std::fs::create_dir_all(a)?;
    for e in std::fs::read_dir(de)? {
        let e = e?;
        let destino = a.join(e.file_name());
        if e.file_type()?.is_dir() {
            copiar_faltantes(&e.path(), &destino)?;
        } else if !destino.exists() {
            std::fs::copy(e.path(), destino)?;
        }
    }
    Ok(())
}

const FIRMA: &str = " - Knokim";

/// Agrega el nombre al título de las ventanas del juego. Minecraft lo reescribe al entrar a un mundo: hay que repetirlo.
pub fn firmar_ventanas(pid: u32) {
    unsafe extern "system" fn firmar(v: HWND, pid: LPARAM) -> i32 {
        let mut suyo = 0;
        // SAFETY: `suyo` vive toda la llamada y una ventana que ya no existe solo devuelve error.
        unsafe { GetWindowThreadProcessId(v, &mut suyo) };
        if suyo as LPARAM != pid || unsafe { IsWindowVisible(v) } == 0 {
            return 1;
        }
        let mut b = [0u16; 512];
        // SAFETY: se pasa el largo real del espacio reservado.
        let n = unsafe { GetWindowTextW(v, b.as_mut_ptr(), b.len() as i32) };
        let titulo = String::from_utf16_lossy(&b[..n.max(0) as usize]);
        if !titulo.trim().is_empty() && !titulo.ends_with(FIRMA) {
            let nuevo: Vec<u16> = format!("{titulo}{FIRMA}").encode_utf16().chain([0]).collect();
            // SAFETY: el texto termina en cero y vive toda la llamada.
            unsafe { SetWindowTextW(v, nuevo.as_ptr()) };
        }
        1
    }
    // SAFETY: la función es válida durante toda la llamada y `pid` viaja como número.
    unsafe { EnumWindows(Some(firmar), pid as LPARAM) };
}

/// El título de la ventana del juego, para comprobarlo en las pruebas.
#[cfg(feature = "demo")]
pub fn titulo(pid: u32) -> Option<String> {
    unsafe extern "system" fn mirar(v: HWND, dato: LPARAM) -> i32 {
        // SAFETY: `dato` apunta a la dupla de abajo, que vive mientras dura EnumWindows.
        let b = unsafe { &mut *(dato as *mut (u32, Option<String>)) };
        let (mut suyo, mut t) = (0, [0u16; 512]);
        unsafe { GetWindowThreadProcessId(v, &mut suyo) };
        if suyo == b.0 && unsafe { IsWindowVisible(v) } != 0 {
            let n = unsafe { GetWindowTextW(v, t.as_mut_ptr(), t.len() as i32) };
            b.1 = Some(String::from_utf16_lossy(&t[..n.max(0) as usize])).filter(|x| !x.is_empty());
        }
        i32::from(b.1.is_none())
    }
    let mut b = (pid, None);
    // SAFETY: la función y el puntero son válidos durante toda la llamada.
    unsafe { EnumWindows(Some(mirar), &mut b as *mut (u32, Option<String>) as LPARAM) };
    b.1
}

/// Dice si el proceso ya mostró una ventana.
pub fn tiene_ventana(pid: u32) -> bool {
    struct Busca {
        pid: u32,
        esta: bool,
    }
    unsafe extern "system" fn mirar(v: HWND, dato: LPARAM) -> i32 {
        // SAFETY: `dato` apunta a `Busca`, que vive mientras dura EnumWindows.
        let b = unsafe { &mut *(dato as *mut Busca) };
        let mut suyo = 0;
        unsafe { GetWindowThreadProcessId(v, &mut suyo) };
        if suyo == b.pid && unsafe { IsWindowVisible(v) } != 0 {
            b.esta = true;
        }
        1
    }
    let mut b = Busca { pid, esta: false };
    // SAFETY: la función y el puntero son válidos durante toda la llamada.
    unsafe { EnumWindows(Some(mirar), &mut b as *mut Busca as LPARAM) };
    b.esta
}
