//! Explica por qué se cerró Minecraft. Trabaja con reglas, sin mandar nada a ningún lado, y dice cuán segura está.
use crate::{
    Res,
    mods::{self, Mod},
    rangos,
};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, io::Read, path::{Path, PathBuf}, time::SystemTime};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Certeza {
    Seguro,
    Probable,
    NoSe,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "que", rename_all = "snake_case")]
pub enum Arreglo {
    /// `rango` en formato de Forge o Fabric; vacío es cualquiera.
    Instalar { id: String, rango: String },
    Actualizar { archivo: String, nombre: String },
    Apagar { archivo: String, nombre: String },
    Memoria { mas: bool },
}

#[derive(Debug, Clone, Serialize)]
pub struct Problema {
    pub codigo: &'static str,
    pub certeza: Certeza,
    pub datos: BTreeMap<&'static str, String>,
    pub arreglos: Vec<Arreglo>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Diagnostico {
    pub problemas: Vec<Problema>,
    /// Las líneas que importan, sin el nombre de usuario de Windows.
    pub detalle: String,
}

/// Fabric y Quilt se quedan con un cartel abierto en vez de cerrarse: estas líneas salen igual en cualquier idioma.
pub fn fallo_abierto(salida: &str) -> bool {
    ["Incompatible mods found!", "Mod resolution failed", "Uncaught exception in thread \"main\"", "A mod crashed on startup!"].iter().any(|x| salida.contains(x))
}

const SALIDA: &str = "logs/knokim-salida.log";

fn leer_salida(juego: &Path) -> String {
    let mut b = vec![];
    if let Ok(f) = std::fs::File::open(juego.join(SALIDA)) {
        // Un mod puede escribir cientos de MB: lo que explica un arranque está al principio.
        let _ = f.take(16 << 20).read_to_end(&mut b);
    }
    String::from_utf8_lossy(&b).into_owned()
}

fn informe(juego: &Path, desde: SystemTime) -> Option<PathBuf> {
    let l = std::fs::read_dir(juego.join("crash-reports")).ok()?;
    l.flatten().filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path()))).filter(|(m, _)| *m >= desde).max().map(|(_, p)| p)
}

/// El juego sigue abierto, pero mostrando un cartel de error en vez del menú.
pub fn trabado(juego: &Path, desde: SystemTime) -> bool {
    fallo_abierto(&leer_salida(juego)) || informe(juego, desde).and_then(|i| std::fs::read(i).ok()).is_some_and(|b| String::from_utf8_lossy(&b).contains("Failure message: "))
}

/// Para cuando no se vio con qué código cerró.
pub fn hubo_falla(juego: &Path, desde: SystemTime) -> bool {
    let salida = leer_salida(juego);
    informe(juego, desde).is_some() || fallo_abierto(&salida) || salida.contains("A fatal error has been detected by the Java Runtime") || salida.contains("insufficient memory for the Java Runtime")
}

pub fn revisar(perfil: &Path, desde: SystemTime) -> Res<Diagnostico> {
    let juego = perfil.join("juego");
    let mut texto = leer_salida(&juego);
    if let Some(i) = informe(&juego, desde) {
        texto = format!("{}\n{texto}", String::from_utf8_lossy(&std::fs::read(i)?));
    }
    Ok(mirar(&texto, &mods::listar(perfil)?, &juego.join("mods")))
}

/// Las reglas primero. Si ninguna alcanza, se busca de qué mod es el código que falló.
pub fn mirar(texto: &str, lista: &[Mod], carpeta: &Path) -> Diagnostico {
    let mut d = explicar(texto, lista);
    if d.problemas[0].codigo == "no_se"
        && let Some(m) = por_codigo(texto, lista, carpeta)
    {
        d.problemas = vec![Problema {
            codigo: "mod_fallo",
            certeza: Certeza::Probable,
            datos: BTreeMap::from([("mod", m.ficha.nombre.clone())]),
            arreglos: vec![Arreglo::Actualizar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() }, Arreglo::Apagar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() }],
        }];
    }
    d
}

/// De una línea como "at TRANSFORMER/balm@21/net.blay09.mods.balm.Balm.init(Balm.java:3)" saca la clase.
fn clase_de(linea: &str) -> Option<String> {
    let l = linea.trim().strip_prefix("at ")?;
    let camino = l.split('(').next()?.rsplit('/').next()?;
    let (clase, _) = camino.rsplit_once('.')?;
    let clase = clase.split('$').next()?;
    let ajena = ["java.", "javax.", "jdk.", "sun.", "com.sun.", "net.minecraft.", "com.mojang.", "org.spongepowered.", "net.fabricmc.", "org.quiltmc.", "net.neoforged.", "net.minecraftforge.", "cpw.mods.", "org.lwjgl.", "it.unimi.", "io.netty.", "com.google.", "com.llamalad7."];
    (clase.contains('.') && !ajena.iter().any(|a| clase.starts_with(a))).then(|| clase.replace('.', "/"))
}

fn por_codigo<'a>(texto: &str, lista: &'a [Mod], carpeta: &Path) -> Option<&'a Mod> {
    let mut vistas = vec![];
    // Lo más cerca del error es la última causa, y en cada una, la primera línea.
    let desde = texto.find("-- Head --").or_else(|| texto.find("A detailed walkthrough")).unwrap_or(texto.len());
    let principal = &texto[..desde];
    for bloque in principal.split("Caused by: ").collect::<Vec<_>>().into_iter().rev().take(6) {
        // Un método que un mod metió en el juego lleva el nombre del mod: "handler$zza000$sodium$algo".
        for l in bloque.lines().filter(|l| l.trim_start().starts_with("at ")).take(40) {
            let marcado = l.split('(').next().unwrap_or_default().split('$').find_map(|x| lista.iter().find(|m| m.activo && m.ficha.id.len() > 2 && m.ficha.id == x));
            if marcado.is_some() {
                return marcado;
            }
            if let Some(c) = clase_de(l).filter(|c| !vistas.contains(c)) {
                vistas.push(c);
            }
        }
    }
    vistas.truncate(60);
    let mut mejor: Option<(usize, &Mod)> = None;
    for m in lista.iter().filter(|m| m.activo) {
        let Ok(f) = std::fs::File::open(carpeta.join(&m.archivo)) else { continue };
        let Ok(z) = zip::ZipArchive::new(std::io::BufReader::new(f)) else { continue };
        let tope = mejor.map_or(vistas.len(), |(i, _)| i);
        if let Some(i) = vistas[..tope].iter().position(|c| z.index_for_name(&format!("{c}.class")).is_some()) {
            mejor = Some((i, m));
        }
    }
    mejor.map(|(_, m)| m)
}

fn entre<'a>(s: &'a str, a: &str, b: &str) -> Option<&'a str> {
    let i = s.find(a)? + a.len();
    let f = s[i..].find(b)? + i;
    Some(&s[i..f])
}

/// Un mod que no está solo se conoce por su nombre interno: "simple_voice_chat".
fn presentable(id: &str) -> String {
    let mut l = id.chars();
    l.next().map(|c| c.to_uppercase().collect::<String>() + &l.as_str().replace(['_', '-'], " ")).unwrap_or_default()
}

pub fn explicar(texto: &str, lista: &[Mod]) -> Diagnostico {
    let mut p: Vec<Problema> = vec![];
    let nombre = |id: &str| lista.iter().find(|m| m.ficha.id == id).map_or_else(|| presentable(id), |m| m.ficha.nombre.clone());
    let puesto = |id: &str| lista.iter().find(|m| m.activo && m.ficha.id == id);
    let mut sumar = |x: Problema| {
        if !p.iter().any(|y| y.codigo == x.codigo && y.datos == x.datos) {
            p.push(x);
        }
    };

    // NeoForge y Forge: "Mod A requires B 1.4 or above, and below 1.5" y abajo "Currently, B is not installed".
    let lineas: Vec<&str> = texto.lines().collect();
    for (i, l) in lineas.iter().enumerate() {
        let Some(f) = l.trim().strip_prefix("Failure message: ") else { continue };
        let despues = lineas[i + 1..].iter().take(3).map(|s| s.trim()).find(|s| s.starts_with("Currently, "));
        let Some((quien, resto)) = f.strip_prefix("Mod ").and_then(|r| r.split_once(' ')) else { continue };
        let ahora = despues.and_then(|s| s.split_once(" is ")).map(|(_, v)| v.trim()).unwrap_or_default();
        if let Some(pedido) = resto.strip_prefix("requires ") {
            let (que, cuanto) = pedido.split_once(' ').unwrap_or((pedido, ""));
            sumar(dependencia(quien, que, &rango_de(cuanto), if ahora == "not installed" { "" } else { ahora }, &nombre, puesto(que), puesto(quien)));
        } else if let Some(c) = resto.strip_prefix("is incompatible with ") {
            let (que, cuanto) = c.split_once(' ').unwrap_or((c, ""));
            let rango = cuanto.strip_prefix("below ").map(|v| format!("[{v},)")).unwrap_or_default();
            sumar(choque(quien, que, &rango, ahora, &nombre, puesto(que), puesto(quien)));
        }
    }

    // Fabric y Quilt: "HARD_DEP waystones 21.1.48 {depends balm @ [>=1.0]}".
    for l in lineas.iter().filter(|l| l.contains("Reason: [") && !l.contains("Immediate")) {
        for trozo in l.split("HARD_DEP").skip(1) {
            let quien = trozo.trim_start_matches(|c: char| c == '_' || c.is_ascii_uppercase()).trim().split(' ').next().unwrap_or_default();
            let Some(dentro) = entre(trozo, "{", "}") else { continue };
            let Some((tipo, resto)) = dentro.split_once(' ') else { continue };
            let Some((que, rango)) = resto.split_once(" @ ") else { continue };
            let rango = rango.trim().trim_start_matches('[').trim_end_matches(']').replace(", ", " || ");
            let tiene = puesto(que).map(|m| m.ficha.version.clone()).unwrap_or_default();
            if tipo == "depends" {
                sumar(dependencia(quien, que, &rango, &tiene, &nombre, puesto(que), puesto(quien)));
            } else {
                sumar(choque(quien, que, "", &tiene, &nombre, puesto(que), puesto(quien)));
            }
        }
    }

    let mut ids: BTreeMap<&str, Vec<&Mod>> = BTreeMap::new();
    for m in lista.iter().filter(|m| m.activo && !m.ficha.id.is_empty()) {
        ids.entry(&m.ficha.id).or_default().push(m);
    }
    for (_, mut v) in ids.into_iter().filter(|(_, v)| v.len() > 1) {
        v.sort_by(|a, b| rangos::comparar(&a.ficha.version, &b.ficha.version));
        let avisado = texto.contains("Duplicate mods") || texto.contains("duplicate mods") || texto.contains("DuplicateMods");
        sumar(Problema {
            codigo: "repetido",
            certeza: if avisado { Certeza::Seguro } else { Certeza::Probable },
            datos: BTreeMap::from([("mod", v[0].ficha.nombre.clone())]),
            arreglos: v[..v.len() - 1].iter().map(|m| Arreglo::Apagar { archivo: m.archivo.clone(), nombre: format!("{} {}", m.ficha.nombre, m.ficha.version) }).collect(),
        });
    }

    let simple = |codigo, certeza, arreglos| Problema { codigo, certeza, datos: BTreeMap::new(), arreglos };
    if texto.contains("java.lang.OutOfMemoryError") {
        sumar(simple("sin_memoria", Certeza::Seguro, vec![Arreglo::Memoria { mas: true }]));
    }
    if texto.contains("Could not reserve enough space") || texto.contains("insufficient memory for the Java Runtime") {
        sumar(simple("demasiada_memoria", Certeza::Seguro, vec![Arreglo::Memoria { mas: false }]));
    }
    if texto.contains("UnsupportedClassVersionError") {
        sumar(simple("otro_java", Certeza::Seguro, vec![]));
    }
    // Hasta la 1.12.2 el juego le pregunta a xrandr las medidas de la pantalla, y sin él se cierra.
    if texto.contains("LinuxDisplay.getAvailableDisplayModes") {
        sumar(simple("sin_xrandr", Certeza::Seguro, vec![]));
    }
    if texto.contains("does not appear to support OpenGL") || texto.contains("GLFW error 65542") || texto.contains("GLFW error 65543") {
        sumar(simple("video", Certeza::Seguro, vec![]));
    }

    if texto.contains("A fatal error has been detected by the Java Runtime") && ["[nvoglv64.dll", "[atio6axx.dll", "[atig6pxx.dll", "[ig9icd64.dll", "[igxelpicd64.dll", "[ig75icd64.dll"].iter().any(|d| texto.contains(d)) {
        sumar(simple("driver", Certeza::Probable, vec![]));
    }

    if p.is_empty() {
        // El que no pudo meter su cambio es el sospechoso, y si nombra a otro mod, probablemente no se lleven por versión.
        let culpa = lineas.iter().filter(|l| l.contains("Mixin")).find_map(|l| {
            let l = l.strip_prefix("Caused by: ").unwrap_or(l);
            let falla = l.contains("Attach error for") || l.contains("apply for mod") || l.contains("Critical injection failure") || l.contains("InjectionError") || l.contains("MixinApplyError");
            let id = entre(l, "from mod ", " ").or_else(|| entre(l, "apply for mod ", " "))?;
            falla.then(|| (id.trim_end_matches([',', ']', ':']), l))
        });
        if let Some((m, l)) = culpa.and_then(|(id, l)| puesto(id).map(|m| (m, l))) {
            let donde = l.replace(['$', '/'], ".").to_lowercase();
            let otro = lista.iter().find(|o| o.activo && o.ficha.id.len() > 3 && o.ficha.id != m.ficha.id && donde.contains(&format!(".{}.", o.ficha.id)));
            let mut datos = BTreeMap::from([("mod", m.ficha.nombre.clone())]);
            let mut arreglos = vec![Arreglo::Actualizar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() }];
            if let Some(o) = otro {
                datos.insert("otro", o.ficha.nombre.clone());
                arreglos.push(Arreglo::Actualizar { archivo: o.archivo.clone(), nombre: o.ficha.nombre.clone() });
            }
            arreglos.push(Arreglo::Apagar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() });
            p.push(Problema { codigo: if otro.is_some() { "no_se_llevan" } else { "mod_fallo" }, certeza: Certeza::Probable, datos, arreglos });
        }
    }
    // Fabric y Quilt dicen de quién era lo que no arrancó: "due to errors, provided by 'sodium' at ...".
    if p.is_empty()
        && let Some(m) = lineas.iter().find_map(|l| {
            let id = if l.contains("due to errors") {
                entre(l, "provided by '", "'")
            } else {
                ["Error parsing or using Mixin config ", "Failed to read accessWidener file from mod ", "Failed to read classTweaker file from mod "].iter().any(|x| l.contains(x)).then(|| l.rsplit_once("mod ")).flatten().map(|(_, id)| id.trim())
            };
            puesto(id?)
        })
    {
        p.push(Problema {
            codigo: "mod_fallo",
            certeza: Certeza::Probable,
            datos: BTreeMap::from([("mod", m.ficha.nombre.clone())]),
            arreglos: vec![Arreglo::Actualizar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() }, Arreglo::Apagar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() }],
        });
    }
    if p.is_empty() {
        p.push(Problema { codigo: "no_se", certeza: Certeza::NoSe, datos: BTreeMap::new(), arreglos: vec![] });
    }
    Diagnostico { problemas: p, detalle: recortar(&lineas) }
}

fn dependencia(quien: &str, que: &str, rango: &str, tiene: &str, nombre: &dyn Fn(&str) -> String, dep: Option<&Mod>, autor: Option<&Mod>) -> Problema {
    let mut datos = BTreeMap::from([("mod", nombre(quien)), ("falta", nombre(que))]);
    let mut arreglos = vec![];
    // El juego y el loader no se cambian como un mod.
    let propio = matches!(que, "minecraft" | "java" | "fabricloader" | "quilt_loader" | "neoforge" | "forge");
    if !propio {
        arreglos.push(Arreglo::Instalar { id: que.into(), rango: rango.into() });
    }
    if let Some(a) = autor {
        if propio || dep.is_some() {
            arreglos.push(Arreglo::Actualizar { archivo: a.archivo.clone(), nombre: a.ficha.nombre.clone() });
        }
        arreglos.push(Arreglo::Apagar { archivo: a.archivo.clone(), nombre: a.ficha.nombre.clone() });
    }
    if !tiene.is_empty() {
        datos.insert("tiene", tiene.into());
    }
    let codigo = if propio { "otra_version_juego" } else if tiene.is_empty() { "falta_mod" } else { "version_equivocada" };
    Problema { codigo, certeza: Certeza::Seguro, datos, arreglos }
}

fn choque(quien: &str, que: &str, rango: &str, tiene: &str, nombre: &dyn Fn(&str) -> String, dep: Option<&Mod>, autor: Option<&Mod>) -> Problema {
    let mut arreglos = vec![];
    if !rango.is_empty() {
        arreglos.push(Arreglo::Instalar { id: que.into(), rango: rango.into() });
    }
    for m in [autor, dep].into_iter().flatten() {
        arreglos.push(Arreglo::Apagar { archivo: m.archivo.clone(), nombre: m.ficha.nombre.clone() });
    }
    Problema { codigo: "no_van_juntos", certeza: Certeza::Seguro, datos: BTreeMap::from([("mod", nombre(quien)), ("otro", nombre(que)), ("tiene", tiene.into())]), arreglos }
}

/// "1.4.31 or above, and below 1.5.0" pasa a "[1.4.31,1.5.0)".
fn rango_de(s: &str) -> String {
    let s = s.trim();
    let (mut min, mut max) = ("", String::from(")"));
    for p in s.split(", and ").flat_map(|x| x.split(" and ")) {
        if let Some(v) = p.strip_suffix(" or above") {
            min = v.trim();
        } else if let Some(v) = p.strip_prefix("below ") {
            max = format!("{})", v.trim());
        } else if let Some(v) = p.strip_suffix(" or below") {
            max = format!("{}]", v.trim());
        } else if !p.contains(' ') && !p.is_empty() && p != "any" {
            return format!("[{p}]");
        }
    }
    if min.is_empty() && max == ")" { String::new() } else { format!("[{min},{max}") }
}

fn recortar(lineas: &[&str]) -> String {
    let interesa = |l: &&&str| {
        let l = l.trim();
        ["Failure message", "Currently,", "Caused by", "Exception", "Error", "Reason:", "Description:", "ERROR", "FATAL"].iter().any(|x| l.contains(x)) && !l.starts_with("at ") && !l.contains("<log4j:")
    };
    let mut v: Vec<String> = lineas.iter().filter(interesa).take(30).map(|l| l.trim().chars().take(300).collect()).collect();
    v.dedup();
    let mut t = v.join("\n");
    // El informe se comparte para pedir ayuda: no lleva el nombre de la persona.
    if let Ok(u) = std::env::var("USERNAME") {
        for b in ["\\", "/"] {
            t = t.replace(&format!("Users{b}{u}"), &format!("Users{b}..."));
        }
    }
    t
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use crate::mods::Ficha;

    fn m(id: &str, version: &str) -> Mod {
        Mod { archivo: format!("{id}.jar"), activo: true, tam: 1, origen: None, ficha: Ficha { id: id.into(), nombre: id.into(), version: version.into(), ..Default::default() } }
    }

    #[test]
    fn neoforge() {
        let t = "\tFailure message: Mod petrolsparts requires petrolpark 1.4.31 or above, and below 1.5.0\n\t\tCurrently, petrolpark is 1.4.30\n";
        let d = explicar(t, &[m("petrolsparts", "1.2.10"), m("petrolpark", "1.4.30")]);
        assert_eq!((d.problemas[0].codigo, d.problemas[0].certeza), ("version_equivocada", Certeza::Seguro));
        assert_eq!(d.problemas[0].arreglos[0], Arreglo::Instalar { id: "petrolpark".into(), rango: "[1.4.31,1.5.0)".into() });
        let t = "Failure message: Mod itrcpttools requires pmweather 0.17.0 or above\n\t\tCurrently, pmweather is not installed\n";
        assert_eq!(explicar(t, &[m("itrcpttools", "1")]).problemas[0].codigo, "falta_mod");
        let t = "Failure message: Mod veil is incompatible with sodium below 0.8.12-alpha.2+mc1.21.1\n\t\tCurrently, sodium is 0.6.13+mc1.21.1\n";
        assert_eq!(explicar(t, &[m("sodium", "0.6.13")]).problemas[0].codigo, "no_van_juntos");
    }

    #[test]
    fn fabric_en_cualquier_idioma() {
        let t = "<log4j:Message><![CDATA[Reason: [HARD_DEP waystones 21.1.48 {depends balm @ [*]}]]]></log4j:Message>";
        let d = explicar(t, &[m("waystones", "21.1.48")]);
        assert_eq!(d.problemas[0].codigo, "falta_mod");
        assert_eq!(d.problemas[0].arreglos[0], Arreglo::Instalar { id: "balm".into(), rango: "*".into() });
    }

    #[test]
    fn explica_que_falta_xrandr() {
        let t = "java.lang.ExceptionInInitializerError\nCaused by: java.lang.ArrayIndexOutOfBoundsException: 0\n\tat org.lwjgl.opengl.LinuxDisplay.getAvailableDisplayModes(LinuxDisplay.java:951)";
        assert_eq!(explicar(t, &[]).problemas[0].codigo, "sin_xrandr");
    }

    #[test]
    fn encuentra_el_mod_por_su_codigo() {
        use std::io::Write;
        let t = tempfile::tempdir().unwrap();
        for (n, c) in [("a.jar", "com/uno/Cosa.class"), ("b.jar", "com/dos/Otra.class")] {
            let mut z = zip::ZipWriter::new(std::fs::File::create(t.path().join(n)).unwrap());
            z.start_file(c, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(b"x").unwrap();
            z.finish().unwrap();
        }
        let texto = "java.lang.IllegalStateException: x\n\tat knot//net.minecraft.class_1.a(class_1.java:1)\n\tat knot//com.uno.Cosa.b(Cosa.java:2)\nCaused by: java.lang.NullPointerException\n\tat TRANSFORMER/b@1/com.dos.Otra$1.c(Otra.java:3)\n-- Head --\n\tat com.uno.Cosa.b(Cosa.java:2)";
        let d = mirar(texto, &[m("a", "1"), m("b", "1")], t.path());
        assert_eq!((d.problemas[0].codigo, d.problemas[0].certeza, d.problemas[0].datos["mod"].as_str()), ("mod_fallo", Certeza::Probable, "b"));
        let d = mirar("java.lang.X\n\tat net.minecraft.class_1.handler$zza000$a$algo(class_1.java:1)", &[m("a", "1"), m("abc", "1")], t.path());
        assert_eq!(d.problemas[0].codigo, "no_se", "un nombre de una letra no alcanza");
        let d = mirar("java.lang.X\n\tat net.minecraft.class_1.handler$zza000$abc$algo(class_1.java:1)", &[m("a", "1"), m("abc", "1")], t.path());
        assert_eq!(d.problemas[0].datos["mod"], "abc");
    }

    #[test]
    fn mixin_y_lo_que_no_sabe() {
        let t = "Caused by: org.spongepowered.asm.mixin.transformer.throwables.MixinPreProcessorException: Attach error for mixins.iris.compat.sodium.json:MixinRenderSectionManager from mod iris during activity: [Lnet/caffeinemc/mods/sodium/client/gui/SodiumGameOptions$X;]";
        let d = explicar(t, &[m("iris", "1"), m("sodium", "0.8.12")]);
        assert_eq!((d.problemas[0].codigo, d.problemas[0].certeza), ("no_se_llevan", Certeza::Probable));
        let t = "java.lang.RuntimeException: Could not execute entrypoint stage 'main' due to errors, provided by 'iris' at 'x.Y'!";
        assert_eq!(explicar(t, &[m("iris", "1")]).problemas[0].datos["mod"], "iris");
        let t = "java.lang.RuntimeException: Error parsing or using Mixin config roto.mixins.json for mod roto\n\tat x";
        assert_eq!(explicar(t, &[m("roto", "1")]).problemas[0].datos["mod"], "roto");
        assert_eq!(explicar("java.lang.NullPointerException", &[m("iris", "1")]).problemas[0].codigo, "no_se");
    }
}
