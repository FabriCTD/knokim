import type { Idioma } from './index.ts';

export type Cual = 'terminos' | 'privacidad' | 'seguridad' | 'derechos';
/** Un párrafo, o una tabla de dos columnas. Los enlaces van como [texto](dirección). */
export type Bloque = string | readonly (readonly [string, string])[];
export interface Legal {
  ruta: string;
  nombre: string;
  titulo: string;
  descripcion: string;
  partes: readonly (readonly [titulo: string, bloques: readonly Bloque[]])[];
}

const CORREO = '[contacto@lu1hpf.com](mailto:contacto@lu1hpf.com)';
const CODIGO = 'https://github.com/FabriCTD/knokim';
const LICENCIA = `${CODIGO}/blob/main/LICENSE`;

/** Cambiar también la fecha en PAGINAS, en sitio.ts. */
export const FECHA = '2027-01-01';
export const ORDEN: readonly Cual[] = ['terminos', 'privacidad', 'seguridad', 'derechos'];

export const legales: Record<Idioma, Record<Cual, Legal>> = {
  es: {
    terminos: {
      ruta: '/terminos/',
      nombre: 'Términos de uso',
      titulo: 'Términos de uso',
      descripcion: 'Qué podés hacer con Knokim, qué hace falta para usarlo y de qué no se hace cargo.',
      partes: [
        ['De qué se trata', ['Estos términos valen para el launcher Knokim y para la página knok.im. Si usás cualquiera de los dos, los aceptás. Si no estás de acuerdo, no los uses.']],
        ['La licencia del programa', [
          `Knokim es software libre con licencia [GPL-3.0](${LICENCIA}). Lo podés usar, copiar, estudiar, cambiar y compartir como dice esa licencia. El código está en [GitHub](${CODIGO}).`,
          'Estos términos no te sacan ningún derecho que te dé la licencia. Si algo se contradice, vale la licencia.',
        ]],
        ['Qué necesitás para jugar', [
          'Una cuenta de Microsoft con Minecraft Java comprado. Knokim no vende, no regala ni desbloquea el juego.',
          'Minecraft tiene sus propias reglas, el [contrato de Minecraft](https://www.minecraft.net/es-es/eula). Cuando jugás desde Knokim valen igual que desde el launcher oficial.',
        ]],
        ['Mods, servidores y todo lo de otros', [
          'Los mods, modpacks, texturas, shaders y datapacks los hacen otras personas y cada uno tiene su licencia. Knokim los busca y los baja por vos, pero no los hace, no los revisa y no responde por ellos.',
          'Un mod es un programa que corre en tu PC. Instalá los de gente en la que confíes.',
          'Los servidores son de quienes los manejan y cada uno pone sus reglas.',
        ]],
        ['Lo que no se puede hacer', [
          'Usar Knokim o esta página para algo ilegal, para repartir programas dañinos o para molestar a los servicios con los que se conecta.',
          'Hacer pasar otro programa por Knokim. Podés publicar tu propia versión, pero con otro nombre y otro logo.',
        ]],
        ['Sin garantía', [
          'Knokim es gratis y se entrega tal como está. Puede fallar, y no hay garantía de que funcione siempre ni de que sirva para algo en particular.',
          'Hasta donde la ley lo permita, quien hace Knokim no responde por daños que salgan de usarlo, como mundos perdidos. Hacé copias de los mundos que te importan.',
          'Nada de esto te saca derechos que la ley de tu país no deja sacar.',
        ]],
        ['Cortes y cambios', [
          'Knokim depende de Microsoft, Mojang, Modrinth y otros. Si alguno se cae o cambia, una parte puede dejar de andar.',
          'El launcher y la página pueden cambiar o dejar de mantenerse. El código va a seguir siendo libre.',
          'Si cambian estos términos, se cambia la fecha de arriba. Las versiones anteriores quedan en el historial del código.',
        ]],
        ['Dudas', [`Escribí a ${CORREO} o desde la [página de contacto](/contacto/).`]],
      ],
    },
    privacidad: {
      ruta: '/privacidad/',
      nombre: 'Privacidad',
      titulo: 'Qué datos usa Knokim',
      descripcion: 'Qué guarda Knokim en tu PC, con quién se conecta y qué hace esta página.',
      partes: [
        ['En pocas palabras', ['Knokim no junta estadísticas ni vende datos. No hay un servidor de Knokim que reciba lo que hacés.']],
        ['Qué queda en tu PC', [
          [
            ['Tu cuenta', 'Tu nombre de jugador y el permiso que da Microsoft para abrir el juego. El permiso se guarda cifrado con Windows. Tu contraseña nunca pasa por Knokim.'],
            ['Tus perfiles', 'Mundos, mods, servidores, ajustes y skins guardadas.'],
            ['Cuánto jugaste', 'Sale de los registros que escribe Minecraft y se usa para el resumen del año.'],
            ['Los registros del juego', 'Knokim los lee para explicar un crasheo. No los manda a ningún lado.'],
          ],
          'Todo eso está en la carpeta Knokim de AppData.',
          'Si prendés la copia de tus mundos, Knokim los guarda también en la carpeta que elijas. Si es la de una nube, los sube el programa de esa nube, con sus propias reglas de privacidad.',
        ]],
        ['Con quién se conecta', [
          [
            ['Microsoft y Xbox', 'Para entrar a tu cuenta.'],
            ['Mojang', 'Para comprobar que tenés el juego, bajarlo, y ver o cambiar skins. Si cambiás la tuya, la imagen se les manda a ellos.'],
            ['Modrinth', 'Para buscar y bajar mods, modpacks, texturas, shaders, datapacks y servidores, y saber si hay versiones nuevas. Recibe lo que buscás y qué archivos tenés instalados, sin tu nombre.'],
            ['Fabric, Quilt, Forge y NeoForge', 'Cuando creás un perfil que los usa.'],
            ['Tus servidores', 'Para mostrar si están prendidos y cuánta gente hay.'],
            ['knok.im y GitHub', 'Para saber si salió una versión nueva de Knokim y bajarla. El aviso se apaga en Configuración, Acerca de.'],
          ],
          'Cada uno ve tu dirección de internet, como cualquier página que visitás, y tiene sus propias reglas de privacidad.',
        ]],
        ['Esta página', [
          'No usa cookies ni cuenta visitas. Está alojada en GitHub, que ve tu dirección de internet y puede guardarla por seguridad, según [sus reglas](https://docs.github.com/es/site-policy/privacy-policies/github-general-privacy-statement).',
          'Los dibujos de los mods vienen de Modrinth.',
        ]],
        ['Si escribís', ['La página de contacto abre tu programa de correo y el mensaje lo mandás vos. Tu dirección y lo que escribas se usan solo para contestarte. Si querés que se borre, pedilo por el mismo medio.']],
        ['Cómo borrar todo', [
          'Al quitar una cuenta desde la configuración, se borra de tu PC. También podés sacarle el permiso a Knokim desde [tu cuenta de Microsoft](https://account.live.com/consent/Manage).',
          'Al desinstalar Knokim, tus perfiles y mundos quedan en tu PC para que no los pierdas. Para borrarlos, eliminá la carpeta Knokim de AppData.',
        ]],
        ['Tus derechos', ['Según dónde vivas, podés pedir ver, corregir o borrar tus datos, y reclamar ante la autoridad de protección de datos de tu país. Lo único tuyo que puede tener Knokim son los correos que mandaste. Lo que guardan Microsoft, Mojang, Modrinth o GitHub se lo tenés que pedir a ellos.']],
        ['Cambios y dudas', [`Si esto cambia, se cambia la fecha de arriba. Para cualquier duda escribí a ${CORREO}.`]],
      ],
    },
    seguridad: {
      ruta: '/seguridad/',
      nombre: 'Seguridad',
      titulo: 'Avisar de una falla de seguridad',
      descripcion: 'Cómo avisar de una falla de seguridad en Knokim y qué hace el launcher para cuidarte.',
      partes: [
        ['Cómo avisar', [
          `Si encontraste una forma de robar una cuenta, correr programas ajenos o saltear una protección, escribí a ${CORREO}. No lo publiques en GitHub hasta que esté arreglado, así nadie lo aprovecha.`,
          'Contá en qué versión pasa, qué pasos seguiste y qué podría hacer alguien con eso. Una captura o un ejemplo ayudan.',
          'Knokim lo hace una sola persona, así que la respuesta puede tardar unos días. No hay recompensas en plata.',
        ]],
        ['Al probar', ['Usá tu propia PC y tu propia cuenta. No toques datos de otra gente, no tires abajo ningún servicio y no pruebes contra Microsoft, Mojang o Modrinth, que tienen sus propios canales.']],
        ['Qué no hace falta avisar', ['Fallas de un mod, de Minecraft o de un servidor, que van a quienes los hacen. Tampoco el aviso de Windows al instalar, que sale porque el instalador no tiene una firma paga.']],
        ['Cómo te cuida Knokim', [
          [
            ['Actualizaciones', 'Van firmadas. Si el archivo no es el original, no se instala.'],
            ['Descargas', 'Se comparan con la huella que publica quien las ofrece, cuando la hay.'],
            ['Tu cuenta', 'Entrás en la página de Microsoft y el permiso se guarda cifrado en tu PC.'],
            ['Código a la vista', `Cualquiera lo puede revisar en [GitHub](${CODIGO}).`],
          ],
          'Bajá Knokim solo desde knok.im o desde su página de GitHub.',
        ]],
      ],
    },
    derechos: {
      ruta: '/derechos/',
      nombre: 'Marcas y derechos de autor',
      titulo: 'Marcas y derechos de autor',
      descripcion: 'De quién es cada cosa que aparece en Knokim y cómo pedir que se saque algo tuyo.',
      partes: [
        ['Minecraft', ['Knokim no es un producto oficial de Minecraft. No está aprobado por Mojang ni por Microsoft, ni asociado con ellos. Minecraft es una marca de sus dueños y acá se nombra para explicar qué abre el launcher.']],
        ['Otras marcas', ['Modrinth, CurseForge, Fabric, Forge, NeoForge, Quilt, Prism, MultiMC, ATLauncher, GDLauncher y VirusTotal son de sus dueños. Que aparezcan no quiere decir que apoyen a Knokim.']],
        ['Knokim', [`El código es libre, con licencia [GPL-3.0](${LICENCIA}). El nombre y el logo identifican a este proyecto. Podés usarlos para hablar de Knokim o enlazarlo. Si publicás una versión cambiada, ponele otro nombre y otro logo.`]],
        ['Fotos, logos e íconos', [`Las fotos de Minecraft son de quienes hacen los shaders que se ven en ellas. En los [créditos](${CODIGO}/blob/main/CREDITOS.md) está cada autor con su licencia. Los íconos de los mods son de sus autores y vienen de Modrinth.`]],
        ['Si algo es tuyo y no debería estar', [
          `Escribí a ${CORREO} con el asunto Un tema legal. Contá qué es, dónde aparece, por qué es tuyo y cómo contestarte. Si corresponde, se saca o se corrige.`,
          'Knokim no aloja mods ni modpacks. Si el problema es con un archivo de Modrinth, pedilo en [su página de derechos de autor](https://modrinth.com/legal/copyright).',
        ]],
      ],
    },
  },
  en: {
    terminos: {
      ruta: '/en/terms/',
      nombre: 'Terms of use',
      titulo: 'Terms of use',
      descripcion: 'What you can do with Knokim, what you need to use it and what it isn’t responsible for.',
      partes: [
        ['What this covers', ['These terms apply to the Knokim launcher and to the knok.im site. By using either one, you accept them. If you don’t agree, don’t use them.']],
        ['The software licence', [
          `Knokim is free software under the [GPL-3.0](${LICENCIA}) licence. You can use, copy, study, change and share it as that licence says. The code is on [GitHub](${CODIGO}).`,
          'These terms take away none of the rights the licence gives you. If they ever conflict, the licence wins.',
        ]],
        ['What you need to play', [
          'A Microsoft account that owns Minecraft Java. Knokim doesn’t sell, give away or unlock the game.',
          'Minecraft has its own rules, the [Minecraft EULA](https://www.minecraft.net/en-us/eula). They apply when you play from Knokim just as they do from the official launcher.',
        ]],
        ['Mods, servers and other people’s work', [
          'Mods, modpacks, resource packs, shaders and data packs are made by other people, each under its own licence. Knokim finds and downloads them for you, but it doesn’t make them, review them or answer for them.',
          'A mod is a program that runs on your PC. Install the ones from people you trust.',
          'Servers belong to whoever runs them, and each one sets its own rules.',
        ]],
        ['What you can’t do', [
          'Use Knokim or this site for anything illegal, to spread harmful software or to disrupt the services it connects to.',
          'Pass another program off as Knokim. You can publish your own version, but under another name and logo.',
        ]],
        ['No warranty', [
          'Knokim is free and comes as it is. It can fail, and there is no warranty that it will always work or suit a particular purpose.',
          'As far as the law allows, whoever makes Knokim isn’t liable for damage that comes from using it, such as lost worlds. Back up the worlds you care about.',
          'None of this removes rights that your country’s law doesn’t allow to be removed.',
        ]],
        ['Outages and changes', [
          'Knokim depends on Microsoft, Mojang, Modrinth and others. If one of them goes down or changes, part of it may stop working.',
          'The launcher and the site may change or stop being maintained. The code will stay free.',
          'If these terms change, so does the date above. Earlier versions stay in the code history.',
        ]],
        ['Questions', [`Write to ${CORREO} or use the [contact page](/en/contact/).`]],
      ],
    },
    privacidad: {
      ruta: '/en/privacy/',
      nombre: 'Privacy',
      titulo: 'What data Knokim uses',
      descripcion: 'What Knokim keeps on your PC, who it connects to and what this page does.',
      partes: [
        ['In short', ['Knokim collects no statistics and sells no data. There is no Knokim server that receives what you do.']],
        ['What stays on your PC', [
          [
            ['Your account', 'Your player name and the permission Microsoft gives to open the game. The permission is stored encrypted by Windows. Your password never goes through Knokim.'],
            ['Your profiles', 'Worlds, mods, servers, settings and saved skins.'],
            ['How much you played', 'It comes from the logs Minecraft writes and is used for the year in review.'],
            ['The game’s logs', 'Knokim reads them to explain a crash. It sends them nowhere.'],
          ],
          'All of it is in the Knokim folder inside AppData.',
          'If you turn on world backups, Knokim also keeps them in the folder you choose. If it belongs to a cloud, that cloud’s own app uploads them, under its own privacy rules.',
        ]],
        ['Who it connects to', [
          [
            ['Microsoft and Xbox', 'To sign in to your account.'],
            ['Mojang', 'To check that you own the game, download it, and see or change skins. If you change yours, the image is sent to them.'],
            ['Modrinth', 'To search and download mods, modpacks, resource packs, shaders, data packs and servers, and to check for new versions. It receives what you search for and which files you have installed, without your name.'],
            ['Fabric, Quilt, Forge and NeoForge', 'When you create a profile that uses them.'],
            ['Your servers', 'To show whether they are up and how many people are on.'],
            ['knok.im and GitHub', 'To know if a new version of Knokim is out and download it. You can turn that notice off in Settings, About.'],
          ],
          'Each of them sees your internet address, like any page you visit, and has its own privacy rules.',
        ]],
        ['This page', [
          'It uses no cookies and counts no visits. It is hosted on GitHub, which sees your internet address and may keep it for security, under [its own rules](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).',
          'The mod icons come from Modrinth.',
        ]],
        ['If you write', ['The contact page opens your email program and you send the message yourself. Your address and what you write are used only to answer you. If you want it deleted, ask the same way.']],
        ['How to delete everything', [
          'Removing an account in settings deletes it from your PC. You can also take away Knokim’s permission from [your Microsoft account](https://account.live.com/consent/Manage).',
          'When you uninstall Knokim, your profiles and worlds stay on your PC so you don’t lose them. To delete them, remove the Knokim folder inside AppData.',
        ]],
        ['Your rights', ['Depending on where you live, you can ask to see, correct or delete your data, and complain to your country’s data protection authority. The only thing of yours Knokim can have is the email you sent. What Microsoft, Mojang, Modrinth or GitHub keep, you have to ask them for.']],
        ['Changes and questions', [`If this changes, so does the date above. For any question, write to ${CORREO}.`]],
      ],
    },
    seguridad: {
      ruta: '/en/security/',
      nombre: 'Security',
      titulo: 'Report a security flaw',
      descripcion: 'How to report a security flaw in Knokim and what the launcher does to protect you.',
      partes: [
        ['How to report', [
          `If you found a way to steal an account, run someone else’s programs or get around a protection, write to ${CORREO}. Don’t post it on GitHub until it’s fixed, so nobody takes advantage of it.`,
          'Say which version it happens on, the steps you took and what someone could do with it. A screenshot or an example helps.',
          'One person makes Knokim, so an answer may take a few days. There are no cash rewards.',
        ]],
        ['While testing', ['Use your own PC and your own account. Don’t touch other people’s data, don’t take any service down and don’t test against Microsoft, Mojang or Modrinth, which have their own channels.']],
        ['What you don’t need to report', ['Flaws in a mod, in Minecraft or in a server, which go to whoever makes them. Nor the Windows warning when installing, which appears because the installer has no paid signature.']],
        ['How Knokim protects you', [
          [
            ['Updates', 'They are signed. If the file isn’t the original, it doesn’t install.'],
            ['Downloads', 'They are compared with the fingerprint published by whoever offers them, when there is one.'],
            ['Your account', 'You sign in on Microsoft’s page and the permission is stored encrypted on your PC.'],
            ['Open code', `Anyone can review it on [GitHub](${CODIGO}).`],
          ],
          'Download Knokim only from knok.im or from its GitHub page.',
        ]],
      ],
    },
    derechos: {
      ruta: '/en/copyright/',
      nombre: 'Trademarks and copyright',
      titulo: 'Trademarks and copyright',
      descripcion: 'Who owns each thing that appears in Knokim and how to ask for something of yours to be removed.',
      partes: [
        ['Minecraft', ['Knokim is not an official Minecraft product. It is not approved by or associated with Mojang or Microsoft. Minecraft is a trademark of its owners and is named here to explain what the launcher opens.']],
        ['Other trademarks', ['Modrinth, CurseForge, Fabric, Forge, NeoForge, Quilt, Prism, MultiMC, ATLauncher, GDLauncher and VirusTotal belong to their owners. Their appearing here doesn’t mean they endorse Knokim.']],
        ['Knokim', [`The code is free, under the [GPL-3.0](${LICENCIA}) licence. The name and logo identify this project. You can use them to talk about Knokim or link to it. If you publish a changed version, give it another name and logo.`]],
        ['Pictures, logos and icons', [`The Minecraft pictures belong to the people who make the shaders seen in them. The [credits](${CODIGO}/blob/main/CREDITOS.md) list each author and licence. Mod icons belong to their authors and come from Modrinth.`]],
        ['If something is yours and shouldn’t be here', [
          `Write to ${CORREO} with the subject A legal matter. Say what it is, where it appears, why it’s yours and how to answer you. If it’s right, it gets removed or corrected.`,
          'Knokim hosts no mods or modpacks. If the problem is a file on Modrinth, ask on [its copyright page](https://modrinth.com/legal/copyright).',
        ]],
      ],
    },
  },
};
