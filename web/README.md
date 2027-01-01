# Web de Knokim

Página estática en español e inglés, para GitHub Pages: `https://fabrictd.github.io/knokim/`.

| Comando | Qué hace |
|---|---|
| `npm run demo` | Compila la interfaz del launcher con datos inventados en `public/demo/` |
| `npm run capturas` | Vuelve a sacar las capturas de la página desde esa prueba |
| `npm run dev` | Abre la web mientras se edita |
| `npm run build` | Revisa tipos y arma `dist/` |
| `npm run mirar` | Con `npm run preview` abierto, la prueba y saca capturas en varios tamaños |

**La descarga:** la página le pregunta a GitHub por el último lanzamiento y apunta el botón al `.exe`. El archivo se tiene que llamar `Knokim-instalador.exe`. Después del primer lanzamiento, poner `PUBLICADO = true` en `src/sitio.ts`.

**Dominio propio:** cambiar `site` y `base` en `astro.config.ts`.
