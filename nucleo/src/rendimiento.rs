use crate::{
    Res,
    descargas::{Avance, Descargador},
    loaders::Loader,
    mods, modrinth, perfiles, puntos,
    rutas::{Rutas, escribir},
};
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, path::Path};
use windows_sys::Win32::{
    Globalization::GetUserDefaultLocaleName,
    Graphics::Gdi::{DEVMODEW, DISPLAY_DEVICEW, ENUM_CURRENT_SETTINGS, EnumDisplayDevicesW, EnumDisplaySettingsW},
    Storage::FileSystem::GetDiskFreeSpaceExW,
    System::{
        Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
        Registry::{HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ, RegGetValueW},
        SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX},
    },
};

#[derive(Debug, Clone, Serialize)]
pub struct Pc {
    pub procesador: String,
    pub placas: Vec<String>,
    pub memoria_mb: u32,
    pub hz: u32,
    pub ancho: u32,
    pub alto: u32,
    pub bateria: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "que", rename_all = "snake_case")]
pub enum Cambio {
    Mod { proyecto: String, nombre: String },
    Opcion { clave: String, antes: String, valor: String },
    MemoriaAuto { antes: u32, valor: u32 },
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
    // 128 es "no tiene batería" y 255 "no se sabe".
    Pc { procesador: texto(&nombre), placas, memoria_mb: memoria_total_mb(), hz: modo.dmDisplayFrequency, ancho: modo.dmPelsWidth, alto: modo.dmPelsHeight, bateria: energia.BatteryFlag & 128 == 0 }
}

/// Las placas integradas comparten la memoria de la PC: con mucha distancia se ahogan primero.
fn distancia(pc: &Pc) -> u32 {
    let dedicada = pc.placas.iter().any(|p| ["GeForce", "RTX", "GTX", "Radeon RX", "Arc A", "Arc B", "Quadro"].iter().any(|x| p.contains(x)));
    match (dedicada, pc.memoria_mb) {
        (true, 14_000..) => 16,
        (true, _) => 12,
        (false, 14_000..) => 10,
        _ => 8,
    }
}

const RAPIDOS: [(&str, &str, &str); 6] = [
    ("sodium", "sodium", "Sodium"),
    ("lithium", "lithium", "Lithium"),
    ("ferrite-core", "ferritecore", "FerriteCore"),
    ("entityculling", "entityculling", "Entity Culling"),
    ("immediatelyfast", "immediatelyfast", "ImmediatelyFast"),
    ("modernfix", "modernfix", "ModernFix"),
];

fn leer_opciones(juego: &Path) -> Vec<(String, String)> {
    let t = std::fs::read_to_string(juego.join("options.txt")).unwrap_or_default();
    t.lines().filter_map(|l| l.split_once(':')).map(|(a, b)| (a.into(), b.into())).collect()
}

/// Solo propone: cada cambio se muestra con su motivo y la persona elige.
pub async fn proponer(d: &Descargador, r: &Rutas, perfil: &str) -> Res<Vec<Cambio>> {
    let p = perfiles::leer(r, perfil)?;
    let pc = mirar_pc();
    let juego = perfiles::carpeta_juego(r, perfil)?;
    let mut v = vec![];
    let lista = mods::listar(&perfiles::carpeta(r, perfil)?)?;
    let sugerida = memoria_para(r, perfil)?.ideal_mb;
    if let Some(m) = p.memoria_mb.filter(|m| *m < sugerida || *m > pc.memoria_mb / 2) {
        v.push(Cambio::MemoriaAuto { antes: m, valor: sugerida });
    }
    if p.loader != Loader::Vanilla {
        let ids: HashSet<_> = lista.iter().filter(|m| m.activo).map(|m| m.ficha.id.as_str()).collect();
        for (proyecto, id, nombre) in RAPIDOS {
            // Embeddium y Rubidium son otras versiones de Sodium: juntos no abren.
            if ids.contains(id) || (id == "sodium" && (ids.contains("embeddium") || ids.contains("rubidium"))) {
                continue;
            }
            match modrinth::versiones(d, proyecto, modrinth::Clase::Mod, Some(&p)).await {
                Ok(x) if x.iter().any(|x| x.version_type == "release") => v.push(Cambio::Mod { proyecto: proyecto.into(), nombre: nombre.into() }),
                Err(e) if e.codigo == "sin_internet" => break,
                _ => {}
            }
        }
    }
    let actuales = leer_opciones(&juego);
    let hoy = |k: &str| actuales.iter().find(|(a, _)| a == k).map(|(_, b)| b.clone());
    let ideal = distancia(&pc);
    for (k, max) in [("renderDistance", ideal), ("simulationDistance", ideal.min(8))] {
        if let Some(n) = hoy(k).and_then(|x| x.parse::<u32>().ok()).filter(|n| *n > max) {
            v.push(Cambio::Opcion { clave: k.into(), antes: n.to_string(), valor: max.to_string() });
        }
    }
    if hoy("enableVsync").as_deref() == Some("true") && pc.hz <= 75 {
        v.push(Cambio::Opcion { clave: "enableVsync".into(), antes: "true".into(), valor: "false".into() });
    }
    Ok(v)
}

/// Devuelve el punto para deshacer todo junto.
pub async fn aplicar(d: &Descargador, r: &Rutas, perfil: &str, cambios: &[Cambio], avance: &Avance) -> Res<String> {
    let punto = puntos::crear(r, perfil, "fps")?;
    let juego = perfiles::carpeta_juego(r, perfil)?;
    let mut opciones = leer_opciones(&juego);
    for c in cambios {
        match c {
            Cambio::Mod { proyecto, .. } => {
                modrinth::instalar(d, r, perfil, proyecto, None, avance).await?;
            }
            Cambio::MemoriaAuto { .. } => {
                let mut p = perfiles::leer(r, perfil)?;
                p.memoria_mb = None;
                perfiles::guardar(r, &p)?;
            }
            Cambio::Opcion { clave, valor, .. } => {
                if let Some(o) = opciones.iter_mut().find(|(k, _)| k == clave) {
                    o.1 = valor.clone();
                }
            }
        }
    }
    if cambios.iter().any(|c| matches!(c, Cambio::Opcion { .. })) {
        let t: String = opciones.iter().map(|(a, b)| format!("{a}:{b}\n")).collect();
        escribir(&juego.join("options.txt"), t.as_bytes())?;
    }
    Ok(punto.id)
}

/// Total y libre, en MB.
fn memoria_pc() -> (u32, u32) {
    let mut m = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    // SAFETY: la estructura tiene el tamaño que declara.
    if unsafe { GlobalMemoryStatusEx(&mut m) } == 0 {
        return (8192, 4096);
    }
    ((m.ullTotalPhys >> 20) as u32, (m.ullAvailPhys >> 20) as u32)
}

pub fn memoria_total_mb() -> u32 {
    memoria_pc().0
}

/// Lo que pesa un perfil, en lo que le importa a la memoria.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Carga {
    pub mods: u32,
    pub mods_mb: u32,
    pub texturas_mb: u32,
    pub distancia: u32,
    /// Lo que se sumó porque en una partida anterior no alcanzó.
    pub sumada_mb: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Memoria {
    /// Lo que le toca si se abre ahora.
    pub mb: u32,
    /// Lo que le tocaría con la PC desocupada.
    pub ideal_mb: u32,
    pub total_mb: u32,
    pub carga: Carga,
}

/// Lugar para lo que Java y la placa usan por fuera de la memoria del juego.
const AFUERA_MB: u32 = 1024;

/// Estimación: cada mod suma sus bloques y su código, y las texturas se abren al cargar.
/// Más memoria no es mejor, de más da tirones. Nunca pasa de la mitad de la PC.
fn ideal(c: &Carga, total_mb: u32) -> u32 {
    let pide = 2048 + c.mods * 16 + c.mods_mb * 4 + (c.texturas_mb * 4).min(2048) + c.distancia.saturating_sub(12).min(20) * 64 + c.sumada_mb;
    (pide.div_ceil(256) * 256).min(12_288).min((total_mb / 2).max(1024) / 256 * 256)
}

/// Con la PC ocupada se achica, pero hasta un punto: con menos de tres cuartos el juego anda peor que usando disco.
fn la_que_entra(ideal: u32, libre_mb: u32) -> u32 {
    ideal.min(libre_mb.saturating_sub(AFUERA_MB)).max(ideal * 3 / 4).max(1024) / 256 * 256
}

pub fn memoria_para(r: &Rutas, perfil: &str) -> Res<Memoria> {
    let p = perfiles::leer(r, perfil)?;
    let juego = perfiles::carpeta_juego(r, perfil)?;
    let mb = |b: u64| (b >> 20) as u32;
    let mods: Vec<u64> = std::fs::read_dir(juego.join("mods")).into_iter().flatten().flatten().filter(|e| e.file_name().to_string_lossy().ends_with(".jar")).filter_map(|e| e.metadata().ok()).map(|m| m.len()).collect();
    let opciones = leer_opciones(&juego);
    let valor = |k: &str| opciones.iter().find(|(a, _)| a == k).map(|(_, b)| b.as_str());
    let puestas: Vec<String> = valor("resourcePacks").and_then(|x| serde_json::from_str(x).ok()).unwrap_or_default();
    let texturas = puestas.iter().filter_map(|x| x.strip_prefix("file/")).filter_map(|x| std::fs::metadata(juego.join("resourcepacks").join(x)).ok()).filter(|m| m.is_file()).map(|m| m.len()).sum();
    let carga = Carga { mods: mods.len() as u32, mods_mb: mb(mods.iter().sum()), texturas_mb: mb(texturas), distancia: valor("renderDistance").and_then(|x| x.parse().ok()).unwrap_or(12), sumada_mb: p.memoria_sumada };
    let (total_mb, libre) = memoria_pc();
    let ideal_mb = ideal(&carga, total_mb);
    Ok(Memoria { mb: la_que_entra(ideal_mb, libre), ideal_mb, total_mb, carga })
}

/// Dónde anota Java cuánta memoria le queda ocupada después de cada limpieza.
pub const REGISTRO_MEMORIA: &str = "logs/knokim-memoria.log";

/// Quedó justa si varias limpiezas no lograron bajar del 85 % de lo que tenía.
fn quedo_justa(registro: &str, tenia_mb: u32) -> bool {
    let despues = |l: &str| l.split_once("->")?.1.split_once("M(")?.0.parse::<u32>().ok();
    registro.lines().filter(|l| l.contains("Pause")).filter_map(despues).filter(|m| *m * 100 >= tenia_mb * 85).count() >= 3
}

/// Si la memoria automática no alcanzó, la próxima vez le toca 1 GB más.
pub fn aprender(r: &Rutas, perfil: &str, tenia_mb: u32) -> Res<bool> {
    let registro = std::fs::read_to_string(perfiles::carpeta_juego(r, perfil)?.join(REGISTRO_MEMORIA)).unwrap_or_default();
    let mut p = perfiles::leer(r, perfil)?;
    if p.memoria_mb.is_some() || p.memoria_sumada >= 4096 || !quedo_justa(&registro, tenia_mb) {
        return Ok(false);
    }
    p.memoria_sumada += 1024;
    perfiles::guardar(r, &p)?;
    Ok(true)
}

/// `es` o `en`, según Windows.
pub fn idioma() -> String {
    let mut b = [0u16; 85];
    // SAFETY: se pasa el largo real del búfer.
    let n = unsafe { GetUserDefaultLocaleName(b.as_mut_ptr(), b.len() as i32) };
    let l = String::from_utf16_lossy(&b[..n.max(0) as usize]);
    if l.starts_with("es") { "es".into() } else { "en".into() }
}

#[cfg(test)]
mod pruebas {
    use super::*;

    fn carga(mods: u32, mods_mb: u32) -> Carga {
        Carga { mods, mods_mb, distancia: 12, ..Default::default() }
    }

    #[test]
    fn se_adapta_a_los_mods_y_a_la_pc() {
        assert_eq!(ideal(&carga(0, 0), 16_000), 2048);
        // Tres perfiles de verdad.
        assert_eq!(ideal(&carga(124, 459), 32_000), 5888);
        assert_eq!(ideal(&carga(124, 459), 8000), 3840);
        assert_eq!(ideal(&carga(500, 1840), 16_000), 7936);
        assert!(ideal(&Carga { texturas_mb: 200, distancia: 24, ..carga(40, 80) }, 32_000) > ideal(&carga(40, 80), 32_000));
    }

    #[test]
    fn con_la_pc_ocupada_le_toca_menos() {
        assert_eq!(la_que_entra(6144, 10_000), 6144);
        assert_eq!(la_que_entra(6144, 6500), 5376);
        assert_eq!(la_que_entra(6144, 900), 4608);
    }

    #[test]
    fn aprende_cuando_queda_justa() {
        let l = "GC(1) Pause Young (Normal) (G1 Evacuation Pause) 2000M->1900M(2048M) 6.1ms\n";
        assert!(quedo_justa(&l.repeat(3), 2048));
        assert!(!quedo_justa(l, 2048));
        assert!(!quedo_justa(&l.repeat(3), 4096));
        assert!(!quedo_justa(&"GC(2) Concurrent Mark Cycle 9.1ms\n".repeat(5), 2048));
    }
}
