import { chisteAlAzar, crearSugerencia, ErrorDeNegocio, guardarChiste, listarSugerencias } from '@top/core';
import { biblioteca } from '../biblioteca';
import { db } from '../db';
import { WEB } from '../entorno';
import { imagenASticker, videoASticker, type Sticker } from '../sticker';
import type { Comando, Pedido, Respuesta } from './comando';
import { crearCarpeta, descargar, guardarMedio, renombrarMedio } from './medios';
import { nuevoTopero } from './moderacion';

const MAX_ORIGEN = 30 * 1024 * 1024;

/** De la foto o el video que trae el /s, o del que está respondiendo. */
async function hacerSticker({ datos }: Pedido): Promise<Respuesta> {
	const { mensaje, citado } = datos;
	const origen = mensaje.imageMessage || mensaje.videoMessage ? mensaje : citado?.mensaje;
	const media = origen?.imageMessage || origen?.videoMessage;
	if (!media) throw new ErrorDeNegocio('Respondé a una foto o un video con /s, o mandalo con /s como texto.');
	if (media.viewOnce) throw new ErrorDeNegocio('No se pueden hacer stickers de fotos o videos de una sola vez.');
	const esVideo = !origen?.imageMessage;
	const contenido = Number(media.fileLength || 0) > MAX_ORIGEN ? null : await descargar(media, esVideo ? 'video' : 'image', MAX_ORIGEN);
	if (!contenido) throw new ErrorDeNegocio('Ese archivo es muy pesado para hacer un sticker (máximo 30 MB).');

	let sticker: Sticker;
	try {
		sticker = esVideo ? await videoASticker(contenido) : await imagenASticker(contenido, media.mimetype);
	} catch (error) {
		console.error('❌ Falló la conversión a sticker:', error);
		throw new ErrorDeNegocio('No pude convertir eso en sticker. Probá con otra foto o un video más corto.');
	}
	// No se espera: el sticker sale enseguida y una falla de Drive no lo frena.
	void biblioteca.archivarSticker(sticker);
	return { sticker };
}

/** Solo las abiertas: las aceptadas y rechazadas quedan en la web. */
function verSugerencias(): string {
	const abiertas = listarSugerencias(db).filter((s) => s.estado === 'pendiente');
	if (!abiertas.length) return '📭 No hay sugerencias abiertas.';
	const lista = abiertas.map((s) => {
		const [, mes, dia] = s.creadaEn.slice(0, 10).split('-');
		const respuesta = s.respuesta ? `\n↪ ${s.respondidaPor}: ${s.respuesta}` : '';
		return `#${s.id} — ${s.autor ?? 'Anónima'} (${dia}/${mes}):\n${s.texto}${respuesta}`;
	});
	return [`📋 Sugerencias abiertas (${abiertas.length}):`, ...lista, ...(WEB ? [`Para responderlas: ${WEB}/sugerencias/recibidas`] : [])].join('\n\n');
}

export const varios: Comando[] = [
	{
		nombre: 'ping',
		permisos: ['chat:ping.usar'],
		ayuda: '/ping — revisa si el bot está vivo.',
		ejecutar: () => '🏓 Pong!',
	},
	{
		nombre: 'repo',
		permisos: ['chat:repo.usar'],
		ayuda: '/repo — muestra el link al repositorio del bot y cómo contribuir.',
		ejecutar: () =>
			'🤖 ¿Querés meterle mano al bot? Acá está todo el código:\nhttps://github.com/Joaquipe13/Bot-wpp2\n\n' +
			'Cualquier mejora, audio nuevo, o idea rara que se te ocurra — abrí un PR y lo charlamos.\n\n' +
			'¿Preferís no meterte con GitHub? Mandá tu idea con /sugerir [tu sugerencia] y listo.',
	},
	{
		nombre: 'sticker',
		alias: 's',
		permisos: ['chat:sticker.usar'],
		ayuda: '/s — respondiendo una foto o un video (o como texto al mandarlo), lo convierte en sticker.\nLos videos se cortan a los 6 segundos y conservan el sonido.',
		ejecutar: hacerSticker,
	},
	{
		nombre: 'chiste',
		permisos: ['chat:chiste.usar'],
		ayuda: '/chiste — manda un chiste al azar.\n/guardar chiste [texto] — agrega un chiste nuevo.',
		ejecutar: () => chisteAlAzar(db) ?? 'No hay chistes guardados todavía. Usá /guardar chiste <texto> para agregar uno.',
	},
	{
		nombre: 'guardar',
		alias: 'g',
		permisos: ['chat:guardar.audio', 'chat:guardar.imagen', 'chat:guardar.chiste'],
		ayuda:
			'/guardar [carpeta] [nombre] — respondiendo un audio, lo guarda.\n' +
			'/guardar [carpeta] [nombre] — respondiendo una imagen, la guarda (nombre opcional).\n' +
			'/guardar chiste [texto] — guarda un chiste nuevo.',
		ejecutar(pedido: Pedido) {
			if (pedido.args[0] !== 'chiste') return guardarMedio(pedido, this.ayuda);
			pedido.exigir('chat:guardar.chiste');
			const texto = pedido.sinPalabras(2);
			if (!texto) throw new ErrorDeNegocio('Escribí el chiste. Uso: /guardar chiste <texto>');
			guardarChiste(db, pedido.datos.usuario?.id ?? null, texto);
			return '✅ Chiste guardado.';
		},
	},
	{
		nombre: 'editar',
		alias: 'e',
		permisos: ['chat:editar.audio', 'chat:editar.imagen'],
		ayuda:
			'/editar audio [carpeta] [nombre_viejo] [nombre_nuevo] — renombra un audio.\n' +
			'/editar imagen [carpeta] [nombre_viejo] [nombre_nuevo] — renombra una imagen.',
		ejecutar(pedido: Pedido) {
			const [tipo, ...resto] = pedido.args;
			if (tipo !== 'audio' && tipo !== 'imagen') throw new ErrorDeNegocio(`Uso:\n${this.ayuda}`);
			pedido.exigir(`chat:editar.${tipo}`);
			return renombrarMedio(tipo, resto);
		},
	},
	{
		nombre: 'crear',
		alias: 'c',
		permisos: ['chat:crear.audio', 'chat:crear.imagen', 'chat:crear.topero'],
		ayuda:
			'/crear audio [nombre_carpeta] — crea una carpeta de audios.\n' +
			'/crear imagen [nombre_carpeta] — crea una carpeta de imágenes.\n' +
			'/crear topero [nombre] [@contacto opcional] — crea un topero, opcionalmente vinculado a un número.',
		ejecutar(pedido: Pedido) {
			const [tipo, nombre] = pedido.args;
			if (tipo !== 'audio' && tipo !== 'imagen' && tipo !== 'topero') throw new ErrorDeNegocio(`Uso:\n${this.ayuda}`);
			pedido.exigir(`chat:crear.${tipo}`);
			return tipo === 'topero' ? nuevoTopero(nombre, pedido.datos.mencionado) : crearCarpeta(tipo, nombre);
		},
	},
	{
		nombre: 'sugerir',
		permisos: ['chat:sugerir.usar'],
		ayuda: '/sugerir [sugerencia] — mandá una idea o sugerencia. La respuesta se ve en la web, en Sugerencias.',
		ejecutar(pedido: Pedido) {
			const texto = pedido.sinPalabras(1);
			if (!texto) throw new ErrorDeNegocio('Escribí la sugerencia. Uso: /sugerir [tu sugerencia]');
			crearSugerencia(db, pedido.datos.jid, texto, { telefono: pedido.datos.telefono });
			return `✅ Gracias, tu sugerencia quedó guardada.${WEB ? ` La respuesta la vas a ver en ${WEB}/sugerencias` : ''}`;
		},
	},
	{
		nombre: 'sugerencias',
		permisos: ['chat:sugerencias.usar'],
		ayuda: '/sugerencias — lista las sugerencias abiertas, de WhatsApp y de la web. Se responden desde la web.',
		ejecutar: verSugerencias,
	},
];
