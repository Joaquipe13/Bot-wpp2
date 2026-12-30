import { buscarUsuario, contestar, esOwner, fechaDe, hayIa, leerConfig, puede, relatarTop, respuestasDeIa } from '@top/core';
import type { Pedido, Respuesta } from './comandos/comando';
import { db } from './db';
import { nombreDe } from './personas';
import { textoDe } from './whatsapp/mensaje';

/** Cuándo usa el bot la inteligencia artificial. Qué dice y con qué datos está en packages/core/src/ia. */

/** Una sola palabra corta suele ser un comando mal escrito, y ya hay un mensaje para eso. */
const parecePregunta = (texto: string): boolean => {
	const palabras = texto.match(/\p{L}+/gu) ?? [];
	return palabras.length > 1 || palabras.join('').length > 10 || (palabras.length === 1 && texto.includes('?'));
};

/** Si a esa persona se le contestan preguntas. */
export const contestaPreguntas = (pedido: Pedido): boolean => pedido.puede('chat:pregunta.usar') && leerConfig(db).iaPreguntas && hayIa(db);

export const esPregunta = (pedido: Pedido): boolean => parecePregunta(pedido.datos.texto) && contestaPreguntas(pedido);

/** WhatsApp escribe las menciones con el número: a la IA le llega el nombre. */
const sinNumeros = (texto: string): string =>
	texto.replace(/@(\d{5,})/g, (_, jid: string) => {
		const usuario = buscarUsuario(db, { jid });
		return usuario ? nombreDe(usuario) : 'alguien';
	});

/** Null si lo que escribió no es una pregunta. */
export async function responderPregunta(pedido: Pedido, comandos: string): Promise<Respuesta | null> {
	const { jid, usuario, texto, citado } = pedido.datos;
	const { iaPorPersona } = leerConfig(db);
	if (!(usuario && esOwner(usuario)) && respuestasDeIa(db, jid) >= iaPorPersona) {
		return `Ya te contesté ${iaPorPersona} preguntas en un día. Mañana seguimos.`;
	}
	const ahora = new Date();
	const respuesta = await contestar(
		db,
		{
			texto: sinNumeros(texto.slice(1).trim()),
			nombre: usuario && nombreDe(usuario),
			quien: jid,
			citado: citado ? sinNumeros(textoDe({ message: citado.mensaje })) : '',
			comandos,
			ve: { top: pedido.puede('chat:top.usar'), finales: !!usuario && puede(db, usuario, 'web:finales.ver') },
			hora: ahora.toTimeString().slice(0, 5),
		},
		fechaDe(ahora)
	);
	if (respuesta === 'no-entiende') return null;
	return respuesta ?? 'Ahora no te puedo contestar. Probá de nuevo en un rato.';
}

/** El mensaje que sigue a la tabla cuando alguien carga un top. */
export const relato = async (fecha: string): Promise<string | null> => (leerConfig(db).iaRelato ? relatarTop(db, fecha, fechaDe(new Date())) : null);
