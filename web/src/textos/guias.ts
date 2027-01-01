import type { Idioma } from './index.ts';
import type { Bloque as Simple } from './legales.ts';

export type Guia = 'comparar' | 'mundos' | 'crasheos';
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
export const GUIAS: readonly Guia[] = ['comparar', 'mundos', 'crasheos'];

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
      corta: 'Si jugás sin mods, alcanza con el oficial. Si querés mods de CurseForge o usás Mac o Linux, Prism. Si buscás algo cómodo para modpacks de Modrinth, Modrinth App. Knokim es para Windows, trae lo que ya tenés en los otros y explica los crasheos, pero todavía no se puede bajar.',
      partes: [
        ['Los cuatro, lado a lado', [
          {
            cabeza: ['', 'Knokim', 'Prism', 'Modrinth App', 'Oficial'],
            filas: [
              ['Abre su ventana en', '0,05 s', '0,24 s', '0,67 s', '4,80 s'],
              ['Memoria al abrir', '154 MB', '24 MB', '427 MB', '377 MB'],
              ['Mods desde adentro', 'Modrinth', 'Modrinth y CurseForge', 'Modrinth', 'No'],
              ['Sistemas', 'Windows', 'Windows, Mac y Linux', 'Windows, Mac y Linux', 'Windows, Mac y Linux'],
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
        ['En qué pierde Knokim', ['Gasta más memoria que Prism con la ventana abierta, porque se dibuja con un motor web. No baja mods de CurseForge, no tiene versión para Mac ni Linux y es nuevo, así que lo probó mucha menos gente.']],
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
  },
  en: {
    comparar: {
      ruta: '/en/compare-launchers/',
      nombre: 'Compare launchers',
      titulo: 'Which Minecraft Java launcher to choose',
      descripcion: 'Knokim, Prism, Modrinth App and the official launcher compared on the same PC. How fast they open, how much memory they use and where their mods come from.',
      corta: 'If you play without mods, the official launcher is enough. If you want CurseForge mods or use Mac or Linux, pick Prism. For an easy way into Modrinth modpacks, pick Modrinth App. Knokim is for Windows, brings over what you have in the others and explains crashes, but you can’t download it yet.',
      partes: [
        ['The four, side by side', [
          {
            cabeza: ['', 'Knokim', 'Prism', 'Modrinth App', 'Official'],
            filas: [
              ['Opens its window in', '0.05 s', '0.24 s', '0.67 s', '4.80 s'],
              ['Memory once open', '154 MB', '24 MB', '427 MB', '377 MB'],
              ['Mods from inside', 'Modrinth', 'Modrinth and CurseForge', 'Modrinth', 'No'],
              ['Systems', 'Windows', 'Windows, Mac and Linux', 'Windows, Mac and Linux', 'Windows, Mac and Linux'],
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
        ['Where Knokim loses', ['It uses more memory than Prism with its window open, because it draws itself with a web engine. It doesn’t download CurseForge mods, has no Mac or Linux version and is new, so far fewer people have tried it.']],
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
  },
};
