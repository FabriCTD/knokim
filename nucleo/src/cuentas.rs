//! Cuentas de Microsoft. La contraseña se escribe en el navegador: acá solo llegan los permisos, y se guardan cifrados con Windows.
use crate::{Falla, Res, juego::Sesion, perfiles::ahora, rutas::{Rutas, escribir}};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{path::PathBuf, time::Duration};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::TcpListener, sync::Mutex};
use windows_sys::Win32::{
    Foundation::LocalFree,
    Security::Cryptography::{CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData},
};

#[derive(Clone, Default, Serialize, Deserialize)]
pub struct Cuenta {
    pub uuid: String,
    pub nombre: String,
    renovar: String,
    token: String,
    vence: u64,
    xuid: String,
    pub skins: Vec<Value>,
    pub capas: Vec<Value>,
}

#[derive(Default, Serialize, Deserialize)]
struct Guardadas {
    activa: String,
    lista: Vec<Cuenta>,
}

/// Lo que puede ver la interfaz: sin permisos adentro.
#[derive(Debug, Serialize)]
pub struct Vista {
    pub uuid: String,
    pub nombre: String,
    pub activa: bool,
    pub skins: Vec<Value>,
    pub capas: Vec<Value>,
}

pub struct Servicios {
    pub cliente_id: String,
    pub entrar: String,
    pub permiso: String,
    pub xbox: String,
    pub xsts: String,
    pub minecraft: String,
}

impl Servicios {
    /// El número de la app se pone al compilar. No es secreto, pero cada proyecto tiene que usar el suyo.
    pub fn reales() -> Self {
        let ms = "https://login.microsoftonline.com/consumers/oauth2/v2.0";
        Self {
            cliente_id: option_env!("KNOKIM_MICROSOFT").unwrap_or_default().into(),
            entrar: format!("{ms}/authorize"),
            permiso: format!("{ms}/token"),
            xbox: "https://user.auth.xboxlive.com/user/authenticate".into(),
            xsts: "https://xsts.auth.xboxlive.com/xsts/authorize".into(),
            minecraft: "https://api.minecraftservices.com".into(),
        }
    }
}

pub struct Cuentas {
    archivo: PathBuf,
    cliente: reqwest::Client,
    s: Servicios,
    /// Dos renovaciones a la vez invalidarían el permiso guardado.
    turno: Mutex<()>,
}

const ALCANCE: &str = "XboxLive.signin offline_access";

#[derive(Deserialize)]
struct Permiso {
    access_token: String,
    refresh_token: String,
}

impl Cuentas {
    pub fn nuevas(r: &Rutas, cliente: reqwest::Client, s: Servicios) -> Self {
        Self { archivo: r.base.join("cuentas.bin"), cliente, s, turno: Mutex::new(()) }
    }

    pub fn se_puede(&self) -> bool {
        !self.s.cliente_id.is_empty()
    }

    fn leer(&self) -> Res<Guardadas> {
        let b = match std::fs::read(&self.archivo) {
            Ok(b) => b,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Guardadas::default()),
            Err(e) => return Err(e.into()),
        };
        // Otro usuario de Windows u otra PC: no se puede descifrar y hay que volver a entrar.
        Ok(cifrar(&b, false).and_then(|b| Ok(serde_json::from_slice(&b)?)).unwrap_or_default())
    }

    fn guardar(&self, g: &Guardadas) -> Res<()> {
        escribir(&self.archivo, &cifrar(&serde_json::to_vec(g)?, true)?)
    }

    pub fn ver(&self) -> Res<Vec<Vista>> {
        let g = self.leer()?;
        Ok(g.lista.into_iter().map(|c| Vista { activa: c.uuid == g.activa, uuid: c.uuid, nombre: c.nombre, skins: c.skins, capas: c.capas }).collect())
    }

    pub fn elegir(&self, uuid: &str) -> Res<()> {
        let mut g = self.leer()?;
        if g.lista.iter().any(|c| c.uuid == uuid) {
            g.activa = uuid.into();
        }
        self.guardar(&g)
    }

    pub fn quitar(&self, uuid: &str) -> Res<()> {
        let mut g = self.leer()?;
        g.lista.retain(|c| c.uuid != uuid);
        if g.activa == uuid {
            g.activa = g.lista.first().map(|c| c.uuid.clone()).unwrap_or_default();
        }
        self.guardar(&g)
    }

    /// `abrir` recibe la dirección para el navegador; `listo` es lo que se lee ahí al terminar.
    pub async fn entrar(&self, abrir: impl FnOnce(&str) -> Res<()>, listo: &str) -> Res<()> {
        if !self.se_puede() {
            return Err(Falla::nueva("falta_registro"));
        }
        let puerta = TcpListener::bind("127.0.0.1:0").await?;
        let vuelta = format!("http://localhost:{}", puerta.local_addr()?.port());
        let (prueba, estado) = (al_azar()?, al_azar()?);
        let reto = URL_SAFE_NO_PAD.encode(Sha256::digest(prueba.as_bytes()));
        let u = url::Url::parse_with_params(
            &self.s.entrar,
            [("client_id", self.s.cliente_id.as_str()), ("response_type", "code"), ("redirect_uri", &vuelta), ("scope", ALCANCE), ("state", &estado), ("code_challenge", &reto), ("code_challenge_method", "S256"), ("prompt", "select_account")],
        )
        .map_err(|e| Falla::nueva("interno").por(e))?;
        abrir(u.as_str())?;
        let codigo = tokio::time::timeout(Duration::from_secs(300), esperar(puerta, &estado, listo)).await.map_err(|_| Falla::nueva("cancelado"))??;
        let p = self.pedir_permiso(&[("grant_type", "authorization_code"), ("code", &codigo), ("redirect_uri", &vuelta), ("code_verifier", &prueba)]).await?;
        let c = self.completar(p).await?;
        let _turno = self.turno.lock().await;
        let mut g = self.leer()?;
        g.activa = c.uuid.clone();
        g.lista.retain(|x| x.uuid != c.uuid);
        g.lista.push(c);
        self.guardar(&g)
    }

    async fn pedir_permiso(&self, campos: &[(&str, &str)]) -> Res<Permiso> {
        let mut f = vec![("client_id", self.s.cliente_id.as_str()), ("scope", ALCANCE)];
        f.extend(campos);
        let r = self.cliente.post(&self.s.permiso).form(&f).send().await?;
        if r.status().is_client_error() {
            return Err(Falla::nueva("volver_a_entrar"));
        }
        Ok(r.error_for_status()?.json().await?)
    }

    async fn completar(&self, p: Permiso) -> Res<Cuenta> {
        let xbl: Value = self
            .cliente
            .post(&self.s.xbox)
            .json(&json!({ "Properties": { "AuthMethod": "RPS", "SiteName": "user.auth.xboxlive.com", "RpsTicket": format!("d={}", p.access_token) }, "RelyingParty": "http://auth.xboxlive.com", "TokenType": "JWT" }))
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;
        let r = self
            .cliente
            .post(&self.s.xsts)
            .json(&json!({ "Properties": { "SandboxId": "RETAIL", "UserTokens": [xbl["Token"]] }, "RelyingParty": "rp://api.minecraftservices.com/", "TokenType": "JWT" }))
            .send()
            .await?;
        if r.status() == 401 {
            let e: Value = r.json().await.unwrap_or_default();
            return Err(Falla::nueva(match e["XErr"].as_u64() {
                Some(2148916233) => "sin_xbox",
                Some(2148916235) => "xbox_pais",
                Some(2148916236..=2148916238) => "cuenta_de_menor",
                _ => "xbox_no",
            }));
        }
        let xsts: Value = r.error_for_status()?.json().await?;
        let quien = xsts["DisplayClaims"]["xui"][0]["uhs"].as_str().unwrap_or_default();
        let r = self
            .cliente
            .post(format!("{}/authentication/login_with_xbox", self.s.minecraft))
            .json(&json!({ "identityToken": format!("XBL3.0 x={quien};{}", xsts["Token"].as_str().unwrap_or_default()) }))
            .send()
            .await?;
        if r.status() == 403 {
            return Err(Falla::nueva("falta_aprobacion"));
        }
        let m: Value = r.error_for_status()?.json().await?;
        let mut c = Cuenta {
            token: m["access_token"].as_str().ok_or_else(|| Falla::nueva("datos_rotos"))?.into(),
            vence: ahora() + m["expires_in"].as_u64().unwrap_or(86_400),
            renovar: p.refresh_token,
            xuid: xsts["DisplayClaims"]["xui"][0]["xid"].as_str().unwrap_or("0").into(),
            ..Default::default()
        };
        self.leer_perfil(&mut c).await?;
        Ok(c)
    }

    async fn leer_perfil(&self, c: &mut Cuenta) -> Res<()> {
        let r = self.cliente.get(format!("{}/minecraft/profile", self.s.minecraft)).bearer_auth(&c.token).send().await?;
        if r.status() == 404 {
            return Err(Falla::nueva("sin_el_juego"));
        }
        poner_perfil(c, &r.error_for_status()?.json().await?)
    }

    /// La sesión para abrir el juego. Sin una cuenta que lo tenga comprado, no se juega.
    pub async fn sesion(&self) -> Res<Sesion> {
        let _turno = self.turno.lock().await;
        let mut g = self.leer()?;
        let activa = g.activa.clone();
        let Some(c) = g.lista.iter_mut().find(|c| c.uuid == activa) else { return sin_cuenta() };
        if c.vence < ahora() + 3600 {
            match self.renovar(c).await {
                Ok(()) => {}
                // Ya demostró tener el juego: sin internet puede jugar solo.
                Err(e) if e.codigo == "sin_internet" => {}
                Err(e) => return Err(e),
            }
        }
        let s = Sesion { nombre: c.nombre.clone(), uuid: c.uuid.clone(), token: c.token.clone(), xuid: c.xuid.clone(), demo: false };
        self.guardar(&g)?;
        Ok(s)
    }

    async fn renovar(&self, c: &mut Cuenta) -> Res<()> {
        let p = self.pedir_permiso(&[("grant_type", "refresh_token"), ("refresh_token", &c.renovar)]).await?;
        *c = self.completar(p).await?;
        Ok(())
    }

    pub async fn poner_skin(&self, png: Vec<u8>, fina: bool) -> Res<()> {
        let s = self.sesion().await?;
        if s.demo {
            return Err(Falla::nueva("hace_falta_cuenta_skin"));
        }
        let parte = reqwest::multipart::Part::bytes(png).file_name("skin.png").mime_str("image/png")?;
        let f = reqwest::multipart::Form::new().text("variant", if fina { "slim" } else { "classic" }).part("file", parte);
        let r = self.cliente.post(format!("{}/minecraft/profile/skins", self.s.minecraft)).bearer_auth(&s.token).multipart(f).send().await?;
        self.refrescar(&s.uuid, &r.error_for_status()?.json().await?)
    }

    /// La skin se pudo cambiar en minecraft.net o desde otro launcher.
    pub async fn actualizar(&self) -> Res<()> {
        let s = self.sesion().await?;
        if s.demo {
            return Ok(());
        }
        let r = self.cliente.get(format!("{}/minecraft/profile", self.s.minecraft)).bearer_auth(&s.token).send().await?;
        self.refrescar(&s.uuid, &r.error_for_status()?.json().await?)
    }

    pub async fn poner_capa(&self, id: Option<&str>) -> Res<()> {
        let s = self.sesion().await?;
        if s.demo {
            return Err(Falla::nueva("hace_falta_cuenta_skin"));
        }
        let u = format!("{}/minecraft/profile/capes/active", self.s.minecraft);
        let q = match id {
            Some(id) => self.cliente.put(u).json(&json!({ "capeId": id })),
            None => self.cliente.delete(u),
        };
        self.refrescar(&s.uuid, &q.bearer_auth(&s.token).send().await?.error_for_status()?.json().await?)
    }

    fn refrescar(&self, uuid: &str, v: &Value) -> Res<()> {
        let mut g = self.leer()?;
        if let Some(c) = g.lista.iter_mut().find(|c| c.uuid == uuid) {
            poner_perfil(c, v)?;
        }
        self.guardar(&g)
    }
}

#[cfg(not(feature = "demo"))]
fn sin_cuenta() -> Res<Sesion> {
    Err(Falla::nueva("hace_falta_cuenta"))
}

#[cfg(feature = "demo")]
fn sin_cuenta() -> Res<Sesion> {
    Ok(Sesion::demo())
}

fn poner_perfil(c: &mut Cuenta, v: &Value) -> Res<()> {
    let t = |k: &str| v[k].as_str().map(String::from).ok_or_else(|| Falla::nueva("datos_rotos"));
    (c.uuid, c.nombre) = (t("id")?, t("name")?);
    c.skins = v["skins"].as_array().cloned().unwrap_or_default();
    c.capas = v["capes"].as_array().cloned().unwrap_or_default();
    Ok(())
}

async fn esperar(puerta: TcpListener, estado: &str, listo: &str) -> Res<String> {
    loop {
        let (mut s, _) = puerta.accept().await?;
        let mut b = vec![0; 8192];
        let n = tokio::time::timeout(Duration::from_secs(5), s.read(&mut b)).await.ok().and_then(Result::ok).unwrap_or(0);
        let texto = String::from_utf8_lossy(&b[..n]);
        let ruta = texto.split(' ').nth(1).unwrap_or("/");
        let Ok(u) = url::Url::parse(&format!("http://localhost{ruta}")) else { continue };
        let campo = |k: &str| u.query_pairs().find(|(n, _)| n == k).map(|(_, v)| v.into_owned());
        // El navegador también pide el ícono, y otra página podría tocar la puerta: solo vale con el estado correcto.
        if campo("state").as_deref() != Some(estado) {
            let _ = s.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
            continue;
        }
        let limpio: String = listo.chars().filter(|c| !matches!(c, '<' | '>' | '&')).collect();
        let h = format!("<!doctype html><meta charset=utf-8><title>Knokim</title><style>body{{background:#141414;color:#f2f2f0;font:700 32px Bahnschrift,sans-serif;display:grid;place-items:center;height:90vh}}</style><p>{limpio}");
        let _ = s.write_all(format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{h}", h.len()).as_bytes()).await;
        return campo("code").ok_or_else(|| Falla::nueva("cancelado"));
    }
}

fn al_azar() -> Res<String> {
    let mut b = [0; 32];
    getrandom::fill(&mut b).map_err(|e| Falla::nueva("interno").por(e))?;
    Ok(URL_SAFE_NO_PAD.encode(b))
}

fn cifrar(datos: &[u8], ida: bool) -> Res<Vec<u8>> {
    let entra = CRYPT_INTEGER_BLOB { cbData: datos.len() as u32, pbData: datos.as_ptr().cast_mut() };
    let mut sale = CRYPT_INTEGER_BLOB::default();
    let nada = std::ptr::null();
    // SAFETY: `entra` apunta a datos vivos; Windows reserva `sale` y se libera después de copiarla.
    unsafe {
        let ok = if ida {
            CryptProtectData(&entra, nada, nada.cast(), nada.cast(), nada.cast(), CRYPTPROTECT_UI_FORBIDDEN, &mut sale)
        } else {
            CryptUnprotectData(&entra, std::ptr::null_mut(), nada.cast(), nada.cast(), nada.cast(), CRYPTPROTECT_UI_FORBIDDEN, &mut sale)
        };
        if ok == 0 {
            return Err(Falla::nueva("no_descifra"));
        }
        let v = std::slice::from_raw_parts(sale.pbData, sale.cbData as usize).to_vec();
        LocalFree(sale.pbData.cast());
        Ok(v)
    }
}

#[cfg(test)]
mod pruebas {
    use super::*;
    use std::sync::{Arc, Mutex as M};

    /// Un Microsoft de mentira que contesta en orden y anota lo que recibió.
    async fn falso(respuestas: Vec<(u16, String)>) -> (String, Arc<M<Vec<String>>>) {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let u = format!("http://{}", l.local_addr().unwrap());
        let visto = Arc::new(M::new(vec![]));
        let v = visto.clone();
        tokio::spawn(async move {
            for (codigo, cuerpo) in respuestas {
                let (mut s, _) = l.accept().await.unwrap();
                let mut b = vec![0; 16384];
                let mut t = String::new();
                loop {
                    let n = s.read(&mut b).await.unwrap();
                    t.push_str(&String::from_utf8_lossy(&b[..n]));
                    let Some((c, r)) = t.split_once("\r\n\r\n") else { continue };
                    let largo = c.lines().find_map(|l| l.to_lowercase().strip_prefix("content-length: ").and_then(|x| x.parse().ok())).unwrap_or(0);
                    if n == 0 || r.len() >= largo {
                        break;
                    }
                }
                v.lock().unwrap().push(t);
                s.write_all(format!("HTTP/1.1 {codigo} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{cuerpo}", cuerpo.len()).as_bytes()).await.unwrap();
            }
        });
        (u, visto)
    }

    fn cuentas(t: &std::path::Path, u: &str) -> Cuentas {
        let s = Servicios { cliente_id: "prueba".into(), entrar: format!("{u}/entrar"), permiso: format!("{u}/token"), xbox: format!("{u}/xbox"), xsts: format!("{u}/xsts"), minecraft: u.into() };
        Cuentas::nuevas(&Rutas::nuevas(t), reqwest::Client::new(), s)
    }

    /// Hace de navegador: vuelve con el código, después de un intento con el estado equivocado.
    fn navegador(u: &str) -> Res<()> {
        let u = url::Url::parse(u).unwrap();
        let q = |k: &str| u.query_pairs().find(|(n, _)| n == k).unwrap().1.into_owned();
        let (vuelta, estado) = (q("redirect_uri").replace("localhost", "127.0.0.1"), q("state"));
        tokio::spawn(async move {
            reqwest::get(format!("{vuelta}/?code=malo&state=otro")).await.unwrap();
            reqwest::get(format!("{vuelta}/?code=bueno&state={estado}")).await.unwrap();
        });
        Ok(())
    }

    /// En la compilación de desarrollo se abre la demo; en la publicada, nada.
    async fn sin_jugar(c: &Cuentas) -> bool {
        match c.sesion().await {
            Ok(s) => cfg!(feature = "demo") && s.demo,
            Err(e) => !cfg!(feature = "demo") && e.codigo == "hace_falta_cuenta",
        }
    }

    #[tokio::test]
    async fn entra_guarda_cifrado_y_se_va() {
        let t = tempfile::tempdir().unwrap();
        let (u, visto) = falso(vec![
            (200, r#"{"access_token":"MS","refresh_token":"SECRETO"}"#.into()),
            (200, r#"{"Token":"XBL"}"#.into()),
            (200, r#"{"Token":"XSTS","DisplayClaims":{"xui":[{"uhs":"abc"}]}}"#.into()),
            (200, r#"{"access_token":"MC","expires_in":86400}"#.into()),
            (200, r#"{"id":"u1","name":"Fulano","skins":[],"capes":[]}"#.into()),
        ])
        .await;
        let c = cuentas(t.path(), &u);
        assert!(sin_jugar(&c).await);
        c.entrar(navegador, "listo").await.unwrap();
        let v = visto.lock().unwrap().clone();
        assert!(v[0].contains("code=bueno") && v[0].contains("code_verifier=") && v[1].contains("d=MS") && v[3].contains("XBL3.0 x=abc;XSTS"));
        let s = c.sesion().await.unwrap();
        assert_eq!((s.nombre.as_str(), s.token.as_str(), s.demo), ("Fulano", "MC", false));
        let crudo = std::fs::read(t.path().join("cuentas.bin")).unwrap();
        assert!(!String::from_utf8_lossy(&crudo).contains("SECRETO"));
        assert!(!serde_json::to_string(&c.ver().unwrap()).unwrap().contains("SECRETO"));
        c.quitar("u1").unwrap();
        assert!(sin_jugar(&c).await);
    }

    #[tokio::test]
    async fn cambia_la_skin_y_la_capa() {
        let t = tempfile::tempdir().unwrap();
        let perfil = |skin: &str, capa: &str| (200, format!(r#"{{"id":"u1","name":"Fulano","skins":[{{"url":"{skin}","state":"ACTIVE","variant":"SLIM"}}],"capes":[{{"id":"c1","state":"{capa}"}}]}}"#));
        let (u, visto) = falso(vec![perfil("vieja", "INACTIVE"), perfil("nueva", "INACTIVE"), perfil("nueva", "ACTIVE"), perfil("nueva", "INACTIVE")]).await;
        let c = cuentas(t.path(), &u);
        c.guardar(&Guardadas { activa: "u1".into(), lista: vec![Cuenta { uuid: "u1".into(), token: "MC".into(), vence: ahora() + 90_000, ..Default::default() }] }).unwrap();
        c.actualizar().await.unwrap();
        assert_eq!(c.ver().unwrap()[0].skins[0]["url"], "vieja");
        c.poner_skin(b"imagen".to_vec(), true).await.unwrap();
        assert_eq!(c.ver().unwrap()[0].skins[0]["url"], "nueva");
        c.poner_capa(Some("c1")).await.unwrap();
        assert_eq!(c.ver().unwrap()[0].capas[0]["state"], "ACTIVE");
        c.poner_capa(None).await.unwrap();
        let v = visto.lock().unwrap().clone();
        assert!(v.iter().all(|p| p.contains("Bearer MC")));
        assert!(v[1].starts_with("POST /minecraft/profile/skins ") && v[1].contains("slim") && v[1].contains("imagen"));
        assert!(v[2].starts_with("PUT /minecraft/profile/capes/active ") && v[2].contains(r#""capeId":"c1""#));
        assert!(v[3].starts_with("DELETE /minecraft/profile/capes/active "));
    }

    #[tokio::test]
    async fn explica_por_que_no_entra() {
        let t = tempfile::tempdir().unwrap();
        let ms = || (200, r#"{"access_token":"MS","refresh_token":"R"}"#.to_owned());
        let x = || (200, r#"{"Token":"T","DisplayClaims":{"xui":[{"uhs":"a"}]}}"#.to_owned());
        for (r, codigo) in [
            (vec![ms(), x(), (401, r#"{"XErr":2148916233}"#.into())], "sin_xbox"),
            (vec![ms(), x(), x(), (403, "{}".into())], "falta_aprobacion"),
            (vec![ms(), x(), x(), (200, r#"{"access_token":"M"}"#.into()), (404, "{}".into())], "sin_el_juego"),
        ] {
            let (u, _) = falso(r).await;
            assert_eq!(cuentas(t.path(), &u).entrar(navegador, "x").await.unwrap_err().codigo, codigo);
        }
    }
}
