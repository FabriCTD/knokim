use crate::{
    Falla, Res,
    descargas::{Archivo, Avance, Descargador},
    rutas::{Rutas, dentro},
    sistema,
    versiones::{Descarga, VersionJava},
};
use serde::Deserialize;
use std::{collections::BTreeMap, path::PathBuf};

const CATALOGO: &str = "https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

#[derive(Deserialize)]
struct Opcion {
    manifest: Descarga,
}

#[derive(Deserialize)]
struct Lista {
    files: BTreeMap<String, Pieza>,
}

#[derive(Deserialize)]
struct Pieza {
    #[serde(rename = "type")]
    tipo: String,
    #[serde(default)]
    executable: bool,
    #[serde(default)]
    downloads: BTreeMap<String, Descarga>,
}

/// Baja el Java que Mojang usa para cada versión. No toca el que ya tenga instalado la persona.
pub async fn preparar(d: &Descargador, r: &Rutas, pedido: Option<&VersionJava>, avance: &Avance) -> Res<PathBuf> {
    let componente = pedido.map_or("jre-legacy", |j| j.component.as_str());
    let carpeta = dentro(&r.java(), componente)?;
    let listo = carpeta.join(".listo");
    let ejecutable = carpeta.join("bin").join(sistema::JAVA);
    if listo.exists() && ejecutable.exists() {
        return Ok(ejecutable);
    }
    avance.etapa("java", pedido.map_or(8, |j| j.major_version).to_string());
    let mut todo: BTreeMap<String, BTreeMap<String, Vec<Opcion>>> = d.json_guardado(CATALOGO, &r.java().join("catalogo.json")).await?;
    let opcion = todo
        .remove(sistema::JAVA_DE_MOJANG)
        .and_then(|mut w| w.remove(componente))
        .and_then(|v| v.into_iter().next())
        .ok_or_else(|| Falla::nueva("sin_java").con("java", componente))?;
    let lista: Lista = d.json(&opcion.manifest.url).await?;
    let (mut archivos, mut ejecutables) = (vec![], vec![]);
    for (camino, p) in &lista.files {
        if p.tipo != "file" {
            continue;
        }
        if p.executable {
            ejecutables.push(dentro(&carpeta, camino)?);
        }
        if let Some(c) = p.downloads.get("raw") {
            archivos.push(Archivo { url: c.url.clone(), destino: dentro(&carpeta, camino)?, sha1: c.sha1.clone(), tam: c.size, ..Default::default() });
        }
    }
    d.todos(archivos, avance).await?;
    for e in ejecutables {
        sistema::hacer_ejecutable(&e)?;
    }
    std::fs::write(listo, "")?;
    Ok(ejecutable)
}
