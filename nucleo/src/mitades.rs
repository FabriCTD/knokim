//! Busca qué mod rompe el juego prendiendo de a mitades. Lo que ya anduvo queda prendido: así también aparece uno que solo falla junto con otro.
use crate::{
    Falla, Res,
    mods::{self, Mod},
    perfiles, puntos,
    rutas::{Rutas, escribir},
};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeSet, path::{Path, PathBuf}};

type Nombres = BTreeSet<String>;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Busqueda {
    /// Los que estaban prendidos al empezar.
    antes: Nombres,
    sospechosos: Nombres,
    buenos: Nombres,
    prueba: Nombres,
    pruebas: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Estado {
    pub sospechosos: usize,
    /// Cuántas pruebas faltan, más o menos.
    pub faltan: u32,
    pub pruebas: u32,
    /// Quedó uno solo, o varios que se necesitan entre sí y no se pueden separar.
    pub culpables: Vec<Culpable>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Culpable {
    pub archivo: String,
    pub nombre: String,
}

fn archivo(r: &Rutas, perfil: &str) -> Res<PathBuf> {
    Ok(perfiles::carpeta(r, perfil)?.join("busqueda.json"))
}

fn leer(r: &Rutas, perfil: &str) -> Res<Busqueda> {
    let b = std::fs::read(archivo(r, perfil)?).map_err(|e| Falla::nueva("sin_busqueda").por(e))?;
    Ok(serde_json::from_slice(&b)?)
}

/// Un mod con todo lo que necesita para abrir.
fn con_lo_suyo(m: &str, lista: &[Mod]) -> Nombres {
    let (mut v, mut faltan) = (Nombres::new(), vec![m.to_owned()]);
    while let Some(a) = faltan.pop() {
        let Some(x) = lista.iter().find(|x| mods::limpio(&x.archivo) == a) else { continue };
        if v.insert(a) {
            faltan.extend(x.ficha.pide.iter().filter_map(|p| lista.iter().find(|y| y.ficha.id == p.id || y.ficha.da.contains(&p.id))).map(|y| mods::limpio(&y.archivo).to_owned()));
        }
    }
    v
}

/// La tanda que sigue. `None` si los que quedan no se pueden separar.
fn elegir(b: &Busqueda, lista: &[Mod]) -> Option<Nombres> {
    let mut grupos: Vec<Nombres> = b.sospechosos.iter().map(|m| con_lo_suyo(m, lista)).collect();
    grupos.sort_by_key(|g| g.intersection(&b.sospechosos).count());
    let mitad = b.sospechosos.len().div_ceil(2);
    let mut t = Nombres::new();
    for g in grupos {
        let junto: Nombres = t.union(&g).cloned().collect();
        let n = junto.intersection(&b.sospechosos).count();
        if n < b.sospechosos.len() && (t.is_empty() || n <= mitad) {
            t = junto;
        }
    }
    (!t.is_empty()).then(|| t.union(&b.buenos).cloned().collect())
}

fn avanzar(b: &mut Busqueda, lista: &[Mod]) {
    b.prueba = if b.sospechosos.len() > 1 { elegir(b, lista).unwrap_or_default() } else { Nombres::new() };
}

fn anotar(b: &mut Busqueda, anduvo: bool, lista: &[Mod]) {
    b.pruebas += 1;
    if anduvo {
        b.sospechosos = b.sospechosos.difference(&b.prueba).cloned().collect();
        b.buenos = std::mem::take(&mut b.prueba);
    } else {
        b.sospechosos = b.sospechosos.intersection(&b.prueba).cloned().collect();
    }
    avanzar(b, lista);
}

fn estado(b: &Busqueda, lista: &[Mod]) -> Estado {
    let n = b.sospechosos.len();
    let culpables = if b.prueba.is_empty() {
        lista.iter().filter(|m| b.sospechosos.contains(mods::limpio(&m.archivo))).map(|m| Culpable { archivo: mods::limpio(&m.archivo).into(), nombre: m.ficha.nombre.clone() }).collect()
    } else {
        vec![]
    };
    Estado { sospechosos: n, faltan: if culpables.is_empty() { n.max(1).next_power_of_two().ilog2() } else { 0 }, pruebas: b.pruebas, culpables }
}

fn prender(carpeta: &Path, lista: &[Mod], cuales: &Nombres, entre: &Nombres) -> Res<()> {
    for m in lista.iter().filter(|m| entre.contains(mods::limpio(&m.archivo))) {
        let va = cuales.contains(mods::limpio(&m.archivo));
        if m.activo != va {
            mods::alternar(carpeta, &m.archivo, va)?;
        }
    }
    Ok(())
}

fn dejar(r: &Rutas, perfil: &str, b: &Busqueda, lista: &[Mod]) -> Res<Estado> {
    // Primero lo anotado: si se corta al renombrar, igual se sabe cómo volver.
    escribir(&archivo(r, perfil)?, &serde_json::to_vec(b)?)?;
    let e = estado(b, lista);
    let cuales = if e.culpables.is_empty() { &b.prueba } else { &b.antes };
    prender(&perfiles::carpeta(r, perfil)?, lista, cuales, &b.antes)?;
    Ok(e)
}

pub fn empezar(r: &Rutas, perfil: &str) -> Res<Estado> {
    if archivo(r, perfil)?.exists() {
        terminar(r, perfil)?;
    }
    let lista = mods::listar(&perfiles::carpeta(r, perfil)?)?;
    let antes: Nombres = lista.iter().filter(|m| m.activo).map(|m| m.archivo.clone()).collect();
    if antes.is_empty() {
        return Err(Falla::nueva("sin_mods"));
    }
    puntos::crear(r, perfil, "busqueda")?;
    let mut b = Busqueda { sospechosos: antes.clone(), antes, ..Default::default() };
    let activos: Vec<Mod> = lista.iter().filter(|m| m.activo).cloned().collect();
    avanzar(&mut b, &activos);
    dejar(r, perfil, &b, &lista)
}

pub fn responder(r: &Rutas, perfil: &str, anduvo: bool) -> Res<Estado> {
    let mut b = leer(r, perfil)?;
    let lista = mods::listar(&perfiles::carpeta(r, perfil)?)?;
    let propios: Vec<Mod> = lista.iter().filter(|m| b.antes.contains(mods::limpio(&m.archivo))).cloned().collect();
    if !b.prueba.is_empty() {
        anotar(&mut b, anduvo, &propios);
    }
    dejar(r, perfil, &b, &lista)
}

pub fn ver(r: &Rutas, perfil: &str) -> Res<Option<Estado>> {
    if !archivo(r, perfil)?.exists() {
        return Ok(None);
    }
    Ok(Some(estado(&leer(r, perfil)?, &mods::listar(&perfiles::carpeta(r, perfil)?)?)))
}

/// Deja prendidos los mismos que antes de buscar.
pub fn terminar(r: &Rutas, perfil: &str) -> Res<()> {
    let b = leer(r, perfil)?;
    let c = perfiles::carpeta(r, perfil)?;
    prender(&c, &mods::listar(&c)?, &b.antes, &b.antes)?;
    std::fs::remove_file(archivo(r, perfil)?)?;
    Ok(())
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use crate::mods::{Ficha, Pide};

    fn m(id: &str, pide: &[&str]) -> Mod {
        let pide = pide.iter().map(|p| Pide { id: (*p).into(), version: "*".into() }).collect();
        Mod { archivo: format!("{id}.jar"), activo: true, tam: 1, origen: None, ficha: Ficha { id: id.into(), nombre: id.into(), pide, ..Default::default() } }
    }

    fn buscar(lista: &[Mod], falla: impl Fn(&Nombres) -> bool) -> (Vec<String>, u32) {
        let todos: Nombres = lista.iter().map(|m| m.archivo.clone()).collect();
        let mut b = Busqueda { antes: todos.clone(), sospechosos: todos, ..Default::default() };
        avanzar(&mut b, lista);
        while !b.prueba.is_empty() {
            for a in &b.prueba {
                assert!(con_lo_suyo(a, lista).is_subset(&b.prueba), "{a} quedó sin lo que necesita");
            }
            let anduvo = !falla(&b.prueba);
            anotar(&mut b, anduvo, lista);
            assert!(b.pruebas < 40);
        }
        (estado(&b, lista).culpables.into_iter().map(|c| c.nombre).collect(), b.pruebas)
    }

    #[test]
    fn encuentra_a_cada_uno() {
        let lista: Vec<Mod> = (0..130).map(|i| m(&format!("m{i}"), if i % 3 == 0 { &["lib"] } else { &[] })).chain([m("lib", &[])]).collect();
        for i in [0, 1, 64, 129] {
            let (c, n) = buscar(&lista, |t| t.contains(&format!("m{i}.jar")));
            assert_eq!(c, [format!("m{i}")]);
            assert!(n <= 10, "{n} pruebas");
        }
    }

    #[test]
    fn encuentra_uno_que_falla_con_otro() {
        let lista: Vec<Mod> = (0..20).map(|i| m(&format!("m{i}"), &[])).collect();
        for (a, b) in [(1, 2), (0, 19), (7, 13)] {
            let (c, _) = buscar(&lista, |t| t.contains(&format!("m{a}.jar")) && t.contains(&format!("m{b}.jar")));
            assert!(c == [format!("m{a}")] || c == [format!("m{b}")], "{c:?}");
        }
    }

    #[test]
    fn inseparables_y_vuelta_atras() {
        let lista = [m("a", &["b"]), m("b", &["a"]), m("c", &[])];
        assert_eq!(buscar(&lista, |t| t.contains("a.jar")).0, ["a", "b"]);

        let t = tempfile::tempdir().unwrap();
        let r = Rutas::nuevas(t.path());
        let p = perfiles::crear(&r, "a", "1.21.1", crate::loaders::Loader::Fabric, "").unwrap();
        let c = perfiles::carpeta_juego(&r, &p.id).unwrap().join("mods");
        for n in ["a.jar", "b.jar", "c.jar", "d.jar.disabled"] {
            std::fs::write(c.join(n), n).unwrap();
        }
        let e = empezar(&r, &p.id).unwrap();
        assert!(e.culpables.is_empty() && c.join("d.jar.disabled").exists());
        responder(&r, &p.id, false).unwrap();
        terminar(&r, &p.id).unwrap();
        assert!(["a.jar", "b.jar", "c.jar", "d.jar.disabled"].iter().all(|n| c.join(n).exists()));
        assert!(ver(&r, &p.id).unwrap().is_none());
    }
}
