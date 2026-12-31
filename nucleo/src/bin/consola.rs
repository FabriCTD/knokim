//! Prueba el núcleo sin ventana: `knokim-consola abrir 1.21.1 neoforge --segundos 40`.
use knokim_nucleo::{
    Res,
    descargas::{Avance, Descargador},
    java,
    juego::{self, Entrada, Pedido, Sesion},
    loaders::{self, Loader},
    rutas::Rutas,
    versiones,
};
use std::{sync::Arc, time::{Duration, Instant}};

#[tokio::main]
async fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if let Err(e) = correr(&a).await {
        eprintln!("FALLA {e}");
        std::process::exit(1);
    }
}

async fn correr(a: &[String]) -> Res<()> {
    let r = Rutas::del_sistema()?;
    let d = Descargador::nuevo()?;
    let avance = Arc::new(Avance::default());
    let arg = |i: usize| a.get(i).map(String::as_str).unwrap_or_default();
    match arg(0) {
        "catalogo" => {
            let c = versiones::catalogo(&d, &r).await?;
            println!("{} versiones, última {}", c.versions.len(), c.latest.release);
        }
        "loaders" => {
            for l in [Loader::Fabric, Loader::Quilt, Loader::Forge, Loader::Neoforge] {
                let o = loaders::opciones(&d, l, arg(1)).await?;
                println!("{l:?}: {} opciones, primera {:?}", o.len(), o.first().map(|x| &x.version));
            }
        }
        "abrir" => {
            let mc = arg(1);
            let loader = match arg(2) {
                "fabric" => Loader::Fabric,
                "quilt" => Loader::Quilt,
                "forge" => Loader::Forge,
                "neoforge" => Loader::Neoforge,
                _ => Loader::Vanilla,
            };
            let segundos = a.iter().position(|x| x == "--segundos").and_then(|i| a.get(i + 1)).and_then(|s| s.parse().ok()).unwrap_or(40);
            let t = Instant::now();
            let id = if loader == Loader::Vanilla {
                mc.to_owned()
            } else {
                let o = loaders::opciones(&d, loader, mc).await?;
                let v = o.iter().find(|x| x.estable).or(o.first()).ok_or_else(|| knokim_nucleo::Falla::nueva("sin_loader"))?;
                loaders::instalar(&d, &r, loader, mc, &v.version, &avance).await?
            };
            let p = versiones::preparar(&d, &r, &id, &avance).await?;
            let j = java::preparar(&d, &r, p.version.java_version.as_ref(), &avance).await?;
            println!("{id}: preparada en {:.1} s", t.elapsed().as_secs_f32());
            let carpeta = r.base.join("pruebas").join(&id);
            let t = Instant::now();
            let mut g = juego::abrir(&p, &Pedido { java: &j, carpeta: &carpeta, sesion: &Sesion::demo(), memoria_mb: 2048, entrada: Entrada::Menu, java_extra: &[] })?;
            let pid = g.proceso.id().unwrap_or_default();
            let mut ventana = None;
            while t.elapsed() < Duration::from_secs(segundos) {
                if let Some(s) = g.proceso.try_wait()? {
                    println!("{id}: se cerró solo a los {:.1} s con {s}", t.elapsed().as_secs_f32());
                    return Ok(());
                }
                if ventana.is_none() && juego::tiene_ventana(pid) {
                    ventana = Some(t.elapsed().as_secs_f32());
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
            println!("{id}: ventana a los {ventana:?} s, sigue abierta a los {segundos} s; pid {pid}");
            if !a.iter().any(|x| x == "--dejar") {
                g.proceso.kill().await?;
            }
        }
        "revisar" => {
            // Solo lee: sirve para probar con un .minecraft de verdad.
            let base = std::path::Path::new(arg(1));
            let t = Instant::now();
            let mut mal = vec![];
            let mut n = 0;
            for e in std::fs::read_dir(base.join("mods"))?.flatten().filter(|e| knokim_nucleo::mods::es_mod(&e.file_name().to_string_lossy())) {
                n += 1;
                match knokim_nucleo::mods::leer_ficha(&e.path()) {
                    Ok(f) if !f.id.is_empty() => {}
                    r => mal.push(format!("{:?}: {:?}", e.file_name(), r.map(|f| f.loaders))),
                }
            }
            println!("{n} mods en {} ms, sin ficha: {mal:#?}", t.elapsed().as_millis());
            let m = knokim_nucleo::mundos::listar(base);
            println!("{} mundos, servidores {}", m.len(), knokim_nucleo::servidores::listar(base)?.len());
        }
        "ping" => println!("{:?}", knokim_nucleo::servidores::consultar(arg(1)).await.map(|e| (e.gente, e.tope, e.version, e.ping_ms))),
        "perfil" => {
            let p = knokim_nucleo::perfiles::crear(&r, arg(1), arg(2), Loader::Fabric, "")?;
            println!("{}", p.id);
        }
        "buscar" => {
            let p = knokim_nucleo::perfiles::leer(&r, arg(1))?;
            let h = knokim_nucleo::modrinth::buscar(&d, arg(2), &p, 0).await?;
            println!("{} hallados: {:?}", h.total_hits, h.hits.iter().take(4).map(|x| &x.title).collect::<Vec<_>>());
        }
        "instalar" => {
            println!("{:?}", knokim_nucleo::modrinth::instalar(&d, &r, arg(1), arg(2), None, &avance).await?);
            println!("novedades: {}", knokim_nucleo::modrinth::novedades(&d, &r, arg(1)).await?.len());
        }
        "jugar" => {
            let mut g = knokim_nucleo::perfiles::abrir(&d, &r, arg(1), &Sesion::demo(), 2048, Entrada::Menu, &avance).await?;
            tokio::time::sleep(Duration::from_secs(25)).await;
            println!("sigue abierto: {}", g.proceso.try_wait()?.is_none());
            g.proceso.kill().await?;
        }
        _ => println!("catalogo | loaders <mc> | abrir <mc> [loader] [--segundos n] [--dejar]"),
    }
    Ok(())
}
