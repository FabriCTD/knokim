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
| 31/12/2026 | La web va en `web/`, dentro de este repositorio, y se publica con GitHub Pages | La dirección gratis queda `/knokim` y la prueba en vivo usa siempre la interfaz de verdad |
| 31/12/2026 | La web baja el `.exe` de los lanzamientos de GitHub | Costo cero y la versión se actualiza sola |
| 31/12/2026 | La tabla comparativa muestra que Prism gasta menos memoria | Lo medido se publica aunque no convenga |
| 31/12/2026 | Avisos de diseño descartados en la web: sello de Hallmark en el CSS, tecla de 62 px, preguntas con más de 80 palabras, portada que sigue bajo el pliegue | El sello es ruido en el código; la tecla es de la marca; las preguntas son para leer; el launcher tiene que verse grande |
| 31/12/2026 | El launcher lee `/v.json` de la web y, si no contesta, el del último lanzamiento en GitHub | Dos direcciones gratis; ninguna depende de knok.im |
| 31/12/2026 | Solo se instala una versión firmada con la clave de Knokim, y la firma tiene que nombrar esa versión | Si alguien cambia la web o el archivo, no puede meter otro programa ni una versión vieja |
| 31/12/2026 | Antes de actualizar se copian la configuración, las cuentas y las fichas de perfiles (quedan las últimas 3) | Los mundos y mods no se copian: la actualización no los toca |
| 31/12/2026 | No se actualiza con una partida abierta ni copiando mundos | Habría que cerrar Knokim en el medio |
| 31/12/2026 | Publicar va en dos pasos, con un borrador en el medio | Da tiempo a subir el instalador a VirusTotal antes de que la web lo enlace |
| 31/12/2026 | Antes de instalar un mod se bajan los archivos y se lee qué versión exacta pide cada uno | Modrinth dice qué hace falta, pero no qué versión: sin esto el juego falla al abrir |
| 31/12/2026 | Se pregunta solo si hace falta otro mod, cambia uno que ya estaba o hay un choque | Instalar algo simple no tiene que molestar |
| 31/12/2026 | Un mod en "No actualizar" no lo cambia nadie, ni el plan de otro | Lo pidió la persona |
| 31/12/2026 | Apagar o quitar un mod avisa si otros lo necesitan | Es la causa más común de que el juego no abra |
| 31/12/2026 | En la descripción de un mod solo se ven imágenes de Modrinth, y los enlaces se abren en el navegador | El texto lo escribe cualquiera; una imagen de otro sitio le avisa a ese sitio quién la mira |
| 31/12/2026 | Lo que da Modrinth se instala entero desde el launcher: mods, modpacks, texturas, shaders, datapacks y servidores. Los plugins quedan afuera | Lo pidió Fabri. Los plugins son para quien arma un servidor: el juego no los usa |
| 31/12/2026 | Un servidor o un modpack arma su propio perfil | No se mezcla con los mods que ya tenías |
| 31/12/2026 | Los datapacks se ponen en un mundo elegido, no en el perfil | Así funciona Minecraft: van adentro de cada mundo |
| 31/12/2026 | Texturas y shaders se anotan en los archivos del propio juego | Dentro de Minecraft se ve la misma elección, y cambiarla ahí también vale |
| 31/12/2026 | Qué texturas son de otra versión se calcula al abrir el juego | Si una compatible figura como incompatible, Minecraft no la carga esa vez |
| 31/12/2026 | En Quilt, la compatibilidad se mira contra la versión de Fabric que Quilt dice ser | Los mods piden Fabric. Con la versión de Quilt, el juego cerraba con un error |
| 31/12/2026 | La ventana de Minecraft termina en " - Knokim" y se repone cada segundo | Lo pidió Fabri. El juego reescribe el título al entrar a un mundo |
| 31/12/2026 | CurseForge queda para cuando haya clave de la API; mientras, sus modpacks se abren desde el `.zip` con la lista de lo que falta bajar | La clave la tiene que sacar Fabri con su cuenta. Nunca va en el código |
| 01/01/2027 | Si el juego falla, Knokim dice qué pasó, qué mod fue y ofrece el arreglo en un botón. Lo que no es seguro se muestra como probable | Lo pidió Fabri. Acusar a un mod sin estar seguro hace borrar el que no es |
| 01/01/2027 | Cuando Fabric, Quilt o NeoForge quedan trabados en su cartel de error, Knokim cierra ese juego y muestra su explicación | El cartel está en inglés y no arregla nada |
| 01/01/2027 | Si el error no nombra a nadie, se busca por mitades con partidas que abren en el menú | Entrar a un mundo con mods de menos le borra los bloques |
| 01/01/2027 | Una búsqueda a medias se termina sola antes de una partida normal | Por lo mismo |
| 01/01/2027 | Los textos del launcher y de la web no llevan dos puntos | Lo pidió Fabri, quedan a texto de IA. Solo se usan en horas y direcciones |
| 01/01/2027 | La memoria automática mira los mods activos, cuánto pesan, las texturas puestas, la distancia y la memoria libre. Si una partida quedó justa, la próxima suma 1 GB | Lo pidió Fabri. Los pesos de cada cosa son una estimación, comprobada contra sus tres perfiles reales. Reemplaza a la que solo contaba mods |
| 01/01/2027 | Cada persona elige el diseño y el color del ícono. El de la tecla con la K queda por defecto | Lo pidió Fabri, como en Discord |
| 01/01/2027 | El ícono también se cambia en los accesos directos, pero solo en los que abren este mismo programa | Si no, el Escritorio seguiría con el viejo |
| 01/01/2027 | Se saca el diseño de ícono "De cerca". Quedan siete | A Fabri no le gustó |
| 01/01/2027 | En la web solo se puede tocar la portada del launcher. Las demás secciones avisan que están en el programa | Lo pidió Fabri |
| 01/01/2027 | La figura 3D de las skins es propia, en WebGL 2 y sin librerías | three.js pesa más que toda la interfaz junta |
| 01/01/2027 | Steve, Alex y los demás se leen del Minecraft que ya bajó cada persona | Son de Mojang y Knokim no los puede repartir |
| 01/01/2027 | Las skins borradas van a la papelera de Windows | Puede ser la única copia |
| 01/01/2027 | Diez escenas en 3D como fondos de fábrica. Los mundos se arman y se dibujan por código en `escenas/`, siguiendo la luz, y se guardan como fotos | Lo pidió Fabri. Dibujarlas en vivo gastaría placa de video en la portada, que tiene que abrir en menos de un segundo. No usan texturas de Mojang ni IA |
| 01/01/2027 | Un perfil sin capturas muestra una de esas escenas, siempre la misma para cada perfil. Reemplaza al paisaje plano | La foto de un mundo mide 64 px y agrandada quedaba en bloques |
| 01/01/2027 | El número de la app de Microsoft se pasa al compilar y no está en el código | No es secreto, pero cada proyecto tiene que registrar el suyo |
| 01/01/2027 | La web pasa a knok.im. La dirección de GitHub redirige sola | Lo pidió Fabri, para ponerla en el formulario de Mojang. Si el dominio vence, se vuelve con dos líneas de `web/astro.config.ts` y sacando el dominio de GitHub Pages |
| 01/01/2027 | El contacto de la web es contacto@lu1hpf.com, con un formulario que arma el mail en el programa de la persona | Lo pidió Fabri. La página no recibe ni guarda nada. Los correos de knok.im se sacaron porque no se usan |
| 01/01/2027 | Los mods salen solo de Modrinth. De CurseForge se abre el `.zip` de un modpack y nada más | Lo decidió Fabri. La clave de CurseForge es personal, no se puede repartir con el programa, y el tope de uso no está publicado |
