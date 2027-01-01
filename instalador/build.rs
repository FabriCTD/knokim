//! Mete adentro el instalador armado de Knokim y toma del launcher la clave y las direcciones, así nunca quedan distintas.
//! `KNOKIM_PAQUETE` es ese instalador. Sin él arma igual y baja la última versión. `KNOKIM_CONF` pisa datos para las pruebas.
use serde_json::Value;
use std::{env, fs, path::Path};

fn main() {
    println!("cargo:rerun-if-env-changed=KNOKIM_PAQUETE");
    println!("cargo:rerun-if-env-changed=KNOKIM_CONF");
    println!("cargo:rerun-if-changed=../app/tauri.conf.json");
    println!("cargo:rerun-if-changed=../package.json");
    let leer = |p: &str| -> Value { serde_json::from_slice(&fs::read(p).unwrap_or_else(|e| panic!("{p}: {e}"))).unwrap() };
    let conf = leer("../app/tauri.conf.json");
    let pisa = env::var("KNOKIM_CONF").map(|p| {
        println!("cargo:rerun-if-changed={p}");
        leer(&p)
    });
    let pisa = pisa.unwrap_or_default();
    let dato = |camino: &str| pisa.pointer(camino).or(conf.pointer(camino)).unwrap_or_else(|| panic!("falta {camino}")).clone();
    let version = pisa["version"].as_str().map_or_else(|| leer("../package.json")["version"].as_str().unwrap().to_owned(), String::from);
    let fuentes: Vec<String> = serde_json::from_value(dato("/plugins/updater/endpoints")).unwrap();

    let salida = env::var("OUT_DIR").unwrap();
    let paquete = Path::new(&salida).join("paquete.bin");
    match env::var("KNOKIM_PAQUETE") {
        Ok(p) => {
            println!("cargo:rerun-if-changed={p}");
            fs::copy(&p, &paquete).unwrap_or_else(|e| panic!("{p}: {e}"));
        }
        Err(_) => fs::write(&paquete, b"").unwrap(),
    }
    let texto = |s: &Value| format!("{:?}", s.as_str().unwrap());
    fs::write(
        Path::new(&salida).join("datos.rs"),
        format!(
            "pub const PRODUCTO: &str = {};\npub const CLAVE: &str = {};\npub const VERSION: &str = {version:?};\npub const FUENTES: &[&str] = &{fuentes:?};\n",
            texto(&dato("/productName")),
            texto(&dato("/plugins/updater/pubkey"))
        ),
    )
    .unwrap();
    tauri_build::build();
}
