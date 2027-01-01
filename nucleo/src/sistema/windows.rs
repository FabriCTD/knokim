//! Lo que solo sabe hacer Windows.
use super::{Lugar, Pc};
use crate::{Falla, Res};
use std::path::{Path, PathBuf};
use windows_sys::Win32::{
    Foundation::{FILETIME, HWND, LPARAM, LocalFree, SYSTEMTIME},
    Globalization::GetUserDefaultLocaleName,
    Graphics::Gdi::{DEVMODEW, DISPLAY_DEVICEW, ENUM_CURRENT_SETTINGS, EnumDisplayDevicesW, EnumDisplaySettingsW},
    Security::Cryptography::{CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData},
    Storage::FileSystem::{GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives},
    System::{
        Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
        Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW},
        SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX},
        Time::{FileTimeToSystemTime, SystemTimeToTzSpecificLocalTime},
    },
    UI::WindowsAndMessaging::{EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, SetWindowTextW},
};

/// Como lo nombran los archivos de Mojang.
pub const MOJANG: &str = "windows";
pub const JAVA_DE_MOJANG: &str = "windows-x64";
pub const JAVA: &str = "javaw.exe";
/// El que escribe en la consola, para los instaladores.
pub const JAVA_CON_TEXTO: &str = "java.exe";
pub const ENTRE_CLASES: &str = ";";
pub const NATIVA: &str = ".dll";
const SIN_CONSOLA: u32 = 0x0800_0000;

pub fn sin_consola(c: &mut tokio::process::Command) {
    c.creation_flags(SIN_CONSOLA);
}

/// Windows decide por la extensión: no hay permiso que dar.
pub fn hacer_ejecutable(_: &Path) -> Res<()> {
    Ok(())
}

pub fn datos() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(PathBuf::from)
}

/// Las carpetas donde los otros launchers guardan la suya.
pub fn datos_de_otros() -> Vec<PathBuf> {
    datos().into_iter().collect()
}

pub fn minecraft_oficial() -> Vec<PathBuf> {
    datos().map(|d| d.join(".minecraft")).into_iter().collect()
}

pub fn curseforge() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").map(|d| PathBuf::from(d).join("curseforge/minecraft"))
}

/// El juego tiene tomado su registro mientras está abierto.
pub fn en_uso(registro: &Path, _pid: u32) -> bool {
    use std::os::windows::fs::OpenOptionsExt;
    registro.exists() && std::fs::OpenOptions::new().read(true).share_mode(0).open(registro).is_err()
}

/// Año, mes, día, hora, minuto y segundo de acá.
pub fn hora_local(segundos: u64) -> Option<[u32; 6]> {
    // Windows cuenta de a 100 nanosegundos desde 1601.
    let n = (segundos + 11_644_473_600) * 10_000_000;
    let f = FILETIME { dwLowDateTime: n as u32, dwHighDateTime: (n >> 32) as u32 };
    // SAFETY: son estructuras de números: en cero son válidas y viven toda la llamada.
    let (mut u, mut l): (SYSTEMTIME, SYSTEMTIME) = unsafe { (std::mem::zeroed(), std::mem::zeroed()) };
    let bien = unsafe { FileTimeToSystemTime(&f, &mut u) != 0 && SystemTimeToTzSpecificLocalTime(std::ptr::null(), &u, &mut l) != 0 };
    bien.then(|| [l.wYear, l.wMonth, l.wDay, l.wHour, l.wMinute, l.wSecond].map(u32::from))
}

/// Solo el usuario de Windows que lo cifró lo puede leer.
pub fn cifrar(_: &Path, datos: &[u8], ida: bool) -> Res<Vec<u8>> {
    let entra = CRYPT_INTEGER_BLOB { cbData: datos.len() as u32, pbData: datos.as_ptr().cast_mut() };
    let mut sale = CRYPT_INTEGER_BLOB::default();
    let nada = std::ptr::null();
    // SAFETY: `entra` apunta a datos vivos; Windows reserva `sale` y se libera después de copiarla.
    unsafe {
        let ok = if ida {
            CryptProtectData(&entra, nada, nada.cast(), nada.cast(), nada.cast(), CRYPTPROTECT_UI_FORBIDDEN, &mut sale)
        } else {
            CryptUnprotectData(&entra, std::ptr::null_mut(), nada.cast(), nada.cast(), nada.cast(), CRYPTPROTECT_UI_FORBIDDEN, &mut sale)
        };
        if ok == 0 {
            return Err(Falla::nueva("no_descifra"));
        }
        let v = std::slice::from_raw_parts(sale.pbData, sale.cbData as usize).to_vec();
        LocalFree(sale.pbData.cast());
        Ok(v)
    }
}

fn ancha(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

fn texto(b: &[u16]) -> String {
    String::from_utf16_lossy(b.split(|c| *c == 0).next().unwrap_or_default()).trim().to_owned()
}

pub fn espacio_libre(p: &Path) -> Option<u64> {
    let mut n = 0;
    let ruta = ancha(&p.to_string_lossy());
    // SAFETY: la ruta termina en cero y los punteros nulos son opcionales.
    (unsafe { GetDiskFreeSpaceExW(ruta.as_ptr(), &mut n, std::ptr::null_mut(), std::ptr::null_mut()) } != 0).then_some(n)
}

pub fn mirar_pc() -> Pc {
    let mut nombre = [0u16; 256];
    let mut largo = size_of_val(&nombre) as u32;
    let (clave, valor) = (ancha(r"HARDWARE\DESCRIPTION\System\CentralProcessor\0"), ancha("ProcessorNameString"));
    let mut modo = DEVMODEW { dmSize: size_of::<DEVMODEW>() as u16, ..Default::default() };
    let mut energia = SYSTEM_POWER_STATUS::default();
    let mut placas = vec![];
    // SAFETY: cada búfer va con su tamaño real y los textos terminan en cero.
    unsafe {
        RegGetValueW(HKEY_LOCAL_MACHINE, clave.as_ptr(), valor.as_ptr(), RRF_RT_REG_SZ, std::ptr::null_mut(), nombre.as_mut_ptr().cast(), &mut largo);
        EnumDisplaySettingsW(std::ptr::null(), ENUM_CURRENT_SETTINGS, &mut modo);
        GetSystemPowerStatus(&mut energia);
        for i in 0.. {
            let mut d = DISPLAY_DEVICEW { cb: size_of::<DISPLAY_DEVICEW>() as u32, ..Default::default() };
            if EnumDisplayDevicesW(std::ptr::null(), i, &mut d, 0) == 0 {
                break;
            }
            let n = texto(&d.DeviceString);
            if !n.is_empty() && !placas.contains(&n) {
                placas.push(n);
            }
        }
    }
    let dedicada = placas.iter().any(|p| ["GeForce", "RTX", "GTX", "Radeon RX", "Arc A", "Arc B", "Quadro"].iter().any(|x| p.contains(x)));
    // 128 es "no tiene batería" y 255 "no se sabe".
    Pc { procesador: texto(&nombre), placas, dedicada, memoria_mb: memoria_pc().0, hz: modo.dmDisplayFrequency, ancho: modo.dmPelsWidth, alto: modo.dmPelsHeight, bateria: energia.BatteryFlag & 128 == 0 }
}

/// Total y libre, en MB.
pub fn memoria_pc() -> (u32, u32) {
    let mut m = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    // SAFETY: la estructura tiene el tamaño que declara.
    if unsafe { GlobalMemoryStatusEx(&mut m) } == 0 {
        return (8192, 4096);
    }
    ((m.ullTotalPhys >> 20) as u32, (m.ullAvailPhys >> 20) as u32)
}

pub fn idioma_del_sistema() -> String {
    let mut b = [0u16; 85];
    // SAFETY: se pasa el largo real del búfer.
    let n = unsafe { GetUserDefaultLocaleName(b.as_mut_ptr(), b.len() as i32) };
    String::from_utf16_lossy(&b[..n.max(0) as usize])
}

/// Carpetas que ya se suben solas a una nube y los otros discos de la PC.
pub fn lugares(base: &Path, aire: u64) -> Vec<Lugar> {
    let mut v = vec![];
    if let Some(p) = ["OneDriveConsumer", "OneDrive"].iter().find_map(|k| std::env::var_os(k)).map(PathBuf::from).filter(|p| p.is_dir()) {
        v.push(Lugar { que: "onedrive", carpeta: p });
    }
    let dropbox = std::env::var_os("LOCALAPPDATA").and_then(|l| std::fs::read(Path::new(&l).join("Dropbox/info.json")).ok()).and_then(|b| serde_json::from_slice::<serde_json::Value>(&b).ok());
    if let Some(p) = dropbox.and_then(|j| j["personal"]["path"].as_str().map(PathBuf::from)).filter(|p| p.is_dir()) {
        v.push(Lugar { que: "dropbox", carpeta: p });
    }
    let propio = base.to_string_lossy().chars().next().unwrap_or('C').to_ascii_uppercase();
    // SAFETY: no reciben punteros, salvo la ruta, que termina en cero.
    let hay = unsafe { GetLogicalDrives() };
    for letra in ('A'..='Z').filter(|l| hay >> (*l as u32 - 'A' as u32) & 1 == 1) {
        let ruta: Vec<u16> = format!("{letra}:\\\0").encode_utf16().collect();
        // 2 es un pendrive y 3 un disco. Los de red pueden tardar en contestar y quedan afuera.
        if !matches!(unsafe { GetDriveTypeW(ruta.as_ptr()) }, 2 | 3) {
            continue;
        }
        let disco = PathBuf::from(format!("{letra}:\\"));
        if let Some(d) = ["Mi unidad", "My Drive"].iter().map(|n| disco.join(n)).find(|p| p.is_dir()) {
            v.push(Lugar { que: "drive", carpeta: d });
        } else if letra != propio && espacio_libre(&disco).is_some_and(|l| l > aire) {
            v.push(Lugar { que: "disco", carpeta: disco });
        }
    }
    v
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
pub fn tiene_ventana(pid: u32, _registro: &Path) -> bool {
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
