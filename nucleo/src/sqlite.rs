//! Lectura de bases SQLite con la biblioteca que ya trae Windows. Así no se suma 1 MB al programa para leer una sola tabla.
//! En Linux cada distribución trae la suya o ninguna, y ahí sí va adentro.
#[cfg(target_os = "linux")]
use libsqlite3_sys as _;
use std::{
    ffi::{CStr, CString, c_char, c_int, c_void},
    path::Path,
    ptr::{null, null_mut},
};

#[cfg_attr(windows, link(name = "winsqlite3", kind = "raw-dylib"))]
unsafe extern "system" {
    fn sqlite3_open_v2(archivo: *const c_char, base: *mut *mut c_void, modo: c_int, vfs: *const c_char) -> c_int;
    fn sqlite3_busy_timeout(base: *mut c_void, ms: c_int) -> c_int;
    fn sqlite3_prepare_v2(base: *mut c_void, sql: *const c_char, largo: c_int, consulta: *mut *mut c_void, resto: *mut *const c_char) -> c_int;
    fn sqlite3_step(consulta: *mut c_void) -> c_int;
    fn sqlite3_column_count(consulta: *mut c_void) -> c_int;
    fn sqlite3_column_text(consulta: *mut c_void, i: c_int) -> *const c_char;
    fn sqlite3_finalize(consulta: *mut c_void) -> c_int;
    fn sqlite3_close_v2(base: *mut c_void) -> c_int;
}

const OK: c_int = 0;
const FILA: c_int = 100;
const FIN: c_int = 101;
const SOLO_LEER: c_int = 1;

pub struct Base(*mut c_void);

impl Base {
    pub fn abrir(p: &Path) -> Option<Self> {
        let p = CString::new(p.to_str()?).ok()?;
        let mut b = null_mut();
        // SAFETY: las cadenas terminan en cero y viven durante la llamada. Si falla, igual hay que cerrar lo que devolvió.
        let base = unsafe {
            let r = sqlite3_open_v2(p.as_ptr(), &mut b, SOLO_LEER, null());
            let base = Self(b);
            (r == OK).then_some(base)?
        };
        // SAFETY: la base está abierta. Si el otro launcher la está usando, espera un momento.
        unsafe { sqlite3_busy_timeout(base.0, 2000) };
        Some(base)
    }

    /// Todas las columnas como texto. `None` si la consulta no corresponde a esta base.
    pub fn filas(&self, sql: &str) -> Option<Vec<Vec<String>>> {
        let sql = CString::new(sql).ok()?;
        let mut q = null_mut();
        let mut v = vec![];
        // SAFETY: la base sigue abierta, y cada texto se copia antes del siguiente paso, que es cuando deja de valer.
        unsafe {
            if sqlite3_prepare_v2(self.0, sql.as_ptr(), -1, &mut q, null_mut()) != OK {
                return None;
            }
            let n = sqlite3_column_count(q);
            let fin = loop {
                let r = sqlite3_step(q);
                if r != FILA {
                    break r;
                }
                v.push((0..n).map(|i| {
                    let t = sqlite3_column_text(q, i);
                    if t.is_null() { String::new() } else { CStr::from_ptr(t).to_string_lossy().into_owned() }
                }).collect());
            };
            sqlite3_finalize(q);
            (fin == FIN).then_some(v)
        }
    }
}

impl Drop for Base {
    fn drop(&mut self) {
        // SAFETY: nadie más tiene este puntero, y cerrar uno nulo no hace nada.
        unsafe { sqlite3_close_v2(self.0) };
    }
}

/// Solo para armar bases de prueba.
#[cfg(test)]
pub fn crear(p: &Path, sql: &str) {
    #[cfg_attr(windows, link(name = "winsqlite3", kind = "raw-dylib"))]
    unsafe extern "system" {
        fn sqlite3_exec(base: *mut c_void, sql: *const c_char, f: *const c_void, x: *mut c_void, e: *mut *mut c_char) -> c_int;
    }
    let (p, sql) = (CString::new(p.to_str().unwrap()).unwrap(), CString::new(sql).unwrap());
    let mut b = null_mut();
    unsafe {
        assert_eq!(sqlite3_open_v2(p.as_ptr(), &mut b, 6, null()), OK);
        let base = Base(b);
        assert_eq!(sqlite3_exec(base.0, sql.as_ptr(), null(), null_mut(), null_mut()), OK);
    }
}
