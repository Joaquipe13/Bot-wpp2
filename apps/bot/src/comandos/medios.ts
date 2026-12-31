import { ErrorDeNegocio, nombreParaComando, type Archivo, type Carpeta } from '@top/core';
import { downloadContentFromMessage, type proto } from '@whiskeysockets/baileys';
import path from 'path';
import { biblioteca } from '../biblioteca';
import type { Comando, Pedido, Respuesta } from './comando';

/** Audios e imágenes: se piden, guardan, renombran y listan igual, cambian los textos. */
const TIPOS = {
	audio: { raiz: 'audios', icono: '🎵', el: 'El audio', un: 'un audio', plural: 'audios', de: 'de audio' },
	imagen: { raiz: 'memes', icono: '🖼️', el: 'La imagen', un: 'una imagen', plural: 'imágenes', de: 'de imágenes' },
} as const;
type Tipo = keyof typeof TIPOS;

const MIMETYPES: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };

const sinExtension = ({ nombre }: Archivo) => path.parse(nombre).name;
const alAzar = <T>(lista: T[]): T => lista[Math.floor(Math.random() * lista.length)]!;
const nombres = (carpetas: Carpeta[]) => carpetas.map((c) => c.nombre).join(', ');

const carpetasDe = async (tipo: Tipo): Promise<Carpeta[]> => (await biblioteca.listar())[TIPOS[tipo].raiz];

/** La carpeta pedida o, si no existe, un error que lista las que hay. */
async function buscarCarpeta(tipo: Tipo, nombre?: string): Promise<Carpeta> {
	const carpetas = await carpetasDe(tipo);
	const carpeta = carpetas.find((c) => c.nombre === nombre);
	if (carpeta) return carpeta;
	if (!carpetas.length) throw new ErrorDeNegocio(`Todavía no hay carpetas ${TIPOS[tipo].de}. Creá una con /crear ${tipo} [nombre_carpeta].`);
	throw new ErrorDeNegocio(`${nombre ? `La carpeta ${TIPOS[tipo].de} "${nombre}" no existe` : 'Falta la carpeta'}. Carpetas disponibles: ${nombres(carpetas)}`);
}

async function elegir(tipo: Tipo, [nombreCarpeta, nombre]: string[]): Promise<Archivo> {
	const { el, plural } = TIPOS[tipo];
	const archivos = nombreCarpeta ? (await buscarCarpeta(tipo, nombreCarpeta)).archivos : null;
	// Sin carpeta se elige primero la carpeta: si no, las que tienen más archivos taparían al resto.
	const conAlgo = archivos ? [] : (await carpetasDe(tipo)).filter((c) => c.archivos.length);
	const opciones = archivos ?? (conAlgo.length ? alAzar(conAlgo).archivos : []);
	if (!opciones.length) throw new ErrorDeNegocio(`No hay ${plural} ${nombreCarpeta ? `en "${nombreCarpeta}"` : 'guardados'} todavía.`);
	if (!nombre) return alAzar(opciones);
	const pedido = opciones.find((a) => sinExtension(a) === nombre);
	if (!pedido) throw new ErrorDeNegocio(`${el} "${nombre}" no existe en "${nombreCarpeta}". Usá /help ${tipo} ${nombreCarpeta} para ver ${tipo === 'audio' ? 'los' : 'las'} disponibles.`);
	return pedido;
}

/** Para /help audio [carpeta] y /help imagen [carpeta]. */
export async function listarMedios(tipo: Tipo, carpeta?: string): Promise<string> {
	const { icono, de, plural } = TIPOS[tipo];
	if (!carpeta) return `${icono} Carpetas ${de} disponibles: ${nombres(await carpetasDe(tipo))}\n\nUsá /help ${tipo} [carpeta] para ver ${tipo === 'audio' ? 'los' : 'las'} ${plural} de una carpeta.`;
	const { archivos } = await buscarCarpeta(tipo, carpeta);
	if (!archivos.length) return `📉 La carpeta "${carpeta}" no tiene ${plural} todavía.`;
	return `${icono} ${plural.charAt(0).toUpperCase()}${plural.slice(1)} en "${carpeta}":\n${archivos.map(sinExtension).join('\n')}`;
}

/** La foto que trae el mensaje o la que está respondiendo. */
export const fotoDe = ({ datos }: Pedido) => datos.mensaje.imageMessage ?? datos.citado?.mensaje.imageMessage ?? null;

/** Corta si pesa más de `maximo`: el tamaño declarado lo pone quien manda el mensaje. */
export async function descargar(media: Parameters<typeof downloadContentFromMessage>[0], tipo: 'audio' | 'image' | 'sticker' | 'video', maximo: number): Promise<Buffer | null> {
	const partes: Buffer[] = [];
	let total = 0;
	for await (const parte of await downloadContentFromMessage(media, tipo)) {
		total += (parte as Buffer).length;
		if (total > maximo) return null;
		partes.push(parte as Buffer);
	}
	return Buffer.concat(partes);
}

const MAXIMO = 16 * 1024 * 1024;
const extensionDe = (mimetype?: string | null) => (mimetype?.includes('png') ? '.png' : mimetype?.includes('webp') ? '.webp' : '.jpg');

/** "imagen4", el número que sigue. */
function nombreLibre(archivos: Archivo[]): string {
	const numeros = archivos.map(({ nombre }) => Number(/^imagen(\d+)\./.exec(nombre)?.[1] ?? 0));
	return `imagen${Math.max(0, ...numeros) + 1}`;
}

/** Guarda el audio o la imagen que se está respondiendo. */
export async function guardarMedio(pedido: Pedido, ayuda: string): Promise<string> {
	const { args, datos } = pedido;
	const { audioMessage, imageMessage }: proto.IMessage = datos.citado?.mensaje ?? {};
	const media = imageMessage ?? audioMessage;
	if (!media) throw new ErrorDeNegocio(`Tenés que responder a un audio o una imagen para guardarlo (o usar /guardar chiste [texto]).\n\n${ayuda}`);
	if (datos.citadoDelBot) throw new ErrorDeNegocio('Solo se pueden guardar audios o imágenes que mandó alguien del grupo, no los que mandó el bot.');
	const tipo: Tipo = imageMessage ? 'imagen' : 'audio';
	pedido.exigir(`chat:guardar.${tipo}`);

	const carpeta = await buscarCarpeta(tipo, args[0]);
	const nombre = nombreParaComando(args[1] ?? '') || (tipo === 'imagen' ? nombreLibre(carpeta.archivos) : '');
	if (!nombre) throw new ErrorDeNegocio('Falta el nombre del audio. Uso: /guardar [carpeta] [nombre]');
	if (tipo === 'audio' && !media.mimetype?.includes('ogg')) throw new ErrorDeNegocio('Solo se pueden guardar notas de voz (formato ogg).');

	const archivo = `${nombre}${tipo === 'audio' ? '.ogg' : extensionDe(media.mimetype)}`;
	if (carpeta.archivos.some((a) => sinExtension(a) === nombre)) throw new ErrorDeNegocio(`Ya existe "${nombre}" en "${carpeta.nombre}". Elegí otro nombre.`);
	const contenido = await descargar(media, tipo === 'audio' ? 'audio' : 'image', MAXIMO);
	if (!contenido) throw new ErrorDeNegocio('Ese archivo es muy pesado (máximo 16 MB).');
	await biblioteca.guardar(`${carpeta.ruta}/${archivo}`, contenido, tipo === 'audio' ? 'audio/ogg' : media.mimetype || 'image/jpeg');
	return `✅ ${tipo === 'audio' ? 'Audio guardado' : 'Imagen guardada'} en "${carpeta.nombre}" como ${archivo}.`;
}

export async function renombrarMedio(tipo: Tipo, [nombreCarpeta, nombreViejo = '', nombreNuevo = '']: string[]): Promise<string> {
	const viejo = nombreParaComando(nombreViejo);
	const nuevo = nombreParaComando(nombreNuevo);
	if (!viejo || !nuevo) throw new ErrorDeNegocio(`Uso: /editar ${tipo} [carpeta] [nombre_viejo] [nombre_nuevo]`);
	const carpeta = await buscarCarpeta(tipo, nombreCarpeta);
	const archivo = carpeta.archivos.find((a) => sinExtension(a) === viejo);
	if (!archivo) throw new ErrorDeNegocio(`No existe ${TIPOS[tipo].un} "${viejo}" en "${carpeta.nombre}". Usá /help ${tipo} ${carpeta.nombre} para ver qué hay.`);
	if (carpeta.archivos.some((a) => sinExtension(a) === nuevo)) throw new ErrorDeNegocio(`Ya existe "${nuevo}" en "${carpeta.nombre}". Elegí otro nombre.`);
	await biblioteca.mover(archivo.ruta, `${carpeta.ruta}/${nuevo}${path.extname(archivo.nombre)}`);
	return `✅ ${tipo === 'audio' ? 'Audio renombrado' : 'Imagen renombrada'}: "${viejo}" → "${nuevo}" en "${carpeta.nombre}".`;
}

export async function crearCarpeta(tipo: Tipo, texto = ''): Promise<string> {
	const nombre = nombreParaComando(texto);
	if (!nombre) throw new ErrorDeNegocio(`Uso: /crear ${tipo} [nombre_carpeta]`);
	await biblioteca.crearCarpeta(`${TIPOS[tipo].raiz}/${nombre}`);
	return `✅ Carpeta "${nombre}" creada. Ya podés guardar ${TIPOS[tipo].plural} ahí respondiendo ${TIPOS[tipo].un} con /guardar ${nombre} [nombre].`;
}

const ayudaDe = (tipo: Tipo) =>
	`/${tipo} [carpeta] [nombre] — manda ${TIPOS[tipo].un}.\nSin nada: al azar. Con carpeta: al azar de esa carpeta. Con carpeta y nombre: ese puntual.\nUsá /help ${tipo} para ver las carpetas.`;

export const medios: Comando[] = [
	{
		nombre: 'audio',
		alias: 'a',
		permisos: ['chat:audio.usar'],
		ayuda: ayudaDe('audio'),
		ejecutar: async ({ args }): Promise<Respuesta> => ({ audio: await biblioteca.leer((await elegir('audio', args)).ruta) }),
	},
	{
		nombre: 'imagen',
		alias: 'i',
		permisos: ['chat:imagen.usar'],
		ayuda: ayudaDe('imagen'),
		ejecutar: async ({ args }): Promise<Respuesta> => {
			const { ruta } = await elegir('imagen', args);
			return { imagen: await biblioteca.leer(ruta), mimetype: MIMETYPES[path.extname(ruta)]! };
		},
	},
];
