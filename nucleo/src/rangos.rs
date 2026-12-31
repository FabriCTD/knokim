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
        _ => pa.cmp(pb),
    }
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
            None => comparar(v, dentro).is_eq(),
            Some((min, max)) => {
                let (min, max) = (min.trim(), max.trim());
                let desde = min.is_empty() || comparar(v, min).is_gt() || (abre && comparar(v, min).is_eq());
                let hasta = max.is_empty() || comparar(v, max).is_lt() || (cierra && comparar(v, max).is_eq());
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
        assert!(comparar("0.8.12-alpha.2+mc1.21.1", "0.8.12").is_lt());
    }
}
