import { paisaje } from './paisaje.ts';
import mods from './mods.json';

const DIA = 86400;

/** Datos inventados para mostrar el launcher. Los mods sí existen: salen de Modrinth. */
export function datos(idioma: 'es' | 'en') {
  const n = (es: string, en: string): string => (idioma === 'es' ? es : en);
  const ahora = Math.floor(Date.now() / 1000);
  const mundo = (nombre: string, dia: number, hace: number, version = '1.21.1') => ({ carpeta: nombre, nombre, version, modo: 0, extremo: false, dia, jugado: ahora - hace * DIA, con_foto: true });
  const perfil = (id: string, nombre: string, mc: string, loader: string, hace: number, horas: number) => ({
    id, nombre, mc, loader, loader_version: '', memoria_mb: null as number | null, java_extra: [] as string[], creado: ahora - 90 * DIA, jugado: ahora - hace * DIA, segundos: horas * 3600,
    mundos: [] as ReturnType<typeof mundo>[], servidores: [] as { nombre: string; direccion: string; icono: string }[], fotos: [] as string[], mods: 0,
  });
  const servidor = (nombre: string, direccion: string) => ({ nombre, direccion, icono: paisaje(direccion, 160).split(',')[1]! });
  const perfiles = [
    { ...perfil('valle-1', n('Valle con amigos', 'Valley with friends'), '1.21.1', 'fabric', 0.1, 41), fotos: ['cerezos', 'valle', 'aldea', 'islas'], mods: 12, mundos: [mundo(n('La casa del lago', 'The lake house'), 128, 0.1), mundo(n('Isla sin árboles', 'Treeless island'), 31, 2), mundo(n('Granja de hierro', 'Iron farm'), 12, 6)], servidores: [servidor(n('Server del barrio', 'Neighbourhood server'), 'mc.example.com'), servidor(n('Skyblock de los pibes', 'Skyblock with the guys'), 'sky.example.com')] },
    { ...perfil('nieve-2', n('Survival de siempre', 'The usual survival'), '26.4.1', 'vanilla', 3, 86), fotos: ['aurora', 'valle', 'cueva'], mundos: [mundo(n('Montaña nevada', 'Snowy peak'), 402, 3, '26.4.1'), mundo(n('Pueblo viejo', 'Old village'), 211, 24, '26.4.1'), mundo(n('Pruebas', 'Testing'), 2, 51, '26.4.1')], servidores: [servidor(n('Survival sin reglas', 'No rules survival'), 'play.example.com')] },
    { ...perfil('taller-1', n('Máquinas', 'Machines'), '1.20.1', 'forge', 9, 23), fotos: ['desierto', 'nether'], mods: 12, mundos: [mundo(n('Taller', 'Workshop'), 77, 9, '1.20.1'), mundo(n('Fábrica de vidrio', 'Glass factory'), 40, 19, '1.20.1')] },
    { ...perfil('caza-3', n('Terror de noche', 'Night horror'), '1.21.1', 'neoforge', 14, 8), fotos: ['aldea', 'cueva', 'end'], mods: 12, mundos: [mundo(n('La mina', 'The mine'), 9, 14)] },
  ];
  const instalados = mods.slice(0, 12).map((m) => ({
    archivo: `${m.slug}.jar`, activo: true, tam: 9e5,
    ficha: { id: m.slug, nombre: m.title, version: '1.21.1', loaders: ['fabric'], mc: '1.21.1', pide: [] as { id: string; version: string }[], da: [] as string[], trae: [] as { id: string; version: string }[], choca: [] as { id: string; version: string }[] },
    origen: { proyecto: m.project_id, version: m.project_id, numero: '', fijo: false },
  }));
  const pieza = (tipo: string, nombre: string, detalle: string, tam: number, hace = 0) => ({ tipo, ruta: nombre, nombre, detalle, tam, jugado: hace ? ahora - hace * DIA : 0 });
  const propuestas = [
    {
      nombre: n('Fabric 1.21.1 con amigos', 'Fabric 1.21.1 with friends'), mc: '1.21.1', loader: 'fabric', loader_version: '', de: 'prism',
      piezas: [
        pieza('mundo', n('La casa del lago', 'The lake house'), '128', 4.1e8, 0.1), pieza('mundo', n('Isla sin árboles', 'Treeless island'), '31', 9.6e7, 2), pieza('mundo', n('Granja de hierro', 'Iron farm'), '12', 5.2e7, 6), pieza('mundo', n('Prueba de redstone', 'Redstone test'), '3', 1.8e7, 40),
        ...mods.slice(0, 12).map((m) => pieza('mod', m.title, '1.21.1', 9e5)), pieza('servidor', n('Server del barrio', 'Neighbourhood server'), 'mc.example.com', 0), pieza('ajustes', '', '', 4e3),
      ],
    },
    { nombre: n('Survival', 'Survival'), mc: '26.4.1', loader: 'vanilla', loader_version: '', de: 'oficial', piezas: [pieza('mundo', n('Montaña nevada', 'Snowy peak'), '402', 7.3e8, 3), pieza('capturas', '', '48', 1.1e8)] },
  ];
  return { perfiles, instalados, propuestas, cuenta: { uuid: '0', nombre: 'Fabri', activa: true, skins: [], capas: [] } };
}
