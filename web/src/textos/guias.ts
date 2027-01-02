import { AYUDAS, ayudas, type Ayuda } from './ayuda.ts';
import type { Idioma } from './index.ts';
import type { Bloque as Simple } from './legales.ts';

export type Guia = 'comparar' | 'mundos' | 'crasheos' | 'loaders' | 'ram' | 'java' | 'shaders';
export type Nota = Guia | Ayuda;
export type Bloque = Simple | { pasos: readonly string[] } | { cabeza: readonly string[]; filas: readonly (readonly string[])[] };
export interface Texto {
  ruta: string;
  nombre: string;
  titulo: string;
  descripcion: string;
  /** Lo que contesta la pregunta sin leer el resto. */
  corta: string;
  partes: readonly (readonly [titulo: string, bloques: readonly Bloque[]])[];
}

/** La fecha de PAGINAS sale de acá. Cambiarla al cambiar lo que dicen. */
export const FECHA_GUIAS = '2027-01-01';
export const GUIAS: readonly Guia[] = ['comparar', 'mundos', 'crasheos', 'loaders', 'ram', 'java', 'shaders'];

const PRISM = '[Prism Launcher](https://prismlauncher.org/)';
const MODRINTH = '[Modrinth App](https://modrinth.com/app)';

// Los datos de Knokim, Prism, Modrinth App y el oficial salen de comparacion/INFORME.md y de la página de cada uno. Las carpetas, de nucleo/src/importar.rs.
export const guias: Record<Idioma, Record<Guia, Texto>> = {
  es: {
    comparar: {
      ruta: '/comparar-launchers/',
      nombre: 'Comparar launchers',
      titulo: 'Qué launcher de Minecraft Java elegir',
      descripcion: 'Knokim, Prism, Modrinth App y el launcher oficial comparados en la misma PC. Cuánto tardan en abrir, cuánta memoria usan y de dónde sacan los mods.',
      corta: 'Si jugás sin mods, alcanza con el oficial. Si querés mods de CurseForge o usás Mac, Prism. Si buscás algo cómodo para modpacks de Modrinth, Modrinth App. Knokim es para Windows y Linux, trae lo que ya tenés en los otros y explica los crasheos, pero todavía no se puede bajar.',
      partes: [
        ['Los cuatro, lado a lado', [
          {
            cabeza: ['', 'Knokim', 'Prism', 'Modrinth App', 'Oficial'],
            filas: [
              ['Abre su ventana en', '0,05 s', '0,24 s', '0,67 s', '4,80 s'],
              ['Memoria al abrir', '154 MB', '24 MB', '427 MB', '377 MB'],
              ['Mods desde adentro', 'Modrinth', 'Modrinth y CurseForge', 'Modrinth', 'No'],
              ['Sistemas', 'Windows y Linux', 'Windows, Mac y Linux', 'Windows, Mac y Linux', 'Windows, Mac y Linux'],
              ['Código abierto', 'Sí, GPL-3.0', 'Sí, GPL-3.0', 'Sí, GPL-3.0', 'No'],
              ['Se puede bajar', 'Todavía no', 'Sí', 'Sí', 'Sí'],
            ],
          },
          'Los tiempos y la memoria son la mediana de 10 arranques en una misma PC con Windows 11, Ryzen 7 5700G y 16 GB, el 31 de diciembre de 2026. Se probaron Prism 12.0.0, Modrinth App 0.25.1 y el oficial 3.47.2. En otra PC van a dar distinto.',
          'La prueba la hizo quien hace Knokim. CurseForge, ATLauncher y GDLauncher no se midieron.',
        ]],
        ['Cuándo conviene cada uno', [[
          ['El oficial', 'Para jugar la última versión sin mods. Viene de Mojang y no hay que configurar nada.'],
          ['Prism', `${PRISM} es el que menos memoria usa de los cuatro. Instala mods de Modrinth y de CurseForge, y maneja muchas instancias separadas. Se parece más a una herramienta que a un juego.`],
          ['Modrinth App', `${MODRINTH} tiene la búsqueda de mods y modpacks más cómoda, porque es la de la propia Modrinth.`],
          ['Knokim', 'Para juntar lo que tenés repartido en otros launchers y que te expliquen por qué se cerró el juego. Mientras jugás baja a 26 MB.'],
        ]]],
        ['En qué pierde Knokim', ['Gasta más memoria que Prism con la ventana abierta, porque se dibuja con un motor web. No baja mods de CurseForge, no tiene versión para Mac y es nuevo, así que lo probó mucha menos gente.']],
        ['Todos piden tener Minecraft', ['Los cuatro usan tu cuenta de Microsoft y hace falta haber comprado Minecraft Java. Desconfiá de un launcher que promete jugar sin comprarlo.']],
      ],
    },
    mundos: {
      ruta: '/pasar-mundos/',
      nombre: 'Pasar mundos',
      titulo: 'Cómo pasar un mundo de Minecraft a otro launcher',
      descripcion: 'En qué carpeta guarda los mundos cada launcher de Minecraft Java en Windows y cómo copiarlos a otro sin perder nada.',
      corta: 'Cada mundo es una carpeta adentro de saves. Cerrá el juego, copiá esa carpeta entera y pegala en la carpeta saves del otro launcher. Usá la misma versión de Minecraft y los mismos mods.',
      partes: [
        ['Dónde están los mundos', [
          'Apretá Windows y R, pegá la dirección y dale Enter. Cambiá NOMBRE por el de tu perfil.',
          [
            ['Launcher oficial', '%APPDATA%\\.minecraft\\saves'],
            ['Prism', '%APPDATA%\\PrismLauncher\\instances\\NOMBRE\\minecraft\\saves. En instancias viejas la carpeta se llama .minecraft'],
            ['Modrinth App', '%APPDATA%\\ModrinthApp\\profiles\\NOMBRE\\saves'],
            ['CurseForge', '%USERPROFILE%\\curseforge\\minecraft\\Instances\\NOMBRE\\saves'],
            ['ATLauncher', '%APPDATA%\\ATLauncher\\instances\\NOMBRE\\saves'],
            ['GDLauncher', '%APPDATA%\\gdlauncher_carbon\\data\\instances\\NOMBRE\\instance\\saves'],
          ],
          'Son las carpetas de fábrica. Si cambiaste la ubicación, mirala en los ajustes de ese launcher.',
        ]],
        ['Cómo copiarlo a mano', [{ pasos: [
          'Cerrá Minecraft. Copiar un mundo abierto lo puede dejar a medias.',
          'Abrí la carpeta saves del launcher donde está el mundo.',
          'Copiá la carpeta entera del mundo, con el archivo level.dat adentro.',
          'Pegala en la carpeta saves del otro launcher.',
          'Abrí el juego con la misma versión y los mismos mods.',
        ] }, 'Copiá, no muevas. Si algo sale mal, el original sigue donde estaba.']],
        ['Qué cuidar', [[
          ['La versión', 'Si abrís un mundo en una versión más nueva, Minecraft lo convierte. Después no vuelve a andar bien en la anterior.'],
          ['Los mods', 'Si falta un mod que agregaba bloques u objetos, esos bloques se pierden al entrar.'],
          ['Los servidores', 'La lista de servidores está en servers.dat, al lado de la carpeta saves. Copiá ese archivo para llevarla.'],
        ]]],
        ['Con Knokim', ['Encuentra solo los perfiles de esos launchers y te deja elegir mundo por mundo. Copia y nunca toca el original. Todavía no se puede bajar, pero podés [probarlo en la página](/).']],
      ],
    },
    crasheos: {
      ruta: '/por-que-se-cierra-minecraft/',
      nombre: 'Por qué se cierra',
      titulo: 'Por qué se cierra Minecraft Java y cómo saberlo',
      descripcion: 'Dónde está el registro del crasheo, qué quieren decir los códigos de salida y cómo encontrar el mod que hace que Minecraft Java se cierre.',
      corta: 'Con mods, lo más común es que falte un mod que otro necesita o que uno sea para otra versión. El motivo suele estar en logs\\latest.log o en la carpeta crash-reports. Si no aparece ningún nombre, apagá la mitad de los mods y probá, hasta que quede uno.',
      partes: [
        ['Dónde mirar', [[
          ['crash-reports', 'Un archivo por cada cierre, con fecha y hora. Empezá por el último.'],
          ['logs\\latest.log', 'Todo lo que escribió el juego la última vez. Sirve cuando no llegó a dejar un informe.'],
          ['hs_err_pid', 'Aparece cuando falló Java o el controlador de la placa de video, no el juego.'],
        ], 'Están en la carpeta del juego. En el launcher oficial es %APPDATA%\\.minecraft. En los otros, la del perfil.']],
        ['Las causas más comunes', [[
          ['Falta un mod', 'El registro dice «requires» o «depends», y después «not installed» o «missing». Instalá el que nombra.'],
          ['Un mod es para otra versión', 'Tiene que coincidir la versión de Minecraft y también el loader. Un mod de Fabric no anda en Forge.'],
          ['Dos mods no se llevan', 'El registro dice «incompatible». Sacá uno o actualizá los dos.'],
          ['Se quedó sin memoria', 'El registro dice «OutOfMemoryError». Dale más al perfil, pero dejale bastante libre a Windows.'],
          ['Otra versión de Java', 'El registro dice «UnsupportedClassVersionError». Suele pasar con un mod hecho para otra versión de Minecraft.'],
          ['La placa de video', 'Si el juego ni llega a mostrar la ventana, actualizá el controlador desde la página de NVIDIA, AMD o Intel.'],
        ]]],
        ['Qué quieren decir los códigos de salida', [[
          ['Código 1', 'Java terminó con un error. No dice cuál, así que hay que mirar el registro.'],
          ['-1073741819', 'Es el 0xC0000005 de Windows. Algo leyó memoria que no debía, muchas veces un controlador o un programa que se mete en el juego.'],
          ['-805306369', 'El juego dejó de responder y Windows lo cerró.'],
        ]]],
        ['Cómo encontrar el mod culpable', [{ pasos: [
          'Creá un mundo nuevo para probar. Si entrás al tuyo con mods de menos, pierde bloques.',
          'Apagá la mitad de los mods y abrí el juego.',
          'Si anda, el culpable está entre los apagados. Si se cierra, está entre los prendidos.',
          'Repetí con la mitad que quedó. Dejá prendidos los mods que otros necesitan.',
        ] }, 'Con 32 mods son 5 pruebas. Con 100, unas 7.']],
        ['Con Knokim', ['Lee el registro por vos, lo explica en una frase y arregla con un botón los casos más comunes. Si el registro no nombra a nadie, hace solo la prueba de las mitades. Todavía no se puede bajar, pero podés [ver cómo es](/#crasheos).']],
      ],
    },
    loaders: {
      ruta: '/fabric-forge-neoforge-quilt/',
      nombre: 'Fabric, Forge o NeoForge',
      titulo: 'Fabric, Forge, NeoForge o Quilt, cuál elegir',
      descripcion: 'Qué es un loader de mods de Minecraft Java, en qué se diferencian Fabric, Forge, NeoForge y Quilt y cuántos mods tiene cada uno según la versión.',
      corta: 'Elegí el loader que pide el mod que más te importa, porque los mods de uno no andan en otro. Si todavía no tenés uno en mente, Fabric para las versiones nuevas y para mejorar los FPS, NeoForge para modpacks grandes desde la 1.21.1 y Forge para la 1.20.1 y anteriores.',
      partes: [
        ['Cuántos mods tiene cada uno', [
          {
            cabeza: ['Minecraft', 'Fabric', 'Forge', 'NeoForge', 'Quilt'],
            filas: [
              ['26.4.1', '6.208', '1.952', '3.787', '1.955'],
              ['1.21.1', '21.675', '6.120', '24.273', '5.230'],
              ['1.20.1', '18.932', '26.778', '5.538', '5.259'],
              ['1.18.2', '5.782', '6.409', '905', '2.262'],
              ['1.16.5', '3.339', '4.566', '588', '975'],
              ['1.12.2', '170', '2.890', '89', '67'],
            ],
          },
          'Son los mods publicados en [Modrinth](https://modrinth.com/mods) para cada versión y loader, contados el 1 de enero de 2027. Un mod que sirve para dos loaders se cuenta en los dos. CurseForge tiene otros que acá no están.',
        ]],
        ['Qué es cada uno', [[
          ['Fabric', 'Liviano y rápido en sacar versiones nuevas. Ahí están Sodium y Lithium, los mods más usados para ganar FPS. Casi todos sus mods piden Fabric API.'],
          ['Forge', 'El más viejo. Tiene la mayor parte de los mods clásicos de contenido, sobre todo en la 1.12.2, la 1.16.5 y la 1.20.1.'],
          ['NeoForge', 'Nació de Forge en 2023, hecho por gran parte de su equipo. Desde la 1.21.1 tiene muchos más mods que Forge.'],
          ['Quilt', 'Nació de Fabric y abre la mayoría de sus mods. Tiene pocos propios, así que conviene solo si algo te lo pide.'],
        ]]],
        ['Cómo elegir', [{ pasos: [
          'Anotá los mods que sí o sí querés tener.',
          'Mirá en la página de cada uno qué versiones de Minecraft y qué loaders acepta.',
          'Quedate con la versión y el loader que se repiten en todos.',
          'Creá un perfil aparte para esa combinación. Así no se mezcla con lo que ya tenés.',
        ] }]],
        ['Se pueden mezclar', ['No. Un perfil usa un solo loader. Existen mods que intentan abrir los de Fabric adentro de Forge o NeoForge, pero no andan con todos y complican encontrar fallas.']],
        ['Con Knokim', ['Elegís el loader al crear el perfil y se instala solo. Al buscar mods aparecen únicamente los que sirven para ese perfil. Está explicado en [instalar mods](/ayuda/mods/).']],
      ],
    },
    ram: {
      ruta: '/cuanta-ram-minecraft/',
      nombre: 'Cuánta RAM darle',
      titulo: 'Cuánta RAM darle a Minecraft Java',
      descripcion: 'Cuánta memoria asignarle a Minecraft Java sin mods, con mods y con modpacks grandes, por qué darle de más trae tirones y cómo cambiarla.',
      corta: 'Sin mods alcanzan 2 a 4 GB. Con 50 a 100 mods, entre 4 y 6 GB. Con un modpack de 200 o más, de 6 a 8 GB. No le des más de la mitad de la memoria de tu PC, porque Windows y la placa de video también la necesitan.',
      partes: [
        ['Una guía por cantidad de mods', [
          {
            cabeza: ['', 'Lo que le da Knokim', 'PC mínima'],
            filas: [
              ['Sin mods', '2 GB', '8 GB'],
              ['50 mods de 100 MB en total', '3,25 GB', '8 GB'],
              ['100 mods de 250 MB en total', '4,75 GB', '16 GB'],
              ['200 mods de 500 MB en total', '7,25 GB', '16 GB'],
            ],
          },
          'Son los números que calcula Knokim con distancia de dibujado 12 y sin texturas pesadas. Es una estimación propia, no un dato de Mojang. Si el modpack dice cuánta memoria quiere, hacele caso a eso.',
        ]],
        ['Cuánto le da el launcher oficial', ['En la 26.4.1, los archivos de Mojang piden un cuarto de la memoria de la PC con un tope de 4 GB. Con 16 GB son 4 GB, y con 8 GB son 2 GB. Alcanza para jugar sin mods.']],
        ['Por qué no conviene darle de más', [
          'Java guarda lo que ya no usa hasta que le falta lugar y ahí limpia. Con demasiada memoria puede juntar mucho y hacer limpiezas más largas, que se sienten como tirones.',
          'Además, lo que le das a Minecraft no lo puede usar el resto. Si Windows se queda corto empieza a usar el disco y anda todo más lento.',
        ]],
        ['Cómo saber si le falta', [[
          ['Se cierra con OutOfMemoryError', 'Le falta memoria. Subí de a 1 GB.'],
          ['Tirones cada pocos segundos', 'Apretá F3 y mirá el porcentaje de memoria. Si sube a más de 90 y baja de golpe todo el tiempo, está justo.'],
          ['Pocos FPS pero parejos', 'No es la memoria. Suele ser la placa de video, la distancia de dibujado o un shader.'],
        ]]],
        ['Cómo cambiarla', [[
          ['Launcher oficial', 'Instalaciones, los tres puntos, Editar, Más opciones. En los argumentos de JVM, -Xmx4G son 4 GB.'],
          ['Prism', 'En la configuración de la instancia o en la general, adentro de Java.'],
          ['Knokim', 'La calcula sola para cada perfil. También [se puede fijar a mano](/ayuda/memoria/).'],
        ]]],
      ],
    },
    java: {
      ruta: '/que-java-necesita-minecraft/',
      nombre: 'Qué Java necesita',
      titulo: 'Qué versión de Java necesita cada Minecraft',
      descripcion: 'Tabla con la versión de Java que pide cada versión de Minecraft, desde la 1.7.2 hasta la 26.4.1, y qué hacer con el error UnsupportedClassVersionError.',
      corta: 'Desde la 26.1, Java 25. De la 1.20.5 a la 1.21.11, Java 21. De la 1.18 a la 1.20.4, Java 17. La 1.17, Java 16. Hasta la 1.16.5, Java 8. Para jugar no hace falta instalarlo, porque los launchers lo bajan solos.',
      partes: [
        ['La tabla completa', [
          {
            cabeza: ['Minecraft', 'Java', 'Desde'],
            filas: [
              ['26.1 en adelante', '25', 'Marzo de 2026'],
              ['1.20.5 a 1.21.11', '21', 'Abril de 2024'],
              ['1.18 a 1.20.4', '17', 'Noviembre de 2021'],
              ['1.17 y 1.17.1', '16', 'Junio de 2021'],
              ['1.16.5 y anteriores', '8', ''],
            ],
          },
          'Sale de los archivos que publica Mojang para cada versión, leídos el 1 de enero de 2027. La última en ese momento era la 26.4.1.',
        ]],
        ['Cuándo hay que instalarlo', [[
          ['Para jugar', 'No. El launcher oficial, Modrinth App y Knokim bajan el que corresponde y lo guardan aparte.'],
          ['Para abrir un servidor propio', 'Sí. El archivo del servidor usa el Java de tu PC. Lo podés bajar gratis de [Adoptium](https://adoptium.net/).'],
          ['Para los instaladores de Forge o NeoForge', 'Sí, si los abrís a mano.'],
        ]]],
        ['El error UnsupportedClassVersionError', [
          'Quiere decir que algo está hecho para un Java más nuevo que el que se usó. El mensaje nombra un número, y cada número es una versión.',
          { cabeza: ['Dice', 'Necesita'], filas: [['class file version 52', 'Java 8'], ['class file version 60', 'Java 16'], ['class file version 61', 'Java 17'], ['class file version 65', 'Java 21'], ['class file version 69', 'Java 25']] },
          'Si aparece al jugar con mods, casi siempre es un mod de otra versión de Minecraft. Cambiá el mod, no el Java.',
        ]],
        ['Conviene usar uno más nuevo', ['No para versiones viejas. Muchos mods de la 1.16.5 para atrás dejan de andar con algo más nuevo que Java 8. Usá el de la tabla.']],
      ],
    },
    shaders: {
      ruta: '/instalar-shaders/',
      nombre: 'Instalar shaders',
      titulo: 'Cómo instalar shaders en Minecraft Java',
      descripcion: 'Cómo poner shaders en Minecraft Java con Iris y Sodium en Fabric, NeoForge o Quilt, o con Oculus en Forge, y qué hacer si van lentos.',
      corta: 'Instalá Iris y Sodium en un perfil con Fabric, NeoForge o Quilt. Abrí el juego, entrá a Opciones, Gráficos, Packs de shaders, y arrastrá ahí el .zip del shader sin descomprimirlo. En Forge se usa Oculus.',
      partes: [
        ['Qué mod usar', [
          {
            cabeza: ['Loader', 'Mod', 'Versiones en Modrinth'],
            filas: [
              ['Fabric', 'Iris, junto con Sodium', '1.16.5 a 26.4.1'],
              ['NeoForge', 'Iris, junto con Sodium', '1.21 a 26.4.1'],
              ['Quilt', 'Iris, junto con Sodium', '1.16.5 a 1.21.11'],
              ['Forge', 'Oculus, junto con Embeddium o Rubidium', '1.16.5 a 1.20.1'],
            ],
          },
          'Son la primera y la última versión de cada uno al 1 de enero de 2027. En el medio puede faltar alguna, así que fijate en la página de [Iris](https://modrinth.com/mod/iris) o de [Oculus](https://modrinth.com/mod/oculus).',
        ]],
        ['Paso a paso', [{ pasos: [
          'Creá un perfil con Fabric en la versión que juegues.',
          'Poné Iris y Sodium en la carpeta mods. Los dos tienen que ser para esa versión.',
          'Bajá un shader. Viene en un .zip y no hay que descomprimirlo.',
          'Ponelo en la carpeta shaderpacks del perfil, al lado de mods.',
          'Abrí el juego y elegilo en la pantalla de shaders de Opciones.',
        ] }]],
        ['Si anda lento', [[
          ['Bajá la calidad', 'La mayoría de los shaders trae perfiles como Low o Medium en sus ajustes. Es lo que más cambia.'],
          ['Bajá la distancia de dibujado', 'De 16 a 10 se nota mucho, porque también se calculan las sombras de lo que está lejos.'],
          ['Probá otro', 'Hay shaders hechos para PC modestas. En la página suelen decirlo.'],
        ]]],
        ['Si no aparece o se ve mal', [[
          ['No está en la lista', 'El .zip tiene que tener adentro una carpeta shaders. Si al abrirlo hay otra carpeta antes, sacala.'],
          ['Pantalla negra o colores raros', 'Actualizá el controlador de la placa de video y el shader.'],
          ['El juego se cierra al abrir', 'Iris y Sodium tienen que ser versiones que vayan juntas. Está explicado en [por qué se cierra Minecraft](/por-que-se-cierra-minecraft/).'],
        ]]],
        ['Con Knokim', ['Buscás el shader, tocás Instalar y queda puesto. Si falta Iris u Oculus, te ofrece instalarlo, y la calidad se elige desde la lista.']],
      ],
    },
  },
  en: {
    comparar: {
      ruta: '/en/compare-launchers/',
      nombre: 'Compare launchers',
      titulo: 'Which Minecraft Java launcher to choose',
      descripcion: 'Knokim, Prism, Modrinth App and the official launcher compared on the same PC. How fast they open, how much memory they use and where their mods come from.',
      corta: 'If you play without mods, the official launcher is enough. If you want CurseForge mods or use a Mac, pick Prism. For an easy way into Modrinth modpacks, pick Modrinth App. Knokim is for Windows and Linux, brings over what you have in the others and explains crashes, but you can’t download it yet.',
      partes: [
        ['The four, side by side', [
          {
            cabeza: ['', 'Knokim', 'Prism', 'Modrinth App', 'Official'],
            filas: [
              ['Opens its window in', '0.05 s', '0.24 s', '0.67 s', '4.80 s'],
              ['Memory once open', '154 MB', '24 MB', '427 MB', '377 MB'],
              ['Mods from inside', 'Modrinth', 'Modrinth and CurseForge', 'Modrinth', 'No'],
              ['Systems', 'Windows and Linux', 'Windows, Mac and Linux', 'Windows, Mac and Linux', 'Windows, Mac and Linux'],
              ['Open source', 'Yes, GPL-3.0', 'Yes, GPL-3.0', 'Yes, GPL-3.0', 'No'],
              ['Available now', 'Not yet', 'Yes', 'Yes', 'Yes'],
            ],
          },
          'Times and memory are the median of 10 launches on one PC with Windows 11, a Ryzen 7 5700G and 16 GB, on December 31, 2026. The versions were Prism 12.0.0, Modrinth App 0.25.1 and official launcher 3.47.2. Your PC will give different numbers.',
          'The test was run by the person who makes Knokim. CurseForge, ATLauncher and GDLauncher were not measured.',
        ]],
        ['When each one makes sense', [[
          ['The official one', 'To play the latest version without mods. It comes from Mojang and there’s nothing to set up.'],
          ['Prism', `${PRISM} uses the least memory of the four. It installs mods from Modrinth and CurseForge and handles many separate instances. It feels more like a tool than a game.`],
          ['Modrinth App', `${MODRINTH} has the easiest mod and modpack search, because it’s Modrinth’s own.`],
          ['Knokim', 'To gather what you have spread across other launchers and be told why the game closed. While you play it drops to 26 MB.'],
        ]]],
        ['Where Knokim loses', ['It uses more memory than Prism with its window open, because it draws itself with a web engine. It doesn’t download CurseForge mods, has no Mac version and is new, so far fewer people have tried it.']],
        ['They all need Minecraft', ['All four use your Microsoft account and you need to have bought Minecraft Java. Be wary of any launcher that promises to let you play without buying it.']],
      ],
    },
    mundos: {
      ruta: '/en/move-worlds/',
      nombre: 'Move worlds',
      titulo: 'How to move a Minecraft world to another launcher',
      descripcion: 'Which folder each Minecraft Java launcher keeps its worlds in on Windows, and how to copy them to another one without losing anything.',
      corta: 'Each world is a folder inside saves. Close the game, copy that whole folder and paste it into the saves folder of the other launcher. Use the same Minecraft version and the same mods.',
      partes: [
        ['Where the worlds are', [
          'Press Windows and R, paste the address and hit Enter. Replace NAME with your profile’s.',
          [
            ['Official launcher', '%APPDATA%\\.minecraft\\saves'],
            ['Prism', '%APPDATA%\\PrismLauncher\\instances\\NAME\\minecraft\\saves. In older instances the folder is called .minecraft'],
            ['Modrinth App', '%APPDATA%\\ModrinthApp\\profiles\\NAME\\saves'],
            ['CurseForge', '%USERPROFILE%\\curseforge\\minecraft\\Instances\\NAME\\saves'],
            ['ATLauncher', '%APPDATA%\\ATLauncher\\instances\\NAME\\saves'],
            ['GDLauncher', '%APPDATA%\\gdlauncher_carbon\\data\\instances\\NAME\\instance\\saves'],
          ],
          'These are the default folders. If you changed the location, check that launcher’s settings.',
        ]],
        ['How to copy it by hand', [{ pasos: [
          'Close Minecraft. Copying an open world can leave it half done.',
          'Open the saves folder of the launcher that has the world.',
          'Copy the world’s whole folder, with the level.dat file inside.',
          'Paste it into the saves folder of the other launcher.',
          'Open the game with the same version and the same mods.',
        ] }, 'Copy, don’t move. If something goes wrong, the original is still where it was.']],
        ['What to watch for', [[
          ['The version', 'If you open a world in a newer version, Minecraft converts it. After that it won’t work properly in the older one.'],
          ['The mods', 'If a mod that added blocks or items is missing, those blocks are lost when you join.'],
          ['The servers', 'The server list is in servers.dat, next to the saves folder. Copy that file to bring it along.'],
        ]]],
        ['With Knokim', ['It finds the profiles from those launchers by itself and lets you pick world by world. It copies and never touches the original. You can’t download it yet, but you can [try it on this site](/en/).']],
      ],
    },
    crasheos: {
      ruta: '/en/why-minecraft-crashes/',
      nombre: 'Why it crashes',
      titulo: 'Why Minecraft Java crashes and how to find out',
      descripcion: 'Where the crash log is, what the exit codes mean and how to find the mod that makes Minecraft Java close.',
      corta: 'With mods, the usual cause is a missing mod that another one needs, or one made for a different version. The reason is usually in logs\\latest.log or in the crash-reports folder. If no mod is named, turn off half of them and try again until one is left.',
      partes: [
        ['Where to look', [[
          ['crash-reports', 'One file per crash, with date and time. Start with the latest.'],
          ['logs\\latest.log', 'Everything the game wrote last time. Useful when it closed before leaving a report.'],
          ['hs_err_pid', 'Shows up when Java or the graphics driver failed, not the game.'],
        ], 'They’re in the game folder. For the official launcher that’s %APPDATA%\\.minecraft. For the others, the profile’s folder.']],
        ['The most common causes', [[
          ['A mod is missing', 'The log says “requires” or “depends”, then “not installed” or “missing”. Install the one it names.'],
          ['A mod is for another version', 'Both the Minecraft version and the loader have to match. A Fabric mod won’t run on Forge.'],
          ['Two mods don’t get along', 'The log says “incompatible”. Remove one or update both.'],
          ['It ran out of memory', 'The log says “OutOfMemoryError”. Give the profile more, but leave plenty free for Windows.'],
          ['A different Java version', 'The log says “UnsupportedClassVersionError”. It often happens with a mod made for another Minecraft version.'],
          ['The graphics card', 'If the game never shows its window, update the driver from the NVIDIA, AMD or Intel site.'],
        ]]],
        ['What the exit codes mean', [[
          ['Exit code 1', 'Java ended with an error. It doesn’t say which, so you have to check the log.'],
          ['-1073741819', 'This is 0xC0000005 on Windows. Something read memory it shouldn’t, often a driver or a program that hooks into the game.'],
          ['-805306369', 'The game stopped responding and Windows closed it.'],
        ]]],
        ['How to find the mod to blame', [{ pasos: [
          'Create a new world to test in. If you join yours with mods missing, it loses blocks.',
          'Turn off half of the mods and open the game.',
          'If it works, the culprit is among the ones that are off. If it closes, it’s among the ones that are on.',
          'Repeat with the half that’s left. Keep on the mods that others need.',
        ] }, 'With 32 mods that takes 5 tries. With 100, about 7.']],
        ['With Knokim', ['It reads the log for you, explains it in one sentence and fixes the most common cases with a button. If the log names no one, it runs the half by half test on its own. You can’t download it yet, but you can [see how it works](/en/#crasheos).']],
      ],
    },
    loaders: {
      ruta: '/en/fabric-forge-neoforge-quilt/',
      nombre: 'Fabric, Forge or NeoForge',
      titulo: 'Fabric, Forge, NeoForge or Quilt, which to choose',
      descripcion: 'What a Minecraft Java mod loader is, how Fabric, Forge, NeoForge and Quilt differ and how many mods each one has for every version.',
      corta: 'Choose the loader that the mod you care about most needs, because mods for one don’t run on another. If you have none in mind, pick Fabric for new versions and better FPS, NeoForge for big modpacks from 1.21.1 on, and Forge for 1.20.1 and older.',
      partes: [
        ['How many mods each one has', [
          {
            cabeza: ['Minecraft', 'Fabric', 'Forge', 'NeoForge', 'Quilt'],
            filas: [
              ['26.4.1', '6,208', '1,952', '3,787', '1,955'],
              ['1.21.1', '21,675', '6,120', '24,273', '5,230'],
              ['1.20.1', '18,932', '26,778', '5,538', '5,259'],
              ['1.18.2', '5,782', '6,409', '905', '2,262'],
              ['1.16.5', '3,339', '4,566', '588', '975'],
              ['1.12.2', '170', '2,890', '89', '67'],
            ],
          },
          'These are the mods published on [Modrinth](https://modrinth.com/mods) for each version and loader, counted on January 1, 2027. A mod that supports two loaders counts in both. CurseForge has others that aren’t included.',
        ]],
        ['What each one is', [[
          ['Fabric', 'Light and quick to support new versions. It’s home to Sodium and Lithium, the most used mods for more FPS. Almost all of its mods need Fabric API.'],
          ['Forge', 'The oldest. It has most of the classic content mods, above all on 1.12.2, 1.16.5 and 1.20.1.'],
          ['NeoForge', 'Split from Forge in 2023, made by much of its team. From 1.21.1 on it has far more mods than Forge.'],
          ['Quilt', 'Split from Fabric and runs most of its mods. It has few of its own, so use it only if something asks for it.'],
        ]]],
        ['How to choose', [{ pasos: [
          'Write down the mods you can’t do without.',
          'On each one’s page, check which Minecraft versions and loaders it supports.',
          'Keep the version and loader they all share.',
          'Create a separate profile for that combination, so it doesn’t mix with what you have.',
        ] }]],
        ['Can you mix them', ['No. A profile uses a single loader. Some mods try to run Fabric mods inside Forge or NeoForge, but they don’t work with everything and make problems harder to track down.']],
        ['With Knokim', ['You pick the loader when you create the profile and it installs on its own. Mod search only shows what fits that profile. See [installing mods](/en/help/mods/).']],
      ],
    },
    ram: {
      ruta: '/en/how-much-ram-minecraft/',
      nombre: 'How much RAM',
      titulo: 'How much RAM to give Minecraft Java',
      descripcion: 'How much memory to allocate to Minecraft Java without mods, with mods and with large modpacks, why too much causes stutter and how to change it.',
      corta: 'Without mods, 2 to 4 GB is enough. With 50 to 100 mods, 4 to 6 GB. With a modpack of 200 or more, 6 to 8 GB. Don’t give it more than half of your PC’s memory, because Windows and the graphics card need it too.',
      partes: [
        ['A guide by number of mods', [
          {
            cabeza: ['', 'What Knokim gives', 'Minimum PC'],
            filas: [
              ['No mods', '2 GB', '8 GB'],
              ['50 mods, 100 MB in total', '3.25 GB', '8 GB'],
              ['100 mods, 250 MB in total', '4.75 GB', '16 GB'],
              ['200 mods, 500 MB in total', '7.25 GB', '16 GB'],
            ],
          },
          'These are the numbers Knokim works out with render distance 12 and no heavy resource packs. It’s our own estimate, not a figure from Mojang. If the modpack says how much memory it wants, follow that.',
        ]],
        ['What the official launcher gives', ['On 26.4.1, Mojang’s files ask for a quarter of the PC’s memory, up to 4 GB. With 16 GB that’s 4 GB, and with 8 GB it’s 2 GB. That’s enough to play without mods.']],
        ['Why more isn’t better', [
          'Java keeps what it no longer uses until it runs short of room, then cleans up. With too much memory it can pile up a lot and take longer to clean, which feels like stutter.',
          'Also, what you give Minecraft nobody else can use. If Windows runs short it starts using the disk and everything slows down.',
        ]],
        ['How to tell if it needs more', [[
          ['It closes with OutOfMemoryError', 'It needs more memory. Go up 1 GB at a time.'],
          ['Stutter every few seconds', 'Press F3 and watch the memory percentage. If it keeps climbing past 90 and dropping suddenly, it’s short.'],
          ['Low but steady FPS', 'It’s not memory. It’s usually the graphics card, the render distance or a shader.'],
        ]]],
        ['How to change it', [[
          ['Official launcher', 'Installations, the three dots, Edit, More options. In JVM arguments, -Xmx4G means 4 GB.'],
          ['Prism', 'In the instance settings or the general ones, under Java.'],
          ['Knokim', 'It works it out for each profile. You can also [set it yourself](/en/help/memory/).'],
        ]]],
      ],
    },
    java: {
      ruta: '/en/which-java-for-minecraft/',
      nombre: 'Which Java it needs',
      titulo: 'Which Java version each Minecraft needs',
      descripcion: 'A table with the Java version each Minecraft version asks for, from 1.7.2 to 26.4.1, and what to do about the UnsupportedClassVersionError.',
      corta: 'From 26.1 on, Java 25. From 1.20.5 to 1.21.11, Java 21. From 1.18 to 1.20.4, Java 17. For 1.17, Java 16. Up to 1.16.5, Java 8. You don’t need to install it to play, because launchers download it for you.',
      partes: [
        ['The full table', [
          {
            cabeza: ['Minecraft', 'Java', 'Since'],
            filas: [
              ['26.1 and later', '25', 'March 2026'],
              ['1.20.5 to 1.21.11', '21', 'April 2024'],
              ['1.18 to 1.20.4', '17', 'November 2021'],
              ['1.17 and 1.17.1', '16', 'June 2021'],
              ['1.16.5 and earlier', '8', ''],
            ],
          },
          'It comes from the files Mojang publishes for each version, read on January 1, 2027. The latest at that time was 26.4.1.',
        ]],
        ['When you need to install it', [[
          ['To play', 'No. The official launcher, Modrinth App and Knokim download the right one and keep it separate.'],
          ['To run your own server', 'Yes. The server file uses your PC’s Java. You can get it free from [Adoptium](https://adoptium.net/).'],
          ['For the Forge or NeoForge installers', 'Yes, if you open them by hand.'],
        ]]],
        ['The UnsupportedClassVersionError', [
          'It means something was made for a newer Java than the one being used. The message names a number, and each number is a version.',
          { cabeza: ['It says', 'It needs'], filas: [['class file version 52', 'Java 8'], ['class file version 60', 'Java 16'], ['class file version 61', 'Java 17'], ['class file version 65', 'Java 21'], ['class file version 69', 'Java 25']] },
          'If it shows up when playing with mods, it’s almost always a mod for another Minecraft version. Change the mod, not Java.',
        ]],
        ['Should you use a newer one', ['Not for old versions. Many mods for 1.16.5 and earlier stop working on anything newer than Java 8. Use the one in the table.']],
      ],
    },
    shaders: {
      ruta: '/en/install-shaders/',
      nombre: 'Install shaders',
      titulo: 'How to install shaders in Minecraft Java',
      descripcion: 'How to add shaders to Minecraft Java with Iris and Sodium on Fabric, NeoForge or Quilt, or with Oculus on Forge, and what to do if they run slowly.',
      corta: 'Install Iris and Sodium in a profile with Fabric, NeoForge or Quilt. Open the game, go to Options, Video Settings, Shader Packs, and drop the shader’s .zip there without extracting it. On Forge, use Oculus.',
      partes: [
        ['Which mod to use', [
          {
            cabeza: ['Loader', 'Mod', 'Versions on Modrinth'],
            filas: [
              ['Fabric', 'Iris, together with Sodium', '1.16.5 to 26.4.1'],
              ['NeoForge', 'Iris, together with Sodium', '1.21 to 26.4.1'],
              ['Quilt', 'Iris, together with Sodium', '1.16.5 to 1.21.11'],
              ['Forge', 'Oculus, together with Embeddium or Rubidium', '1.16.5 to 1.20.1'],
            ],
          },
          'These are the first and the last version for each one on January 1, 2027. Some in between may be missing, so check the page for [Iris](https://modrinth.com/mod/iris) or [Oculus](https://modrinth.com/mod/oculus).',
        ]],
        ['Step by step', [{ pasos: [
          'Create a profile with Fabric on the version you play.',
          'Put Iris and Sodium in the mods folder. Both must be for that version.',
          'Download a shader. It comes as a .zip and you don’t extract it.',
          'Put it in the profile’s shaderpacks folder, next to mods.',
          'Open the game and select it on the shader screen in Options.',
        ] }]],
        ['If it runs slowly', [[
          ['Lower the quality', 'Most shaders come with presets like Low or Medium in their settings. That changes the most.'],
          ['Lower the render distance', 'Going from 16 to 10 helps a lot, because shadows of distant things are drawn too.'],
          ['Try another one', 'Some shaders are made for modest PCs. Their page usually says so.'],
        ]]],
        ['If it doesn’t show or looks wrong', [[
          ['It’s not in the list', 'The .zip must have a shaders folder inside. If there’s another folder before it, take it out.'],
          ['Black screen or odd colors', 'Update your graphics driver and the shader.'],
          ['The game closes when opening', 'Iris and Sodium must be versions that go together. See [why Minecraft crashes](/en/why-minecraft-crashes/).'],
        ]]],
        ['With Knokim', ['Find the shader, choose Install and it’s on. If Iris or Oculus is missing, it offers to install it, and you pick the quality from the list.']],
      ],
    },
  },
};

/** Las guías sirven con cualquier launcher y la ayuda es de Knokim. Comparten la misma página. */
export const NOTAS: readonly Nota[] = [...AYUDAS, ...GUIAS];
export const notas: Record<Idioma, Record<Nota, Texto>> = { es: { ...ayudas.es, ...guias.es }, en: { ...ayudas.en, ...guias.en } };
export const INDICE: Record<Idioma, string> = { es: '/ayuda/', en: '/en/help/' };
