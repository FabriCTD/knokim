# Knokim

Launcher de Minecraft Java para Windows, gratis y de código abierto. En desarrollo.

*Free, open-source Minecraft Java launcher for Windows. Work in progress.*

## Qué hace

- Crea perfiles con Fabric, Forge, NeoForge o Quilt, cada uno con sus mods, mundos y servidores.
- Instala mods, modpacks, texturas, shaders y datapacks de Modrinth.
- Trae mundos y mods de otros launchers. Copia y no toca los originales.
- Explica por qué se cerró el juego y arregla los casos más comunes.

La demo y las guías están en [knok.im](https://knok.im). Todavía no hay una versión para bajar. Falta que Mojang apruebe el inicio de sesión.

## Cómo inicia sesión

1. Knokim abre la página de Microsoft en tu navegador. La contraseña se escribe ahí y nunca pasa por Knokim.
2. Microsoft devuelve un permiso de la app propia de Knokim, pedido con OAuth 2.0 y PKCE. Solo se piden `XboxLive.signin` y `offline_access`.
3. Con ese permiso se entra a Xbox Live y a los servicios de Minecraft, y se comprueba que la cuenta tenga Minecraft Java comprado. Sin el juego, no se juega.
4. El permiso queda en tu PC, cifrado con Windows. Se borra al quitar la cuenta.

El código está en [`nucleo/src/cuentas.rs`](nucleo/src/cuentas.rs). Más detalle en [Privacidad](https://knok.im/privacidad/).

*Knokim opens Microsoft's sign-in page in your browser, so it never sees your password. It uses its own app ID with OAuth 2.0 and PKCE, asks only for `XboxLive.signin` and `offline_access`, checks that the account owns Minecraft Java, and keeps the token on your PC encrypted with Windows. Accounts without the game can't play.*

## Quién lo mantiene

[Fabri](https://github.com/FabriCTD), por su cuenta. Para escribirle, contacto@lu1hpf.com. Para avisar de una falla de seguridad, [esta página](https://knok.im/seguridad/).

## Compilar

Hace falta Rust, Node 24 y las herramientas de C++ de Visual Studio.

```powershell
npm install
npx tauri build
```

`nucleo/` hace el trabajo (descargas, versiones, mods), `app/` es la ventana y `interfaz/` lo que se ve. Los fondos salen de `escenas/` con `node escenas/hacer.ts` (usa Edge y la placa de video). Con `KNOKIM_DATOS` se elige otra carpeta de datos para probar.

Para jugar hace falta una cuenta de Microsoft con Minecraft Java comprado. El número de la app registrada en Microsoft va en la variable `KNOKIM_MICROSOFT` al compilar, y cada proyecto usa el suyo. Para desarrollar sin cuenta, `--features demo` abre la demo oficial; las versiones publicadas van sin eso.

## Licencia

GPL-3.0. Knokim no es un producto oficial de Minecraft ni está aprobado por Mojang o Microsoft.

## Publicar una versión

Hace falta `KNOKIM_MICROSOFT`, `TAURI_SIGNING_PRIVATE_KEY` y, si tiene, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Ninguna va en el repositorio. La clave pública va en `app/tauri.conf.json`.

1. Subí el número en `package.json` y escribí `novedades.md`.
2. `npm run publicar` arma, firma y deja un borrador.
3. Subí `entregas/vX.Y.Z/Knokim-instalador.exe` a VirusTotal.
4. `npm run publicar -- --salir` lo hace público. La web y los launchers instalados se enteran solos.

`node pruebas/actualizar.mjs` prueba una actualización real con dos instaladores de prueba en `datos/prueba-v/`.
