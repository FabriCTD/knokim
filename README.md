# Knokim

Launcher de Minecraft Java para Windows, gratis y de código abierto. En desarrollo.

*Free, open-source Minecraft Java launcher for Windows. Work in progress.*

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
