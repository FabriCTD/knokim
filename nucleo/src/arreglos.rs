use crate::{
    Res,
    descargas::{Avance, Descargador},
    diagnostico::Arreglo,
    mods, modrinth, perfiles, puntos, rendimiento,
    rutas::Rutas,
};

/// Aplica un arreglo. Antes deja un punto para volver atrás.
pub async fn aplicar(d: &Descargador, r: &Rutas, perfil: &str, a: &Arreglo, avance: &Avance) -> Res<()> {
    puntos::crear(r, perfil, "arreglo")?;
    let carpeta = perfiles::carpeta(r, perfil)?;
    match a {
        Arreglo::Instalar { id, rango } => {
            modrinth::instalar_por_id(d, r, perfil, id, rango, avance).await?;
        }
        Arreglo::Actualizar { archivo, .. } => {
            modrinth::reconocer(d, r, perfil).await?;
            let i = mods::leer_indice(&carpeta);
            let o = i.get(mods::limpio(archivo)).ok_or_else(|| crate::Falla::nueva("no_esta_en_modrinth").con("mod", archivo))?;
            let nueva = modrinth::novedades(d, r, perfil).await?.into_iter().find(|n| n.proyecto == o.proyecto);
            let nueva = nueva.ok_or_else(|| crate::Falla::nueva("ya_es_la_ultima").con("mod", archivo))?;
            modrinth::instalar(d, r, perfil, &nueva.proyecto, Some(&nueva.version), avance).await?;
        }
        Arreglo::Apagar { archivo, .. } => {
            mods::alternar(&carpeta, archivo, false)?;
        }
        Arreglo::Memoria { mas } => {
            let mut p = perfiles::leer(r, perfil)?;
            let total = rendimiento::memoria_total_mb();
            let sugerida = rendimiento::memoria_sugerida(total, mods::leer_indice(&carpeta).len());
            let hoy = p.memoria_mb.unwrap_or(sugerida);
            p.memoria_mb = Some(if *mas { (hoy + 2048).min(total * 3 / 4) } else { (hoy / 2).min(sugerida).max(1024) });
            perfiles::guardar(r, &p)?;
        }
    }
    Ok(())
}
