//! Los íconos de los perfiles: bloques del juego en 3D, armados en esta PC con las texturas de Minecraft.
//! Las texturas son de Mojang, así que Knokim no las trae: salen de un Minecraft ya bajado o de su servidor.
use crate::{
    Falla, Res,
    descargas::{Avance, Descargador},
    importar,
    rutas::{Rutas, escribir},
    versiones,
};
use image::{DynamicImage, GenericImageView, Rgba, RgbaImage};
use std::{
    collections::HashMap,
    io::{Cursor, Read, Seek, SeekFrom},
    path::PathBuf,
};
use zip::ZipArchive;

/// Arriba, izquierda y derecha. Las texturas grises del pasto el juego las tiñe según el bioma.
type Caras = [&'static str; 3];

const BLOQUES: [(&str, Caras); 32] = [
    ("cesped", ["grass_block_top", "grass_block_side", "grass_block_side"]),
    ("nieve", ["snow", "grass_block_snow", "grass_block_snow"]),
    ("micelio", ["mycelium_top", "mycelium_side", "mycelium_side"]),
    ("tronco", ["oak_log_top", "oak_log", "oak_log"]),
    ("tablas", ["oak_planks"; 3]),
    ("mesa", ["crafting_table_top", "crafting_table_front", "crafting_table_side"]),
    ("horno", ["furnace_top", "furnace_front_on", "furnace_side"]),
    ("cofre", ["@chest/normal"; 3]),
    ("cofre-ender", ["@chest/ender"; 3]),
    ("libreria", ["oak_planks", "bookshelf", "bookshelf"]),
    ("tnt", ["tnt_top", "tnt_side", "tnt_side"]),
    ("calabaza", ["pumpkin_top", "jack_o_lantern", "pumpkin_side"]),
    ("sandia", ["melon_top", "melon_side", "melon_side"]),
    ("colmena", ["bee_nest_top", "bee_nest_front_honey", "bee_nest_side"]),
    ("cerezo", ["cherry_leaves"; 3]),
    ("heno", ["hay_block_top", "hay_block_side", "hay_block_side"]),
    ("blanco", ["target_top", "target_side", "target_side"]),
    ("tocadiscos", ["jukebox_top", "jukebox_side", "jukebox_side"]),
    ("piston", ["piston_top", "piston_side", "piston_side"]),
    ("lampara", ["redstone_lamp_on"; 3]),
    ("ladrillo", ["bricks"; 3]),
    ("adoquin", ["cobblestone"; 3]),
    ("mena-diamante", ["diamond_ore"; 3]),
    ("diamante", ["diamond_block"; 3]),
    ("oro", ["gold_block"; 3]),
    ("esmeralda", ["emerald_block"; 3]),
    ("redstone", ["redstone_block"; 3]),
    ("amatista", ["amethyst_block"; 3]),
    ("obsidiana", ["crying_obsidian"; 3]),
    ("magma", ["magma"; 3]),
    ("luz", ["glowstone"; 3]),
    ("sculk", ["sculk_catalyst_top", "sculk_catalyst_side", "sculk_catalyst_side"]),
];

const PASTO: [u16; 3] = [0x91, 0xbd, 0x59];
const LADO: u32 = 160;
const MUESTRAS: u32 = 4;

fn carpeta(r: &Rutas) -> PathBuf {
    r.base.join("bloques")
}

/// Los que ya están armados, en el orden en que se ofrecen.
pub fn listos(r: &Rutas) -> Vec<&'static str> {
    BLOQUES.iter().map(|(n, _)| *n).filter(|n| carpeta(r).join(format!("{n}.png")).is_file()).collect()
}

pub fn ruta(r: &Rutas, cual: &str) -> Res<PathBuf> {
    BLOQUES.iter().find(|(n, _)| *n == cual).map(|(n, _)| carpeta(r).join(format!("{n}.png"))).ok_or_else(|| Falla::nueva("no_existe"))
}

/// Un archivo de internet que se lee de a pedazos: el jar entero pesa 40 MB y hacen falta 2 o 3.
struct Remoto {
    cliente: reqwest::Client,
    hilo: tokio::runtime::Handle,
    url: String,
    largo: u64,
    va: u64,
    pedazos: HashMap<u64, Vec<u8>>,
}

const PEDAZO: u64 = 1 << 19;

impl Read for Remoto {
    fn read(&mut self, a: &mut [u8]) -> std::io::Result<usize> {
        if self.va >= self.largo || a.is_empty() {
            return Ok(0);
        }
        let n = self.va / PEDAZO;
        if !self.pedazos.contains_key(&n) {
            let (desde, hasta) = (n * PEDAZO, ((n + 1) * PEDAZO).min(self.largo) - 1);
            let pedido = self.cliente.get(&self.url).header("Range", format!("bytes={desde}-{hasta}"));
            let b = self
                .hilo
                .block_on(async {
                    let r = pedido.send().await?.error_for_status()?;
                    // Si no respeta el pedazo mandaría el archivo entero.
                    if r.status().as_u16() == 206 { r.bytes().await.map(Some) } else { Ok(None) }
                })
                .map_err(|e| std::io::Error::other(e.without_url()))?
                .filter(|b| b.len() as u64 == hasta - desde + 1)
                .ok_or_else(|| std::io::Error::other("pedazo incompleto"))?;
            self.pedazos.insert(n, b.to_vec());
        }
        let p = &self.pedazos[&n][(self.va % PEDAZO) as usize..];
        let t = p.len().min(a.len());
        a[..t].copy_from_slice(&p[..t]);
        self.va += t as u64;
        Ok(t)
    }
}

impl Seek for Remoto {
    fn seek(&mut self, a: SeekFrom) -> std::io::Result<u64> {
        let n = match a {
            SeekFrom::Start(n) => Some(n),
            SeekFrom::End(n) => self.largo.checked_add_signed(n),
            SeekFrom::Current(n) => self.va.checked_add_signed(n),
        };
        self.va = n.ok_or_else(|| std::io::Error::from(std::io::ErrorKind::InvalidInput))?;
        Ok(self.va)
    }
}

/// Los Minecraft que ya hay en esta PC, del más nuevo al más viejo. Del launcher oficial solo se lee.
fn jares(r: &Rutas) -> Vec<PathBuf> {
    let mut v: Vec<_> = std::iter::once(r.versiones())
        .chain(importar::carpetas().into_iter().map(|c| c.join("versions")))
        .flat_map(|c| std::fs::read_dir(c).into_iter().flatten().flatten())
        .filter_map(|e| {
            let jar = e.path().join(format!("{}.jar", e.file_name().to_string_lossy()));
            let m = jar.metadata().ok()?;
            (m.len() > 5 << 20).then_some((m.modified().ok()?, jar))
        })
        .collect();
    v.sort_by(|a, b| b.cmp(a));
    v.into_iter().map(|(_, j)| j).collect()
}

/// Arma los que falten. Con internet caído y ningún Minecraft bajado, no hay de dónde sacarlos.
pub async fn preparar(d: &Descargador, r: &Rutas) -> Res<Vec<&'static str>> {
    if listos(r).len() == BLOQUES.len() {
        return Ok(listos(r));
    }
    let propio = r.clone();
    let hechos = tokio::task::spawn_blocking(move || {
        // Un jar viejo tiene otros nombres de textura: se prueba con los siguientes.
        for j in jares(&propio).into_iter().take(6) {
            if let Ok(mut z) = std::fs::File::open(j).map_err(Falla::from).and_then(|f| Ok(ZipArchive::new(std::io::BufReader::new(f))?)) {
                let _ = armar(&propio, &mut z);
            }
            if listos(&propio).len() == BLOQUES.len() {
                break;
            }
        }
        listos(&propio).len()
    })
    .await
    .map_err(|e| Falla::nueva("interno").por(e))?;
    if hechos < BLOQUES.len() / 2 {
        let ultima = versiones::catalogo(d, r).await?.latest.release;
        let v = versiones::leer(d, r, &ultima, &Avance::default()).await?;
        let c = v.downloads.get("client").ok_or_else(|| Falla::nueva("no_existe"))?;
        let remoto = Remoto { cliente: d.cliente.clone(), hilo: tokio::runtime::Handle::current(), url: c.url.clone(), largo: c.size.unwrap_or(0), va: 0, pedazos: HashMap::new() };
        let propio = r.clone();
        tokio::task::spawn_blocking(move || armar(&propio, &mut ZipArchive::new(remoto)?)).await.map_err(|e| Falla::nueva("interno").por(e))??;
    }
    Ok(listos(r))
}

fn armar<R: Read + Seek>(r: &Rutas, z: &mut ZipArchive<R>) -> Res<()> {
    let mut vistas: HashMap<String, Option<RgbaImage>> = HashMap::new();
    let mut textura = |nombre: &str| -> Option<RgbaImage> {
        vistas
            .entry(nombre.into())
            .or_insert_with(|| {
                let ruta = nombre.strip_prefix('@').map_or_else(|| format!("block/{nombre}"), |n| format!("entity/{n}"));
                let mut b = vec![];
                z.by_name(&format!("assets/minecraft/textures/{ruta}.png")).ok()?.take(1 << 20).read_to_end(&mut b).ok()?;
                Some(image::load_from_memory_with_format(&b, image::ImageFormat::Png).ok()?.to_rgba8())
            })
            .clone()
    };
    for (nombre, caras) in BLOQUES {
        let destino = carpeta(r).join(format!("{nombre}.png"));
        if destino.is_file() {
            continue;
        }
        let Some(t) = caras.iter().map(|c| textura(c)).collect::<Option<Vec<_>>>() else { continue };
        let (t, hueco) = if caras[0].starts_with('@') {
            (cofre(&t[0]), 1.0 / 16.0)
        } else {
            let mut t: Vec<_> = t.iter().map(primer_cuadro).collect();
            if nombre == "cesped" {
                tenir(&mut t[0]);
                if let Some(mut franja) = textura("grass_block_side_overlay") {
                    tenir(&mut franja);
                    for c in &mut t[1..] {
                        image::imageops::overlay(c, &franja, 0, 0);
                    }
                }
            }
            (t, 0.0)
        };
        let mut b = Cursor::new(vec![]);
        DynamicImage::from(cubo(&t, hueco)).write_to(&mut b, image::ImageFormat::Png).map_err(|e| Falla::nueva("interno").por(e))?;
        escribir(&destino, b.get_ref())?;
    }
    Ok(())
}

/// Las animadas traen los cuadros uno debajo del otro.
fn primer_cuadro(t: &RgbaImage) -> RgbaImage {
    let l = t.width().min(t.height());
    t.view(0, 0, l, l).to_image()
}

fn tenir(t: &mut RgbaImage) {
    for p in t.pixels_mut() {
        for (c, k) in p.0.iter_mut().zip(PASTO) {
            *c = (u16::from(*c) * k / 255) as u8;
        }
    }
}

/// El cofre no es un cubo de tres texturas: viene desplegado en una sola, con tapa, cuerpo y cerradura.
fn cofre(t: &RgbaImage) -> Vec<RgbaImage> {
    let k = t.width() / 64;
    let pedazo = |x: u32, y: u32, w: u32, h: u32| image::imageops::flip_vertical(&*t.view(x * k, y * k, w * k, h * k));
    let lado = |x: u32| {
        let mut c = RgbaImage::new(14 * k, 14 * k);
        image::imageops::overlay(&mut c, &pedazo(x, 33, 14, 10), 0, i64::from(4 * k));
        image::imageops::overlay(&mut c, &pedazo(x, 14, 14, 5), 0, 0);
        c
    };
    let mut frente = lado(42);
    image::imageops::overlay(&mut frente, &pedazo(1, 1, 2, 4), i64::from(6 * k), i64::from(3 * k));
    vec![pedazo(28, 0, 14, 14), frente, lado(28)]
}

/// Un cubo visto de esquina, con la luz del inventario del juego.
fn cubo(t: &[RgbaImage], hueco: f32) -> RgbaImage {
    let (w, alto) = (72.0 * (1.0 - hueco), 84.0 * (1.0 - hueco));
    let cx = LADO as f32 / 2.0;
    let y0 = (LADO as f32 - w - alto) / 2.0;
    // De atrás para adelante: por los agujeros de las hojas se ve el fondo del cubo.
    let caras = [
        (0, 0.45, [cx - w, y0 + w / 2.0 + alto], [w, -w / 2.0], [w, w / 2.0]),
        (2, 0.4, [cx - w, y0 + w / 2.0], [w, -w / 2.0], [0.0, alto]),
        (1, 0.5, [cx, y0], [w, w / 2.0], [0.0, alto]),
        (1, 0.8, [cx - w, y0 + w / 2.0], [w, w / 2.0], [0.0, alto]),
        (2, 0.6, [cx, y0 + w], [w, -w / 2.0], [0.0, alto]),
        (0, 1.0, [cx - w, y0 + w / 2.0], [w, -w / 2.0], [w, w / 2.0]),
    ];
    RgbaImage::from_fn(LADO, LADO, |px, py| {
        let mut suma = [0f32; 4];
        for i in 0..MUESTRAS * MUESTRAS {
            let x = px as f32 + ((i % MUESTRAS) as f32 + 0.5) / MUESTRAS as f32;
            let y = py as f32 + ((i / MUESTRAS) as f32 + 0.5) / MUESTRAS as f32;
            let color = caras.iter().rev().find_map(|(cual, luz, o, a, b)| {
                let det = a[0] * b[1] - a[1] * b[0];
                let (dx, dy) = (x - o[0], y - o[1]);
                let u = (dx * b[1] - dy * b[0]) / det;
                let v = (dy * a[0] - dx * a[1]) / det;
                if !(0.0..1.0).contains(&u) || !(0.0..1.0).contains(&v) {
                    return None;
                }
                let t = &t[*cual];
                let Rgba([r, g, b, a]) = *t.get_pixel((u * t.width() as f32) as u32, (v * t.height() as f32) as u32);
                (a > 25).then(|| [r, g, b].map(|c| f32::from(c) * luz))
            });
            if let Some(c) = color {
                for (s, c) in suma.iter_mut().zip(c.into_iter().chain([1.0])) {
                    *s += c;
                }
            }
        }
        let n = suma[3].max(1.0);
        Rgba([(suma[0] / n) as u8, (suma[1] / n) as u8, (suma[2] / n) as u8, (suma[3] * 255.0 / (MUESTRAS * MUESTRAS) as f32) as u8])
    })
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::io::Write;

    #[test]
    fn arma_solo_los_que_tienen_textura() {
        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let mut png = Cursor::new(vec![]);
        DynamicImage::from(RgbaImage::from_pixel(16, 48, Rgba([200, 100, 50, 255]))).write_to(&mut png, image::ImageFormat::Png).unwrap();
        let mut z = zip::ZipWriter::new(Cursor::new(vec![]));
        z.start_file("assets/minecraft/textures/block/magma.png", zip::write::SimpleFileOptions::default()).unwrap();
        z.write_all(png.get_ref()).unwrap();
        armar(&r, &mut ZipArchive::new(z.finish().unwrap()).unwrap()).unwrap();
        assert_eq!(listos(&r), ["magma"]);
        let i = image::load_from_memory(&std::fs::read(ruta(&r, "magma").unwrap()).unwrap()).unwrap();
        assert_eq!(i.get_pixel(0, 0).0[3], 0);
        assert_eq!(i.get_pixel(LADO / 2, 40).0, [200, 100, 50, 255]);
        assert!(ruta(&r, "../config").is_err());
    }

    /// Baja un pedazo del jar de Mojang: `cargo test -p knokim-nucleo bloques_de_internet -- --ignored`.
    #[tokio::test(flavor = "multi_thread")]
    #[ignore]
    async fn bloques_de_internet() {
        let t = tempfile::tempdir().unwrap();
        // Con la carpeta de la persona en otro lado no mira el Minecraft de esta PC.
        for v in ["APPDATA", "HOME", "XDG_DATA_HOME"] {
            unsafe { std::env::set_var(v, t.path()) };
        }
        let v = preparar(&Descargador::nuevo().unwrap(), &Rutas::nuevas(t.path())).await.unwrap();
        assert_eq!(v.len(), BLOQUES.len());
    }
}
