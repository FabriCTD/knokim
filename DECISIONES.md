# Decisiones

| Fecha | Qué | Por qué |
|---|---|---|
| 31/12/2026 | Núcleo en Rust separado de la ventana (`nucleo/`), con su propia consola | Se prueba sin abrir la interfaz |
| 31/12/2026 | Interfaz en TypeScript sin framework | La portada aprobada ya estaba hecha así: arranca antes y pesa 30 KB |
| 31/12/2026 | Los errores del núcleo llevan un código; el texto está en `interfaz/textos/` | Español e inglés sin frases sueltas en el código. Si falta una traducción, no compila |
| 31/12/2026 | Al dormir se destruye la ventana entera | Baja de unos 390 MB a 26 MB mientras se juega |
| 31/12/2026 | Un perfil sin fotos muestra un paisaje de bloques dibujado por código | No hay imágenes prestadas de Mojang ni generadas con IA |
| 31/12/2026 | La interfaz solo puede leer del disco íconos, capturas, fondos y skins | Una falla en la interfaz no da acceso al resto de la compu |
| 31/12/2026 | Borrar un perfil o un mod lo manda a la papelera | Adentro hay mundos |
| 31/12/2026 | Sin una cuenta con Minecraft comprado no se entra ni se juega (decisión de Fabri; reemplaza al modo demo) | Knokim no es un launcher trucho, y Mojang exige verificar la compra antes de dejar jugar |
| 31/12/2026 | La demo oficial queda solo en compilaciones de desarrollo (`--features demo`) | Hasta que Mojang apruebe la app no hay otra forma de probar que el juego abre |
| 31/12/2026 | Memoria automática según mods, sin pasar la mitad de la PC | De más, Java da tirones |
