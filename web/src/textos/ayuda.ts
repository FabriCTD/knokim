import type { Idioma } from './index.ts';
import type { Texto } from './guias.ts';

export type Ayuda = 'empezar' | 'perfiles' | 'mods' | 'traer' | 'copias' | 'memoria' | 'problemas' | 'aspecto';
export const AYUDAS: readonly Ayuda[] = ['empezar', 'perfiles', 'mods', 'traer', 'copias', 'memoria', 'problemas', 'aspecto'];

// Los nombres de botones y secciones tienen que ser los de interfaz/textos. Los números salen de nucleo/src (rendimiento, puntos, copias).
export const ayudas: Record<Idioma, Record<Ayuda, Texto>> = {
  es: {
    empezar: {
      ruta: '/ayuda/primeros-pasos/',
      nombre: 'Primeros pasos',
      titulo: 'Primeros pasos con Knokim',
      descripcion: 'Qué necesitás para usar Knokim, cómo entrar con tu cuenta de Microsoft, crear un perfil y abrir Minecraft Java por primera vez.',
      corta: 'Necesitás Windows 10 u 11, o Linux, y una cuenta de Microsoft con Minecraft Java comprado. Elegís cómo se ve, entrás con tu cuenta, creás un perfil y apretás Jugar. Java y los archivos del juego se bajan solos.',
      partes: [
        ['La primera vez', [{ pasos: [
          'Abrí Knokim y elegí color, fondo y portada. Podés saltear todo y cambiarlo después.',
          'Si tenés mundos o mods en otro launcher, prendé lo que quieras traer. Si no, tocá Empezar de cero.',
          'Tocá Entrar con Microsoft. Se abre tu navegador y la contraseña la escribís ahí.',
          'Tocá Crear perfil, elegí la versión de Minecraft y, si querés mods, el loader.',
          'Apretá Jugar. La primera vez tarda más, porque baja el juego y su Java.',
        ] }]],
        ['Qué baja y de dónde', [[
          ['Minecraft y Java', 'De los servidores de Mojang. El Java queda en la carpeta de Knokim y no toca el que tengas instalado.'],
          ['Fabric, Forge, NeoForge y Quilt', 'De la página oficial de cada uno.'],
          ['Mods, modpacks, texturas y shaders', 'De Modrinth.'],
        ], 'Cada archivo se comprueba al terminar. Si se corta internet, la descarga sigue sola cuando vuelve.']],
        ['Dónde guarda tus cosas', ['En %APPDATA%\\Knokim. Cada perfil tiene su carpeta en perfiles, con sus mundos, mods y ajustes. Para abrirla, entrá a los ajustes del perfil y tocá Abrir la carpeta.']],
        ['Tu cuenta', [
          'Podés tener varias y cambiar en Configuración, Tu cuenta. Knokim nunca ve tu contraseña, y el permiso que le da Microsoft queda cifrado en tu PC.',
          'Sin una cuenta que tenga Minecraft Java, Knokim no abre el juego.',
        ]],
      ],
    },
    perfiles: {
      ruta: '/ayuda/perfiles/',
      nombre: 'Perfiles',
      titulo: 'Perfiles, mundos y servidores',
      descripcion: 'Cómo funcionan los perfiles de Knokim. Crear, duplicar y borrar, entrar directo a un mundo o servidor y volver a como estaban tus mods otro día.',
      corta: 'Un perfil es un Minecraft aparte, con su versión, sus mods, sus mundos y sus ajustes. Lo que cambiás en uno no toca a los demás. Podés tener uno con mods y otro sin nada en la misma PC.',
      partes: [
        ['Crear un perfil', [[
          ['De cero', 'Elegís la versión de Minecraft y el loader, o Sin mods.'],
          ['Modpack', 'Lo buscás en Modrinth o abrís un archivo .mrpack o el .zip de CurseForge. Arma un perfil nuevo con todo adentro.'],
          ['Servidor', 'Lo buscás en Modrinth. Si pide mods, el perfil sale con esos mods puestos.'],
          ['Otro launcher', 'Trae lo que ya tenés. Está explicado en [traer de otro launcher](/ayuda/traer/).'],
        ]]],
        ['Entrar directo a un mundo o servidor', [
          'En la portada están tus últimos mundos y servidores. Tocá uno y Minecraft abre ahí, sin pasar por el menú.',
          'El botón Jugar también puede ir directo. Se elige en Configuración, Al jugar.',
          'Antes de entrar a un servidor con mods, Knokim compara los tuyos con los que usa y te dice cuáles faltan, cuáles sobran y cuáles tienen otra versión.',
        ]],
        ['Duplicar y borrar', [[
          ['Duplicar', 'Hace una copia completa. Sirve para probar mods sin arriesgar el perfil bueno.'],
          ['Mandar a la papelera', 'El perfil va a la papelera con sus mundos, así que lo podés recuperar.'],
        ]]],
        ['Volver atrás', [
          'Knokim guarda cómo estaban los mods y su configuración antes de cada cambio, y también al empezar cada día que jugás. Quedan los últimos 10 cambios y 30 días.',
          'Para volver, entrá a los ajustes del perfil, buscá Volver atrás y elegí el momento. Los mundos no se tocan.',
        ]],
      ],
    },
    mods: {
      ruta: '/ayuda/mods/',
      nombre: 'Mods',
      titulo: 'Instalar y actualizar mods en Knokim',
      descripcion: 'Cómo buscar mods de Modrinth en Knokim, qué hace con las dependencias, cómo actualizar sin romper nada y cómo sumar mods desde un archivo.',
      corta: 'Entrá a Mods, buscá en Modrinth y tocá Instalar. Knokim muestra solo lo que sirve para la versión y el loader del perfil, y suma los mods que hagan falta. Si dos no funcionan juntos, avisa antes de tocar nada.',
      partes: [
        ['Instalar', [{ pasos: [
          'Elegí el perfil. Tiene que tener Fabric, Forge, NeoForge o Quilt.',
          'Entrá a Mods y buscá por nombre. Tocá uno para ver fotos, versiones y dependencias.',
          'Tocá Instalar. Si necesita otros mods, te los muestra y se instalan juntos.',
        ] }, 'También podés arrastrar archivos .jar, texturas, shaders o un modpack a la ventana. Cada cosa va sola a su carpeta.']],
        ['Actualizar', [
          'Cuando hay versiones nuevas aparece cuántas son. Podés actualizar todo o de a uno.',
          'Antes de cambiar algo, Knokim revisa que las versiones nuevas funcionen entre ellas. Si un mod no tiene que moverse, abrilo y prendé No actualizar.',
        ]],
        ['Apagar y quitar', ['Apagar deja el archivo y Minecraft no lo carga. Quitar lo manda a la papelera. Si otros mods lo usan, te pregunta antes.']],
        ['Texturas, shaders y datapacks', [[
          ['Texturas', 'Arrastralas para ordenarlas. La de arriba tapa a las de abajo.'],
          ['Shaders', 'Hace falta Iris, u Oculus en Forge. Si no está, Knokim te ofrece instalarlo.'],
          ['Datapacks', 'Van adentro de un mundo. Creá el mundo primero y después elegilo.'],
        ]]],
        ['Mods de CurseForge', ['Knokim no los baja. Si abrís un modpack de CurseForge, arma el perfil y te da la lista con el enlace a cada mod. Los bajás y los arrastrás a la ventana.']],
      ],
    },
    traer: {
      ruta: '/ayuda/traer/',
      nombre: 'Traer de otro launcher',
      titulo: 'Traer mundos y mods de otro launcher',
      descripcion: 'Cómo pasar perfiles, mundos, mods, servidores y ajustes a Knokim desde el launcher oficial, Prism, MultiMC, Modrinth App, CurseForge, ATLauncher o GDLauncher.',
      corta: 'Entrá a Configuración, Traer de otro launcher. Knokim busca solo lo que tenés en los otros, prendés lo que quieras y lo copia. Lo original queda como está y podés seguir usándolo.',
      partes: [
        ['De cuáles trae', [[
          ['Los encuentra solo', 'Launcher oficial, Prism, Modrinth App, CurseForge, ATLauncher y GDLauncher.'],
          ['Eligiendo la carpeta', 'MultiMC, los portables y cualquiera que hayas movido de lugar. Tocá Buscar en otra carpeta.'],
        ]]],
        ['Qué podés traer', ['Mundos y mods de a uno, servidores, texturas, shaders, capturas, los ajustes del juego y la configuración de los mods. Antes de empezar ves cuánto pesa cada cosa.']],
        ['Si algo no aparece', [[
          ['Un perfil vacío', 'Los que no tienen mundos ni mods no se muestran.'],
          ['Otra carpeta', 'Si cambiaste dónde guarda sus cosas el otro launcher, elegí esa carpeta a mano.'],
          ['Un mundo suelto', 'Seguí la guía para [pasar un mundo a mano](/pasar-mundos/).'],
        ]]],
      ],
    },
    copias: {
      ruta: '/ayuda/copias/',
      nombre: 'Copias de mundos',
      titulo: 'Copias de seguridad de tus mundos',
      descripcion: 'Cómo guardar copias automáticas de tus mundos de Minecraft en otro disco, OneDrive, Google Drive o Dropbox con Knokim, y cómo recuperarlas.',
      corta: 'En Configuración, Copia de tus mundos, elegí otro disco o la carpeta de tu nube. Desde ahí Knokim copia los mundos que cambiaron cada vez que cerrás Minecraft. Al recuperar uno aparece aparte y no pisa el que tenés.',
      partes: [
        ['Prenderlas', [{ pasos: [
          'Entrá a Configuración, Copia de tus mundos.',
          'Elegí dónde guardarlos. Aparecen tus otros discos y las carpetas de OneDrive, Google Drive y Dropbox si las tenés.',
          'Dejá prendido Copiar al cerrar Minecraft y elegí cuántas copias guardar de cada mundo. Vienen 5.',
        ] }, 'Knokim no se conecta a tu nube. Deja los archivos en la carpeta y los sube el programa de esa nube.']],
        ['Recuperar un mundo', [{ pasos: [
          'En la misma sección, buscá el mundo en Mundos guardados y tocá Recuperar.',
          'Elegí de cuándo.',
          'Aparece en el perfil como un mundo más. Entrá y fijate que esté bien antes de borrar el viejo.',
        ] }]],
        ['Recuperarlo sin Knokim', ['Cada copia es un .zip común, adentro de la carpeta Mundos de Knokim. Descomprimilo en una carpeta nueva y ponela en la carpeta saves de cualquier launcher.']],
        ['Si no copia', [[
          ['No se encuentra la carpeta', 'Es un disco externo desconectado o una nube que ya no está.'],
          ['El mundo cambió mientras se copiaba', 'Minecraft seguía abierto. Cerralo y probá de nuevo.'],
          ['No queda espacio', 'Knokim no empieza una copia si no entra completa. Bajá cuántas guardar o elegí otro disco.'],
        ]]],
      ],
    },
    memoria: {
      ruta: '/ayuda/memoria/',
      nombre: 'Memoria y Java',
      titulo: 'Memoria y Java en Knokim',
      descripcion: 'Cómo calcula Knokim la memoria de cada perfil, cómo fijarla a mano, qué Java usa y dónde poner argumentos propios.',
      corta: 'No hace falta tocar nada. Knokim calcula la memoria de cada perfil según tu PC y sus mods, y baja el Java que pide cada versión de Minecraft. Si querés fijarla vos, está en Configuración, Memoria y Java.',
      partes: [
        ['Cómo calcula la memoria', [
          'Empieza en 2 GB y suma por la cantidad y el peso de los mods, las texturas puestas y la distancia de dibujado. Nunca pasa de la mitad de la memoria de la PC ni de 12 GB.',
          'Si la PC está ocupada al abrir, baja un poco. Si en una partida no alcanzó, la próxima vez le da 1 GB más.',
          'El número es una estimación, no una regla de Mojang. En la guía [cuánta RAM darle a Minecraft](/cuanta-ram-minecraft/) hay más detalle.',
        ]],
        ['Fijarla a mano', [[
          ['Para todos', 'Configuración, Memoria y Java. Apagá Que la elija Knokim y mové la barra.'],
          ['Para uno', 'En los ajustes del perfil. Ese perfil usa la suya y deja de lado la general.'],
        ]]],
        ['Java', [
          'Usa el mismo Java que el launcher oficial, bajado de Mojang. No hay que instalar ni elegir nada.',
          'En Argumentos de Java podés sumar los tuyos. Si no sabés qué son, dejalo vacío.',
        ]],
      ],
    },
    problemas: {
      ruta: '/ayuda/problemas/',
      nombre: 'Problemas comunes',
      titulo: 'Problemas comunes y cómo resolverlos',
      descripcion: 'Qué quieren decir los mensajes de error de Knokim y qué hacer con cada uno. Cuentas, descargas, mods, crasheos y actualizaciones.',
      corta: 'Cuando algo falla, Knokim dice qué pasó y qué podés hacer. Acá están los mensajes más comunes. Si el tuyo no está o no alcanza, [escribime](/contacto/) y pegá el texto completo.',
      partes: [
        ['Con la cuenta', [[
          ['Mojang todavía no aprobó a Knokim para entrar con cuentas', 'No es tu cuenta. Todo launcher nuevo necesita ese permiso y Knokim lo está esperando.'],
          ['Esa cuenta no tiene Minecraft Java comprado, o nunca eligió su nombre en minecraft.net', 'Fijate que sea la cuenta donde lo compraste. Si es nueva, entrá a minecraft.net y elegí tu nombre.'],
          ['Esa cuenta no tiene perfil de Xbox', 'Entrá una vez a xbox.com con esa cuenta, aceptá crear el perfil y probá de nuevo.'],
          ['Es una cuenta de menor', 'Un adulto tiene que sumarla a su grupo familiar de Microsoft.'],
          ['Microsoft pide que entres de nuevo', 'Pasa si cambiaste la contraseña o si venció el permiso. Entrá otra vez.'],
        ]]],
        ['Con las descargas', [[
          ['No hay internet', 'Lo que ya se bajó queda guardado y sigue desde ahí.'],
          ['El servidor de descargas no responde', 'Es del lado de Mojang, Modrinth o el loader. Probá en un rato.'],
          ['La descarga llegó dañada varias veces', 'Suele ser un antivirus o una red que cambia los archivos. Probá con otra conexión.'],
          ['No se pudo tocar un archivo', 'En Windows está abierto en otro programa, muchas veces el mismo Minecraft. Cerralo y probá de nuevo. En Linux fijate de quién es la carpeta.'],
        ]]],
        ['Cuando se cierra Minecraft', [
          'Knokim lee el registro del juego y te dice el motivo con un botón para arreglarlo. Puede instalar el mod que falta, cambiar una versión, apagar el que falla o ajustar la memoria.',
          'Si el registro no alcanza, tocá Buscar el culpable. Abre Minecraft varias veces con una parte de los mods hasta encontrarlo. Al terminar, tus mods quedan como estaban.',
          'Para hacerlo a mano está la guía [por qué se cierra Minecraft](/por-que-se-cierra-minecraft/).',
        ]],
        ['Cuando un servidor no te deja entrar', [[
          ['Te faltan mods', 'Tocá Instalar y entrar.'],
          ['Tienen otra versión', 'Knokim pone la que usa el servidor. Antes guarda cómo estabas, por si querés volver.'],
          ['El servidor usa otra versión de Minecraft', 'Te ofrece entrar con un perfil que ya la tenga o crear uno.'],
        ]]],
        ['Cuando no se actualiza', ['Si la descarga no tiene la firma de Knokim, no se instala. Seguís con la versión que tenías y no se pierde nada.']],
      ],
    },
    aspecto: {
      ruta: '/ayuda/aspecto/',
      nombre: 'Personalizar',
      titulo: 'Personalizar Knokim',
      descripcion: 'Qué se puede cambiar en Knokim. Color, tema, fondos, letra, botón Jugar, personaje, portada, sonidos e ícono, y cómo pasar tu aspecto a otra persona.',
      corta: 'Todo está en Configuración, adentro de Aspecto. Los cambios se ven al momento, se guardan solos y se pueden volver atrás en Restablecer sin tocar tus mundos ni tus perfiles.',
      partes: [
        ['Qué se cambia en cada sección', [[
          ['Color y tema', 'Un color para toda la ventana y los temas Oscuro, Claro, OLED o el de tu sistema.'],
          ['Fondo', 'Escenas de Knokim, tus capturas o cualquier imagen. Puede ser una fija o que vayan rotando, más oscura o desenfocada.'],
          ['Letra', 'Cuatro estilos y varios tamaños. Los botones crecen con la letra.'],
          ['Botón Jugar', 'Su forma, su tamaño y lo que dice.'],
          ['Personaje', 'El de la portada, con la skin y la capa de tu cuenta. Elegís la pose y el lado.'],
          ['Portada', 'Arrastrá para ordenar y apagá lo que no uses.'],
          ['Movimiento', 'Épico, Suave o Quieto. Con Quieto no hay animaciones.'],
          ['Sonido', 'El clic de las teclas, su tono, su volumen y dónde suena.'],
          ['Ícono', 'El de la barra de tareas y el acceso directo.'],
        ]]],
        ['Un estilo por perfil', ['En los ajustes del perfil, prendé Estilo de este perfil. Al elegirlo cambian el color y el tema de toda la ventana.']],
        ['Pasarle tu aspecto a alguien', ['En Compartir el aspecto hay un código que empieza con KNOKIM-. La otra persona lo pega en la misma sección. Lleva colores, letra, botón, personaje y orden. Tus fotos propias no viajan.']],
      ],
    },
  },
  en: {
    empezar: {
      ruta: '/en/help/getting-started/',
      nombre: 'Getting started',
      titulo: 'Getting started with Knokim',
      descripcion: 'What you need to use Knokim, how to sign in with your Microsoft account, create a profile and open Minecraft Java for the first time.',
      corta: 'You need Windows 10 or 11, or Linux, and a Microsoft account that owns Minecraft Java. Choose how it looks, sign in, create a profile and press Play. Java and the game files download on their own.',
      partes: [
        ['The first time', [{ pasos: [
          'Open Knokim and pick your color, background and home. You can skip it all and change it later.',
          'If you have worlds or mods in another launcher, turn on what you want to bring. If not, choose Start fresh.',
          'Choose Sign in with Microsoft. Your browser opens and you type your password there.',
          'Choose New profile, pick the Minecraft version and, if you want mods, the loader.',
          'Press Play. The first time takes longer because it downloads the game and its Java.',
        ] }]],
        ['What it downloads and where from', [[
          ['Minecraft and Java', 'From Mojang’s servers. Java stays in Knokim’s folder and doesn’t touch the one you have installed.'],
          ['Fabric, Forge, NeoForge and Quilt', 'From each one’s official site.'],
          ['Mods, modpacks, resource packs and shaders', 'From Modrinth.'],
        ], 'Every file is checked once it finishes. If your connection drops, the download resumes on its own.']],
        ['Where your things are kept', ['In %APPDATA%\\Knokim. Each profile has its own folder inside perfiles, with its worlds, mods and settings. To open it, go to the profile settings and choose Open folder.']],
        ['Your account', [
          'You can have several and switch in Settings, Your account. Knokim never sees your password, and the permission Microsoft gives it is stored encrypted on your PC.',
          'Without an account that owns Minecraft Java, Knokim won’t open the game.',
        ]],
      ],
    },
    perfiles: {
      ruta: '/en/help/profiles/',
      nombre: 'Profiles',
      titulo: 'Profiles, worlds and servers',
      descripcion: 'How Knokim profiles work. Create, duplicate and delete them, jump straight into a world or server, and go back to how your mods were on another day.',
      corta: 'A profile is a separate Minecraft with its own version, mods, worlds and settings. What you change in one doesn’t touch the others. You can keep one with mods and another without on the same PC.',
      partes: [
        ['Create a profile', [[
          ['From scratch', 'Pick the Minecraft version and the loader, or No mods.'],
          ['Modpack', 'Find it on Modrinth, or open an .mrpack file or a CurseForge .zip. It makes a new profile with everything inside.'],
          ['Server', 'Find it on Modrinth. If it needs mods, the profile comes with them installed.'],
          ['Another launcher', 'Brings over what you already have. See [import from another launcher](/en/help/import/).'],
        ]]],
        ['Jump straight into a world or server', [
          'Your latest worlds and servers are on the home screen. Click one and Minecraft opens right there, skipping the menu.',
          'The Play button can do it too. Choose it in Settings, When you play.',
          'Before joining a modded server, Knokim compares your mods with the ones it uses and tells you which are missing, which are extra and which have a different version.',
        ]],
        ['Duplicate and delete', [[
          ['Duplicate', 'Makes a full copy. Handy for trying mods without risking the good profile.'],
          ['Send to recycle bin', 'The profile goes to the recycle bin with its worlds, so you can get it back.'],
        ]]],
        ['Going back', [
          'Knokim saves how your mods and their settings were before each change, and also at the start of each day you play. It keeps the last 10 changes and 30 days.',
          'To go back, open the profile settings, find Go back and pick the moment. Worlds are not touched.',
        ]],
      ],
    },
    mods: {
      ruta: '/en/help/mods/',
      nombre: 'Mods',
      titulo: 'Installing and updating mods in Knokim',
      descripcion: 'How to find Modrinth mods in Knokim, what it does with dependencies, how to update without breaking anything and how to add mods from a file.',
      corta: 'Open Mods, search Modrinth and choose Install. Knokim only shows what fits the profile’s version and loader, and adds any mods that are needed. If two don’t work together, it tells you before touching anything.',
      partes: [
        ['Install', [{ pasos: [
          'Pick the profile. It needs Fabric, Forge, NeoForge or Quilt.',
          'Open Mods and search by name. Click one to see pictures, versions and dependencies.',
          'Choose Install. If it needs other mods, you see them and they install together.',
        ] }, 'You can also drag .jar files, resource packs, shaders or a modpack onto the window. Each one goes to its own folder.']],
        ['Update', [
          'When there are new versions you see how many. Update everything or one at a time.',
          'Before changing anything, Knokim checks that the new versions work with each other. If a mod must stay put, open it and turn on Don’t update.',
        ]],
        ['Turn off and remove', ['Turning a mod off keeps the file, and Minecraft doesn’t load it. Removing it sends it to the recycle bin. If other mods use it, Knokim asks first.']],
        ['Resource packs, shaders and data packs', [[
          ['Resource packs', 'Drag them to sort. The top one covers the ones below.'],
          ['Shaders', 'You need Iris, or Oculus on Forge. If it’s missing, Knokim offers to install it.'],
          ['Data packs', 'They go inside a world. Create the world first, then choose it.'],
        ]]],
        ['CurseForge mods', ['Knokim doesn’t download them. If you open a CurseForge modpack, it sets up the profile and gives you the list with a link to each mod. Download them and drag them onto the window.']],
      ],
    },
    traer: {
      ruta: '/en/help/import/',
      nombre: 'Import from a launcher',
      titulo: 'Import worlds and mods from another launcher',
      descripcion: 'How to bring profiles, worlds, mods, servers and settings into Knokim from the official launcher, Prism, MultiMC, Modrinth App, CurseForge, ATLauncher or GDLauncher.',
      corta: 'Go to Settings, Import from a launcher. Knokim finds what you have in the others, you turn on what you want and it makes a copy. The original stays as it is and you can keep using it.',
      partes: [
        ['Which ones it reads', [[
          ['Found automatically', 'Official launcher, Prism, Modrinth App, CurseForge, ATLauncher and GDLauncher.'],
          ['By choosing the folder', 'MultiMC, portable ones and any you moved elsewhere. Choose Look in another folder.'],
        ]]],
        ['What you can bring', ['Worlds and mods one by one, servers, resource packs, shaders, screenshots, game settings and mod settings. You see how big each thing is before you start.']],
        ['If something is missing', [[
          ['An empty profile', 'Profiles without worlds or mods are not shown.'],
          ['Another folder', 'If you changed where the other launcher keeps its things, choose that folder yourself.'],
          ['A single world', 'Follow the guide to [move a world by hand](/en/move-worlds/).'],
        ]]],
      ],
    },
    copias: {
      ruta: '/en/help/backups/',
      nombre: 'World backups',
      titulo: 'Backing up your worlds',
      descripcion: 'How to keep automatic backups of your Minecraft worlds on another drive, OneDrive, Google Drive or Dropbox with Knokim, and how to restore them.',
      corta: 'In Settings, World backups, choose another drive or your cloud folder. From then on Knokim copies the worlds that changed each time you close Minecraft. A restored world appears separately and never overwrites yours.',
      partes: [
        ['Turn them on', [{ pasos: [
          'Go to Settings, World backups.',
          'Choose where to keep them. You see your other drives and the OneDrive, Google Drive and Dropbox folders if you have them.',
          'Leave Back up when Minecraft closes on and choose how many backups to keep of each world. The default is 5.',
        ] }, 'Knokim doesn’t connect to your cloud. It leaves the files in the folder and that cloud’s own program uploads them.']],
        ['Restore a world', [{ pasos: [
          'In the same section, find the world under Saved worlds and choose Restore.',
          'Pick the date.',
          'It appears in the profile as another world. Open it and check it’s fine before deleting the old one.',
        ] }]],
        ['Restore it without Knokim', ['Each backup is a regular .zip, inside the folder called Mundos de Knokim. Extract it into a new folder and put that in the saves folder of any launcher.']],
        ['If it doesn’t back up', [[
          ['The folder can’t be found', 'It’s an unplugged external drive or a cloud that’s no longer there.'],
          ['The world changed during the backup', 'Minecraft was still open. Close it and try again.'],
          ['There’s no space left', 'Knokim won’t start a backup that doesn’t fit whole. Keep fewer or choose another drive.'],
        ]]],
      ],
    },
    memoria: {
      ruta: '/en/help/memory/',
      nombre: 'Memory and Java',
      titulo: 'Memory and Java in Knokim',
      descripcion: 'How Knokim works out the memory for each profile, how to set it yourself, which Java it uses and where to add your own arguments.',
      corta: 'You don’t need to touch anything. Knokim works out each profile’s memory from your PC and its mods, and downloads the Java each Minecraft version asks for. To set it yourself, go to Settings, Memory and Java.',
      partes: [
        ['How it works out the memory', [
          'It starts at 2 GB and adds for the number and size of mods, the resource packs in use and the render distance. It never goes over half the PC’s memory or 12 GB.',
          'If the PC is busy when you open the game, it goes down a little. If a session ran short, next time it gets 1 GB more.',
          'The number is an estimate, not a Mojang rule. The guide on [how much RAM to give Minecraft](/en/how-much-ram-minecraft/) goes further.',
        ]],
        ['Set it yourself', [[
          ['For every profile', 'Settings, Memory and Java. Turn off Let Knokim choose and move the slider.'],
          ['For one', 'In the profile settings. That profile uses its own and ignores the general one.'],
        ]]],
        ['Java', [
          'It uses the same Java as the official launcher, downloaded from Mojang. There’s nothing to install or choose.',
          'You can add your own under Java arguments. If you don’t know what those are, leave it empty.',
        ]],
      ],
    },
    problemas: {
      ruta: '/en/help/troubleshooting/',
      nombre: 'Common problems',
      titulo: 'Common problems and how to fix them',
      descripcion: 'What Knokim’s error messages mean and what to do about each one. Accounts, downloads, mods, crashes and updates.',
      corta: 'When something fails, Knokim says what happened and what you can do. These are the most common messages. If yours isn’t here or this isn’t enough, [write to me](/en/contact/) and paste the full text.',
      partes: [
        ['With your account', [[
          ['Mojang hasn’t approved Knokim for sign-in yet', 'It’s not your account. Every new launcher needs that permission and Knokim is waiting for it.'],
          ['The account doesn’t own Minecraft Java, or never chose its name on minecraft.net', 'Check that it’s the account you bought it with. If it’s new, go to minecraft.net and choose your name.'],
          ['That account has no Xbox profile', 'Go to xbox.com once with that account, agree to create the profile and try again.'],
          ['It’s a child account', 'An adult has to add it to their Microsoft family group.'],
          ['Microsoft asks you to sign in again', 'It happens if you changed your password or the permission expired. Sign in once more.'],
        ]]],
        ['With downloads', [[
          ['No internet', 'What’s already downloaded is kept and it continues from there.'],
          ['The download server isn’t responding', 'It’s on the side of Mojang, Modrinth or the loader. Try again in a while.'],
          ['A download arrived damaged several times', 'Usually an antivirus or a network that alters files. Try another connection.'],
          ['A file couldn’t be changed', 'On Windows it’s open in another program, often Minecraft itself. Close it and try again. On Linux, check who owns the folder.'],
        ]]],
        ['When Minecraft closes', [
          'Knokim reads the game log and tells you the reason, with a button to fix it. It can install a missing mod, change a version, turn off the one that fails or adjust the memory.',
          'If the log isn’t enough, choose Find the culprit. It opens Minecraft several times with part of your mods until it finds it. When it ends, your mods are back as they were.',
          'To do it by hand, see the guide on [why Minecraft crashes](/en/why-minecraft-crashes/).',
        ]],
        ['When a server won’t let you in', [[
          ['You are missing mods', 'Choose Install and join.'],
          ['Different versions', 'Knokim puts in the one the server uses. It saves how you were first, in case you want to go back.'],
          ['The server uses another Minecraft version', 'It offers to join with a profile that has it, or to create one.'],
        ]]],
        ['When it doesn’t update', ['If the download doesn’t carry Knokim’s signature, it isn’t installed. You keep the version you had and nothing is lost.']],
      ],
    },
    aspecto: {
      ruta: '/en/help/customize/',
      nombre: 'Customize',
      titulo: 'Customizing Knokim',
      descripcion: 'What you can change in Knokim. Color, theme, backgrounds, font, Play button, character, home, sounds and icon, and how to share your look with someone.',
      corta: 'It’s all in Settings, under Appearance. Changes show right away, save on their own and can be undone in Reset without touching your worlds or profiles.',
      partes: [
        ['What each section changes', [[
          ['Color and theme', 'One color for the whole window and the Dark, Light, OLED or system themes.'],
          ['Background', 'Knokim’s scenes, your screenshots or any picture. Keep one fixed or let them rotate, darker or blurred.'],
          ['Font', 'Four styles and several sizes. Buttons grow with the text.'],
          ['Play button', 'Its shape, its size and what it says.'],
          ['Character', 'The one on the home screen, with your account’s skin and cape. You pick the pose and the side.'],
          ['Home', 'Drag to reorder and turn off what you don’t use.'],
          ['Motion', 'Epic, Soft or Still. With Still there are no animations.'],
          ['Sound', 'The key click, its tone, its volume and where it plays.'],
          ['Icon', 'The one on the taskbar and the shortcut.'],
        ]]],
        ['A style per profile', ['In the profile settings, turn on This profile’s style. When you pick that profile, the whole window changes color and theme.']],
        ['Share your look', ['Share your look has a code that starts with KNOKIM-. The other person pastes it in the same section. It carries colors, font, button, character and order. Your own pictures don’t travel.']],
      ],
    },
  },
};
