# Web de Knokim

Página estática en español e inglés, para GitHub Pages: `https://fabrictd.github.io/knokim/`.

| Comando | Qué hace |
|---|---|
| `npm run demo` | Compila la interfaz del launcher con datos inventados en `public/demo/` |
| `npm run capturas` | Vuelve a sacar las capturas de la página desde esa prueba |
| `npm run dev` | Abre la web mientras se edita |
| `npm run build` | Revisa tipos y arma `dist/` |
| `npm run mirar` | Con `npm run preview` abierto, la prueba y saca capturas en varios tamaños |

**La descarga:** al armarse, la web le pregunta a GitHub cuál es el último lanzamiento. Con eso arma el botón, el aviso de Windows, el enlace a VirusTotal y `/v.json`, que es lo que lee el launcher. Cada lanzamiento la vuelve a armar sola. Para verla como si ya hubiera uno: `KNOKIM_LANZAMIENTO=archivo.json`.

**Dominio propio:** cambiar `site` y `base` en `astro.config.ts`.
