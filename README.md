# Knokim

Launcher de Minecraft Java para Windows, gratis y de código abierto. En desarrollo.

*Free, open-source Minecraft Java launcher for Windows. Work in progress.*

## Compilar

Hace falta Rust, Node 24 y las herramientas de C++ de Visual Studio.

```powershell
npm install
npx tauri build
```

`nucleo/` hace el trabajo (descargas, versiones, mods), `app/` es la ventana y `interfaz/` lo que se ve. Con `KNOKIM_DATOS` se elige otra carpeta de datos para probar.

Para jugar hace falta una cuenta de Microsoft con Minecraft Java comprado. El número de la app registrada en Microsoft va en la variable `KNOKIM_MICROSOFT` al compilar: cada proyecto usa el suyo. Para desarrollar sin cuenta, `--features demo` abre la demo oficial; las versiones publicadas van sin eso.

## Licencia

GPL-3.0. Knokim no es un producto oficial de Minecraft ni está aprobado por Mojang o Microsoft.
