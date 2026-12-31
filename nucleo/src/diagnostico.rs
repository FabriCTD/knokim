//! Explica por qué se cerró Minecraft. Trabaja con reglas, sin mandar nada a ningún lado, y dice cuán segura está.
use crate::{
    Res,
    mods::{self, Mod},
    rangos,
};
use serde::Serialize;
use std::{collections::BTreeMap, path::Path, time::SystemTime};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Certeza {
    Seguro,
    Probable,
    NoSe,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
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

/// Fabric se queda con un cartel abierto en vez de cerrarse: esta línea sale igual en cualquier idioma.
pub fn fallo_abierto(salida: &str) -> bool {
    salida.contains("Incompatible mods found!") || salida.contains("Mod resolution failed")
}

pub fn revisar(perfil: &Path, desde: SystemTime) -> Res<Diagnostico> {
    let juego = perfil.join("juego");
    let mut texto = String::from_utf8_lossy(&std::fs::read(juego.join("logs/knokim-salida.log")).unwrap_or_default()).into_owned();
    let informe = std::fs::read_dir(juego.join("crash-reports"))
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .filter(|(m, _)| *m >= desde)
        .max();
    if let Some((_, i)) = informe {
        texto = format!("{}\n{texto}", String::from_utf8_lossy(&std::fs::read(i)?));
    }
    Ok(explicar(&texto, &mods::listar(perfil)?))
}

fn entre<'a>(s: &'a str, a: &str, b: &str) -> Option<&'a str> {
    let i = s.find(a)? + a.len();
    let f = s[i..].find(b)? + i;
    Some(&s[i..f])
}

pub fn explicar(texto: &str, lista: &[Mod]) -> Diagnostico {
    let mut p: Vec<Problema> = vec![];
    let nombre = |id: &str| lista.iter().find(|m| m.ficha.id == id).map_or_else(|| id.to_owned(), |m| m.ficha.nombre.clone());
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
    if texto.contains("does not appear to support OpenGL") || texto.contains("GLFW error 65542") || texto.contains("GLFW error 65543") {
        sumar(simple("video", Certeza::Seguro, vec![]));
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
    fn mixin_y_lo_que_no_sabe() {
        let t = "Caused by: org.spongepowered.asm.mixin.transformer.throwables.MixinPreProcessorException: Attach error for mixins.iris.compat.sodium.json:MixinRenderSectionManager from mod iris during activity: [Lnet/caffeinemc/mods/sodium/client/gui/SodiumGameOptions$X;]";
        let d = explicar(t, &[m("iris", "1"), m("sodium", "0.8.12")]);
        assert_eq!((d.problemas[0].codigo, d.problemas[0].certeza), ("no_se_llevan", Certeza::Probable));
        assert_eq!(explicar("java.lang.NullPointerException", &[m("iris", "1")]).problemas[0].codigo, "no_se");
    }
}
