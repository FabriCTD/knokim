//! Lo que solo sabe hacer Linux.
use super::{Lugar, Pc};
use crate::{Falla, Res, rutas::escribir};
use aes_gcm::{Aes256Gcm, KeyInit, aead::Aead};
use std::{
    collections::HashMap,
    ffi::CString,
    os::unix::{ffi::OsStrExt, fs::{MetadataExt, PermissionsExt}},
    path::{Path, PathBuf},
};

/// Como lo nombran los archivos de Mojang.
pub const MOJANG: &str = "linux";
pub const JAVA_DE_MOJANG: &str = "linux";
pub const JAVA: &str = "java";
/// El que escribe en la consola, para los instaladores.
pub const JAVA_CON_TEXTO: &str = "java";
pub const ENTRE_CLASES: &str = ":";
pub const NATIVA: &str = ".so";

pub fn sin_consola(_: &mut tokio::process::Command) {}

pub fn hacer_ejecutable(p: &Path) -> Res<()> {
    let mut permisos = p.metadata()?.permissions();
    permisos.set_mode(permisos.mode() | 0o755);
    Ok(std::fs::set_permissions(p, permisos)?)
}

fn casa() -> Option<PathBuf> {
    std::env::var_os("HOME").map(PathBuf::from).filter(|c| c.is_absolute())
}

pub fn datos() -> Option<PathBuf> {
    std::env::var_os("XDG_DATA_HOME").map(PathBuf::from).filter(|c| c.is_absolute()).or_else(|| Some(casa()?.join(".local/share")))
}

/// Cada programa de Flatpak ve su propia carpeta de datos.
fn flatpak(programa: &str) -> Option<PathBuf> {
    Some(casa()?.join(".var/app").join(programa))
}

/// Las carpetas donde los otros launchers guardan la suya.
pub fn datos_de_otros() -> Vec<PathBuf> {
    let suyas = ["org.prismlauncher.PrismLauncher", "com.modrinth.ModrinthApp", "com.atlauncher.ATLauncher", "io.gdevs.GDLauncher"];
    datos().into_iter().chain(suyas.iter().filter_map(|p| Some(flatpak(p)?.join("data")))).collect()
}

pub fn minecraft_oficial() -> Vec<PathBuf> {
    [casa(), flatpak("com.mojang.Minecraft"), flatpak("com.mojang.Minecraft").map(|f| f.join("data"))].into_iter().flatten().map(|c| c.join(".minecraft")).collect()
}

pub fn curseforge() -> Option<PathBuf> {
    casa().map(|c| c.join("Documents/curseforge/minecraft"))
}

/// Si el juego que abrió Knokim sigue andando. El número solo no alcanza: Linux los vuelve a usar.
pub fn en_uso(registro: &Path, pid: u32) -> bool {
    let salida = PathBuf::from(format!("/proc/{pid}/fd/1"));
    pid != 0 && std::fs::read_link(salida).is_ok_and(|p| p == registro)
}

/// Año, mes, día, hora, minuto y segundo de acá.
pub fn hora_local(segundos: u64) -> Option<[u32; 6]> {
    let t = libc::time_t::try_from(segundos).ok()?;
    // SAFETY: `tm` es una estructura de números y un puntero que puede ser nulo; los dos punteros viven toda la llamada.
    let mut l: libc::tm = unsafe { std::mem::zeroed() };
    if unsafe { libc::localtime_r(&t, &mut l) }.is_null() {
        return None;
    }
    Some([l.tm_year + 1900, l.tm_mon + 1, l.tm_mday, l.tm_hour, l.tm_min, l.tm_sec].map(|n| n as u32))
}

/// La clave queda en el llavero del escritorio. Sin llavero va en un archivo que solo puede leer la persona, que es lo que hay.
fn clave(cuentas: &Path) -> Res<[u8; 32]> {
    let archivo = cuentas.with_extension("clave");
    if let Some(k) = std::fs::read(&archivo).ok().and_then(|b| b.try_into().ok()) {
        return Ok(k);
    }
    // Las pruebas usan otra carpeta de datos y no tocan el llavero de nadie.
    let con_llavero = !cfg!(test) && std::env::var_os("KNOKIM_DATOS").is_none();
    // El llavero espera respuestas a su manera y adentro de tokio se trabaría.
    if con_llavero && let Some(k) = std::thread::spawn(del_llavero).join().ok().and_then(|r| r.inspect_err(|e| eprintln!("llavero: {e}")).ok()) {
        return Ok(k);
    }
    let k = nueva()?;
    escribir(&archivo, &[])?;
    std::fs::set_permissions(&archivo, std::fs::Permissions::from_mode(0o600))?;
    std::fs::write(&archivo, k)?;
    Ok(k)
}

fn nueva() -> Res<[u8; 32]> {
    let mut k = [0; 32];
    getrandom::fill(&mut k).map_err(|e| Falla::nueva("interno").por(e))?;
    Ok(k)
}

fn del_llavero() -> Result<[u8; 32], Box<dyn std::error::Error + Send + Sync>> {
    use secret_service::{EncryptionType, blocking::SecretService};
    let s = SecretService::connect(EncryptionType::Dh)?;
    let c = s.get_default_collection()?;
    if c.is_locked()? {
        c.unlock()?;
    }
    let cual = HashMap::from([("application", "knokim"), ("que", "cuentas")]);
    if let Some(i) = c.search_items(cual.clone())?.first() {
        return i.get_secret()?.try_into().map_err(|_| "la clave guardada no sirve".into());
    }
    let k = nueva().map_err(|e| e.to_string())?;
    c.create_item("Knokim", cual, &k, true, "application/octet-stream")?;
    Ok(k)
}

const SAL: usize = 12;

pub fn cifrar(cuentas: &Path, datos: &[u8], ida: bool) -> Res<Vec<u8>> {
    let mal = || Falla::nueva("no_descifra");
    let c = Aes256Gcm::new_from_slice(&clave(cuentas)?).map_err(|_| mal())?;
    if ida {
        let mut sal = [0; SAL];
        getrandom::fill(&mut sal).map_err(|e| Falla::nueva("interno").por(e))?;
        let cuerpo = c.encrypt(&sal.into(), datos).map_err(|_| mal())?;
        return Ok([sal.as_slice(), &cuerpo].concat());
    }
    let (sal, cuerpo) = datos.split_first_chunk::<SAL>().ok_or_else(mal)?;
    c.decrypt(&(*sal).into(), cuerpo).map_err(|_| mal())
}

pub fn espacio_libre(p: &Path) -> Option<u64> {
    let ruta = CString::new(p.as_os_str().as_bytes()).ok()?;
    // SAFETY: la ruta termina en cero y `s` vive toda la llamada.
    let mut s: libc::statvfs = unsafe { std::mem::zeroed() };
    (unsafe { libc::statvfs(ruta.as_ptr(), &mut s) } == 0).then(|| s.f_bavail * s.f_frsize)
}

fn leer(p: impl AsRef<Path>) -> String {
    std::fs::read_to_string(p).unwrap_or_default().trim().to_owned()
}

fn hijos(c: &str) -> Vec<PathBuf> {
    std::fs::read_dir(c).into_iter().flatten().flatten().map(|e| e.path()).collect()
}

fn campo(texto: &str, clave: &str) -> Option<String> {
    texto.lines().find_map(|l| l.split_once(':').filter(|(k, _)| k.trim() == clave)).map(|(_, v)| v.trim().to_owned())
}

pub fn mirar_pc() -> Pc {
    let mut placas: Vec<String> = hijos("/proc/driver/nvidia/gpus").iter().filter_map(|g| campo(&leer(g.join("information")), "Model")).collect();
    let mut dedicada = !placas.is_empty();
    let mut medida = (0, 0);
    for c in hijos("/sys/class/drm") {
        if let Some((w, h)) = leer(c.join("modes")).lines().next().and_then(|l| l.split_once('x')).and_then(|(w, h)| Some((w.parse().ok()?, h.parse().ok()?))) {
            medida = medida.max((w, h));
        }
        // Las integradas de AMD informan la poca memoria que les reserva la PC.
        let propia: u64 = leer(c.join("device/mem_info_vram_total")).parse().unwrap_or(0);
        dedicada |= propia > 3 << 30;
        let marca = match leer(c.join("device/vendor")).as_str() {
            "0x1002" => "AMD Radeon",
            "0x8086" => "Intel",
            _ => continue,
        };
        if !placas.iter().any(|p| p == marca) {
            placas.push(marca.into());
        }
    }
    Pc {
        procesador: campo(&leer("/proc/cpuinfo"), "model name").unwrap_or_default(),
        placas,
        dedicada,
        memoria_mb: memoria_pc().0,
        hz: 0,
        ancho: medida.0,
        alto: medida.1,
        bateria: hijos("/sys/class/power_supply").iter().any(|p| leer(p.join("type")) == "Battery" && leer(p.join("scope")) != "Device"),
    }
}

/// Total y libre, en MB.
pub fn memoria_pc() -> (u32, u32) {
    let t = leer("/proc/meminfo");
    let mb = |k: &str| campo(&t, k)?.split(' ').next()?.parse::<u32>().ok().map(|n| n >> 10);
    (mb("MemTotal").unwrap_or(8192), mb("MemAvailable").unwrap_or(4096))
}

pub fn idioma_del_sistema() -> String {
    ["LC_ALL", "LC_MESSAGES", "LANG"].iter().filter_map(|k| std::env::var(k).ok()).find(|v| !v.is_empty()).unwrap_or_default()
}

/// Dropbox y los otros discos. OneDrive y Google Drive no tienen programa oficial para Linux.
pub fn lugares(base: &Path, aire: u64) -> Vec<Lugar> {
    let mut v = vec![];
    let dropbox = casa().and_then(|c| std::fs::read(c.join(".dropbox/info.json")).ok()).and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok());
    if let Some(p) = dropbox.and_then(|j| j["personal"]["path"].as_str().map(PathBuf::from)).filter(|p| p.is_dir()) {
        v.push(Lugar { que: "dropbox", carpeta: p });
    }
    let disco = |p: &Path| p.ancestors().find_map(|a| a.metadata().ok()).map(|m| m.dev());
    let mut vistos = vec![disco(base)];
    for l in leer("/proc/mounts").lines() {
        let mut partes = l.split(' ');
        let (Some(cual), Some(donde)) = (partes.next(), partes.next()) else { continue };
        // Los espacios de la ruta vienen escritos así.
        let p = PathBuf::from(donde.replace("\\040", " "));
        if !cual.starts_with("/dev/") || !["/media", "/run/media", "/mnt"].iter().any(|d| p.starts_with(d)) || vistos.contains(&disco(&p)) {
            continue;
        }
        vistos.push(disco(&p));
        if espacio_libre(&p).is_some_and(|l| l > aire) {
            v.push(Lugar { que: "disco", carpeta: p });
        }
    }
    v
}

/// En Wayland un programa no puede tocar las ventanas de otro.
pub fn firmar_ventanas(_: u32) {}

/// Tampoco las puede ver: la pista es lo que el juego escribe justo al abrir la suya.
pub fn tiene_ventana(_: u32, registro: &Path) -> bool {
    let t = std::fs::read(registro).unwrap_or_default();
    let dice = |x: &str| t.windows(x.len()).any(|v| v == x.as_bytes());
    dice("Backend library: LWJGL") || dice("LWJGL Version: ") || dice("LWJGL version ")
}

#[cfg(feature = "demo")]
pub fn titulo(_: u32) -> Option<String> {
    None
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn cifra_y_la_clave_es_solo_de_quien_la_hizo() {
        let t = tempfile::tempdir().unwrap();
        let a = t.path().join("cuentas.bin");
        let b = cifrar(&a, b"hola", true).unwrap();
        assert!(!b.windows(4).any(|x| x == b"hola"));
        assert_eq!(cifrar(&a, &b, false).unwrap(), b"hola");
        assert!(cifrar(&a, &b[..b.len() - 1], false).is_err());
        assert_eq!(t.path().join("cuentas.clave").metadata().unwrap().permissions().mode() & 0o777, 0o600);
    }

    #[test]
    fn reconoce_el_juego_por_donde_escribe() {
        let t = tempfile::tempdir().unwrap();
        let p = t.path().canonicalize().unwrap().join("salida.log");
        let mut h = std::process::Command::new("sleep").arg("5").stdout(std::fs::File::create(&p).unwrap()).spawn().unwrap();
        assert!(en_uso(&p, h.id()));
        assert!(!en_uso(&p, std::process::id()));
        h.kill().unwrap();
        h.wait().unwrap();
        assert!(!en_uso(&p, h.id()));
    }
}
