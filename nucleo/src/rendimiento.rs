use windows_sys::Win32::{
    Globalization::GetUserDefaultLocaleName,
    System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX},
};

pub fn memoria_total_mb() -> u32 {
    let mut m = MEMORYSTATUSEX { dwLength: size_of::<MEMORYSTATUSEX>() as u32, ..Default::default() };
    // SAFETY: la estructura tiene el tamaño que declara.
    if unsafe { GlobalMemoryStatusEx(&mut m) } == 0 {
        return 8192;
    }
    (m.ullTotalPhys >> 20) as u32
}

/// Más memoria no es mejor: de más, Java junta basura y da tirones. Nunca pasa de la mitad de la PC.
pub fn memoria_sugerida(total_mb: u32, mods: usize) -> u32 {
    let pide = match mods {
        0..=10 => 2048,
        11..=60 => 4096,
        61..=150 => 6144,
        _ => 8192,
    };
    pide.min((total_mb / 2).max(1024)) / 256 * 256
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

    #[test]
    fn no_se_come_la_pc() {
        assert_eq!(memoria_sugerida(16_384, 124), 6144);
        assert_eq!(memoria_sugerida(8192, 300), 4096);
        assert_eq!(memoria_sugerida(4096, 0), 2048);
    }
}
