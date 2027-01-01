//! Compara versiones y entiende los dos formatos de requisito: el de Fabric (`>=1.2 <2`) y el de Forge (`[1.2,2)`).
use std::cmp::Ordering;

pub fn comparar(a: &str, b: &str) -> Ordering {
    let (na, pa) = partir(a);
    let (nb, pb) = partir(b);
    for i in 0..na.len().max(nb.len()) {
        let o = na.get(i).unwrap_or(&0).cmp(nb.get(i).unwrap_or(&0));
        if o != Ordering::Equal {
            return o;
        }
    }
    // Una versión previa va antes que la terminada: 1.0-beta < 1.0.
    match (pa.is_empty(), pb.is_empty()) {
        (true, true) => Ordering::Equal,
        (true, false) => Ordering::Greater,
        (false, true) => Ordering::Less,
        _ => previas(pa, pb),
    }
}

/// `beta.10` va después de `beta.9`.
fn previas(a: &str, b: &str) -> Ordering {
    let (mut a, mut b) = (a.split('.'), b.split('.'));
    loop {
        let o = match (a.next(), b.next()) {
            (None, None) => return Ordering::Equal,
            (None, _) => Ordering::Less,
            (_, None) => Ordering::Greater,
            (Some(x), Some(y)) => match (x.parse::<u64>(), y.parse::<u64>()) {
                (Ok(x), Ok(y)) => x.cmp(&y),
                _ => x.cmp(y),
            },
        };
        if o.is_ne() {
            return o;
        }
    }
}

/// En Forge lo que va después del guion suele ser parte de la versión: `1.21.1-21.0.9` es mayor que `1.21.1`.
fn comparar_maven(a: &str, b: &str) -> Ordering {
    let partes = |v: &str| -> Vec<(i8, u64, String)> {
        v.trim().split('+').next().unwrap_or_default().split(['.', '-']).filter(|x| !x.is_empty()).map(|x| match x.parse() {
            Ok(n) => (1, n, String::new()),
            Err(_) => {
                let x = x.to_lowercase();
                let previa = ["alpha", "beta", "rc", "pre", "snapshot", "milestone"].iter().any(|p| x.starts_with(p));
                (if previa { -1 } else { 0 }, 0, x)
            }
        }).collect()
    };
    let (a, b) = (partes(a), partes(b));
    for i in 0..a.len().max(b.len()) {
        let nada = |otra: Option<&(i8, u64, String)>| if otra.is_some_and(|o| o.0 == 1) { (1, 0, String::new()) } else { (0, 0, String::new()) };
        let o = a.get(i).cloned().unwrap_or_else(|| nada(b.get(i))).cmp(&b.get(i).cloned().unwrap_or_else(|| nada(a.get(i))));
        if o.is_ne() {
            return o;
        }
    }
    Ordering::Equal
}

fn partir(v: &str) -> (Vec<u64>, &str) {
    let v = v.trim().trim_start_matches('v');
    let v = v.split('+').next().unwrap_or(v);
    let (n, p) = v.split_once('-').unwrap_or((v, ""));
    (n.split('.').map(|x| x.chars().take_while(char::is_ascii_digit).collect::<String>().parse().unwrap_or(0)).collect(), p)
}

/// `None` si el requisito no dice nada o no se entiende: no se inventa una respuesta.
pub fn cumple(rango: &str, version: &str) -> Option<bool> {
    let r = rango.trim();
    if r.is_empty() || r.contains("${") {
        return None;
    }
    if r == "*" {
        return Some(true);
    }
    if r.starts_with(['[', '(']) {
        return maven(r, version);
    }
    let mut alguno = Some(false);
    for parte in r.split("||") {
        match todas(parte, version) {
            Some(true) => return Some(true),
            None => alguno = None,
            Some(false) => {}
        }
    }
    alguno
}

fn maven(r: &str, v: &str) -> Option<bool> {
    let mut resto = r;
    while let Some(i) = resto.find(['[', '(']) {
        let f = i + resto[i..].find([']', ')'])?;
        let (abre, cierra) = (resto[i..].starts_with('['), resto[f..].starts_with(']'));
        let dentro = &resto[i + 1..f];
        let ok = match dentro.split_once(',') {
            None => comparar_maven(v, dentro).is_eq(),
            Some((min, max)) => {
                let (min, max) = (min.trim(), max.trim());
                let desde = min.is_empty() || comparar_maven(v, min).is_gt() || (abre && comparar_maven(v, min).is_eq());
                let hasta = max.is_empty() || comparar_maven(v, max).is_lt() || (cierra && comparar_maven(v, max).is_eq());
                desde && hasta
            }
        };
        if ok {
            return Some(true);
        }
        resto = &resto[f + 1..];
    }
    Some(false)
}

fn todas(parte: &str, v: &str) -> Option<bool> {
    let mut hubo = false;
    for p in parte.split_whitespace() {
        hubo = true;
        let i = p.find(|c: char| c.is_ascii_digit() || c == '*').unwrap_or(p.len());
        let (op, num) = p.split_at(i);
        let base = num.trim_end_matches(".x").trim_end_matches(".*").trim_end_matches('-');
        let o = comparar(v, base);
        let ok = match op {
            _ if num == "*" => true,
            ">=" => o.is_ge(),
            ">" => o.is_gt(),
            "<=" => o.is_le(),
            "<" => o.is_lt(),
            "~" | "^" => o.is_ge() && comparar(v, &siguiente(base, if op == "~" { 1 } else { 0 })).is_lt(),
            "" | "=" if num != base => o.is_ge() && v.starts_with(base) && !v[base.len()..].starts_with(|c: char| c.is_ascii_digit()),
            "" | "=" => o.is_eq(),
            _ => return None,
        };
        if !ok {
            return Some(false);
        }
    }
    hubo.then_some(true)
}

fn siguiente(v: &str, pos: usize) -> String {
    let (mut n, _) = partir(v);
    n.resize(n.len().max(pos + 1), 0);
    n.truncate(pos + 1);
    n[pos] += 1;
    n.iter().map(u64::to_string).collect::<Vec<_>>().join(".")
}

#[cfg(test)]
mod pruebas {
    use super::*;

    #[test]
    fn entiende_los_dos_formatos() {
        for (r, v, e) in [
            ("[1.21.1,1.22)", "1.21.1", Some(true)),
            ("[1.21.1,1.22)", "1.22", Some(false)),
            ("[1.20,1.20.1],[1.21,)", "1.21.4", Some(true)),
            ("[1.21.1]", "1.21", Some(false)),
            (">=1.21 <1.21.2", "1.21.1", Some(true)),
            ("~1.21.1", "1.21.9", Some(true)),
            ("~1.21.1", "1.22", Some(false)),
            ("1.21.x", "1.21.5", Some(true)),
            ("1.2.x", "1.21", Some(false)),
            (">=26.2-", "26.2", Some(true)),
            ("1.20.1 || 1.21.1", "1.21.1", Some(true)),
            ("", "1.21", None),
        ] {
            assert_eq!(cumple(r, v), e, "{r} con {v}");
        }
        assert_eq!(cumple("[1.21.1,)", "1.21.1-21.0.68"), Some(true));
        assert_eq!(cumple("[21.1.10,)", "21.1.9"), Some(false));
        assert_eq!(cumple("[2.0,)", "2.0-beta"), Some(false));
        assert_eq!(cumple("[1.0,2.0)", "1.0.0"), Some(true));
        assert!(comparar("1.0-beta.10", "1.0-beta.9").is_gt());
        assert!(comparar("0.8.12-alpha.2+mc1.21.1", "0.8.12").is_lt());
    }
}
