//! Prueba el núcleo sin ventana: `knokim-consola abrir 1.21.1 neoforge --segundos 40`.
use knokim_nucleo::{
    Res,
    descargas::{Avance, Descargador},
    java,
    juego::{self, Entrada, Pedido, Sesion},
    loaders::{self, Loader},
    plan,
    rutas::Rutas,
    sistema, versiones,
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
        "crear" => {
            let l = serde_json::from_value(serde_json::json!(arg(3)))?;
            println!("{}", knokim_nucleo::perfiles::crear(&r, arg(1), arg(2), l, a.get(4).map_or("", String::as_str))?.id);
        }
        "menu" => {
            let general = knokim_nucleo::perfiles::General { memoria_mb: 3072, ..Default::default() };
            let mut g = knokim_nucleo::perfiles::abrir(&d, &r, arg(1), &Sesion::demo(), &general, Entrada::Menu, &avance).await?;
            let (t, pid, mut titulo) = (Instant::now(), g.proceso.id().unwrap_or_default(), String::new());
            while t.elapsed() < Duration::from_secs(a.get(2).and_then(|s| s.parse().ok()).unwrap_or(60)) {
                if let Some(s) = g.proceso.try_wait()? {
                    println!("se cerró solo a los {:.0} s con {s}", t.elapsed().as_secs_f32());
                    return Ok(());
                }
                sistema::firmar_ventanas(pid);
                if let Some(x) = sistema::titulo(pid).filter(|x| *x != titulo) {
                    println!("{:.0} s: {x}", t.elapsed().as_secs_f32());
                    titulo = x;
                }
                if std::fs::read_to_string(&g.salida).unwrap_or_default().contains("Sound engine started") {
                    tokio::time::sleep(Duration::from_secs(4)).await;
                    println!("menú a los {:.0} s, título {:?}", t.elapsed().as_secs_f32(), sistema::titulo(pid));
                    break;
                }
                tokio::time::sleep(Duration::from_millis(500)).await;
            }
            g.proceso.kill().await?;
        }
        "crasheos" => {
            // Solo lee: cada informe de una carpeta de Minecraft contra los mods que tiene hoy.
            let base = std::path::Path::new(arg(1));
            let lista = knokim_nucleo::mods::leer_carpeta(&base.join("mods"));
            for e in std::fs::read_dir(base.join("crash-reports"))?.flatten() {
                let t = Instant::now();
                let d = knokim_nucleo::diagnostico::mirar(&String::from_utf8_lossy(&std::fs::read(e.path())?), &lista, &base.join("mods"));
                println!("{:?} ({} ms)", e.file_name(), t.elapsed().as_millis());
                for p in d.problemas {
                    println!("  {:?} {} {:?} {:?}", p.certeza, p.codigo, p.datos, p.arreglos);
                }
            }
        }
        "loaders" => {
            for l in [Loader::Fabric, Loader::Quilt, Loader::Forge, Loader::Neoforge] {
                let o = loaders::opciones(&d, l, arg(1)).await?;
                println!("{l:?}: {} opciones, primera {:?}", o.len(), o.first().map(|x| &x.version));
            }
        }
        "mods" => {
            for _ in 0..2 {
                let t = Instant::now();
                let n = knokim_nucleo::mods::listar(&knokim_nucleo::perfiles::carpeta(&r, arg(1))?)?.len();
                println!("{n} mods en {} ms", t.elapsed().as_millis());
            }
        }
        "plan" => {
            let pedidos: Vec<_> = a[2..].iter().map(|x| x.split_once('@').map_or((x.as_str(), None), |(p, v)| (p, Some(v.to_owned())))).map(|(p, v)| plan::Pedido { proyecto: p.into(), version: v }).collect();
            let t = Instant::now();
            let p = plan::planear(&d, &r, arg(1), &pedidos, &[], &avance).await?;
            for x in &p.pasos {
                println!("{:?} {} {} -> {} ({})", x.motivo, x.nombre, x.antes.as_deref().unwrap_or("nuevo"), x.numero, x.por.as_deref().unwrap_or("-"));
            }
            for x in &p.choques {
                println!("CHOQUE {:?}: {} con {}, pide {}, tiene {}, apagar {:?}", x.que, x.a, x.b, x.pide, x.tiene, x.archivo);
            }
            if let Some(l) = &p.loader {
                println!("LOADER {} -> {} por {}", l.antes, l.a, l.por);
            }
            if std::env::var_os("KNOKIM_APLICAR").is_some() {
                let ids: Vec<_> = p.pasos.iter().map(|x| x.version.clone()).collect();
                println!("puestos {:?}", plan::aplicar(&d, &r, arg(1), &ids, &[], &[], p.loader.as_ref().map(|l| l.a.as_str()), &avance).await?);
            }
            println!("opcionales: {:?}  {:.1} s", p.opcionales.iter().map(|x| &x.nombre).collect::<Vec<_>>(), t.elapsed().as_secs_f32());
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
            let mut g = juego::abrir(&p, &Pedido { java: &j, carpeta: &carpeta, sesion: &Sesion::demo(), memoria_mb: 2048, entrada: Entrada::Menu, java_extra: &[], ventana: Default::default() })?;
            let pid = g.proceso.id().unwrap_or_default();
            let mut ventana = None;
            while t.elapsed() < Duration::from_secs(segundos) {
                if let Some(s) = g.proceso.try_wait()? {
                    println!("{id}: se cerró solo a los {:.1} s con {s}", t.elapsed().as_secs_f32());
                    return Ok(());
                }
                if ventana.is_none() && sistema::tiene_ventana(pid, &g.salida) {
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
        "importar" => {
            use knokim_nucleo::importar;
            println!("{:?}", sistema::mirar_pc());
            let t = Instant::now();
            let v = importar::buscar("26.4.1");
            for p in &v {
let n = |t| p.piezas.iter().filter(|x| x.tipo == t).count();
                use importar::Tipo::*;
                println!("{} ({}) | {} {:?} {} | {} mundos, {} mods, {} servidores, {} recursos, {} shaders, {} MB", p.nombre, p.de, p.mc, p.loader, p.loader_version, n(Mundo), n(Mod), n(Servidor), n(Recurso), n(Shader), p.piezas.iter().map(|x| x.tam).sum::<u64>() >> 20);
            }
            println!("{} ms", t.elapsed().as_millis());
        }
        "fps" => println!("{:#?}", knokim_nucleo::rendimiento::proponer(&d, &r, arg(1)).await?),
        "arreglar" => {
            let c = knokim_nucleo::perfiles::carpeta(&r, arg(1))?;
            let x = knokim_nucleo::diagnostico::revisar(&c, std::time::UNIX_EPOCH)?;
            println!("{:?}", x.problemas);
            if let Some(a) = x.problemas[0].arreglos.first() {
                knokim_nucleo::arreglos::aplicar(&d, &r, arg(1), a, &avance).await?;
                println!("arreglado: {:?}", std::fs::read_dir(c.join("juego/mods"))?.flatten().map(|e| e.file_name()).collect::<Vec<_>>());
            }
        }
        "compartir" => {
            use knokim_nucleo::{compartir, paquetes};
            let (x, e) = compartir::compartir(&d, &r, arg(1)).await?;
            println!("{e}\n{x:?}");
            let v = compartir::mirar(&d, &e).await?;
            println!("{} piezas, {} bytes, {} perdidas", v.piezas.len(), v.tam, v.perdidas);
            let p = compartir::traer(&d, &r, &e, &avance).await?.perfil;
            println!("igual: {}", compartir::receta(&r, &p.id)? == x);
            let f = r.temporal().join("prueba.mrpack");
            println!("faltan {:?}", paquetes::exportar(&d, &r, arg(1), &f).await?);
            println!("{:?}", paquetes::abrir(&d, &r, &f, &avance).await?.perfil.id);
        }
        "ping" => println!("{:?}", knokim_nucleo::servidores::consultar(arg(1)).await.map(|e| (e.gente, e.tope, e.version, e.ping_ms))),
        "perfil" => {
            let p = knokim_nucleo::perfiles::crear(&r, arg(1), arg(2), Loader::Fabric, "")?;
            println!("{}", p.id);
        }
        "buscar" => {
            let p = knokim_nucleo::perfiles::leer(&r, arg(1))?;
            let h = knokim_nucleo::modrinth::buscar(&d, arg(2), knokim_nucleo::modrinth::Clase::Mod, Some(&p), 0).await?;
            println!("{} hallados: {:?}", h.total_hits, h.hits.iter().take(4).map(|x| &x.title).collect::<Vec<_>>());
        }
        "instalar" => {
            println!("{:?}", knokim_nucleo::modrinth::instalar(&d, &r, arg(1), arg(2), None, &avance).await?);
            println!("novedades: {}", knokim_nucleo::modrinth::novedades(&d, &r, arg(1)).await?.len());
        }
        "jugar" => {
            let mut g = knokim_nucleo::perfiles::abrir(&d, &r, arg(1), &Sesion::demo(), &knokim_nucleo::perfiles::General { memoria_mb: 2048, ..Default::default() }, Entrada::Menu, &avance).await?;
            tokio::time::sleep(Duration::from_secs(25)).await;
            println!("sigue abierto: {}", g.proceso.try_wait()?.is_none());
            g.proceso.kill().await?;
        }
        _ => println!("catalogo | loaders <mc> | abrir <mc> [loader] [--segundos n] [--dejar]"),
    }
    Ok(())
}
