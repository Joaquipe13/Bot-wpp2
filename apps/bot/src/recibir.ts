import {
	banearHasta, buscarUsuario, ErrorDeNegocio, esOwner, estaBaneado, juntadaDelMensaje, leerConfig, leerReaccion, LimiteComandos, normalizar, puedeEnChat,
	registrarUso, tieneNombre, type Usuario,
} from '@top/core';
import type { AnyMessageContent, WAMessage } from '@whiskeysockets/baileys';
import { buscarComando, exigirComando, responderOtraCosa } from './comandos';
import { Pedido, type Respuesta } from './comandos/comando';
import { anotarReaccion } from './comandos/juntadas';
import { cargarTop, esTopDelDia } from './comandos/top';
import { db } from './db';
import { nombreDe, usuarioOCrear } from './personas';
import type { Emisor } from './whatsapp/emisor';
import { abrirSobre, autorDe, citadoDe, esConversacion, mencionadoEn, soloId, telefonoDe, textoDe } from './whatsapp/mensaje';

/**
 * El camino de cada mensaje: si es para el bot, si esa persona puede hablarle, si no se está
 * pasando, qué comando es y qué se contesta. Los comandos no mandan nada: devuelven la respuesta.
 */

const limite = new LimiteComandos();

/** Banea si se pasó del límite de comandos. Devuelve el aviso, que se manda una sola vez. */
function controlarAbuso(jid: string, usuario: Usuario | null): string | null {
	const { limiteComandos, ventanaMinutos, baneoMinutos } = leerConfig(db);
	if (usuario && esOwner(usuario)) return null;
	if (!limite.registrar(jid, limiteComandos, ventanaMinutos * 60_000)) return null;
	banearHasta(db, usuarioOCrear(jid).id, new Date(Date.now() + baneoMinutos * 60_000));
	return `🚫 Mandaste demasiados comandos. Quedás baneado por ${baneoMinutos} minutos y hasta entonces no te voy a responder.`;
}

function contenidoDe(respuesta: Respuesta): AnyMessageContent {
	if (typeof respuesta === 'string') return { text: respuesta };
	if ('texto' in respuesta) return { text: respuesta.texto };
	if ('audio' in respuesta) return { audio: respuesta.audio, mimetype: 'audio/ogg; codecs=opus', ptt: true };
	if ('imagen' in respuesta) return { image: respuesta.imagen, mimetype: respuesta.mimetype };
	const { webp, animado, sonido } = respuesta.sticker;
	return { sticker: webp, isAnimated: animado, width: 512, height: 512, sound: sonido } as AnyMessageContent;
}

/** Los errores de negocio están escritos para que los lea la persona; de los demás solo queda el log. */
function explicar(error: unknown, texto: string): string {
	if (error instanceof ErrorDeNegocio) return `❌ ${error.message}`;
	console.error('💥 Error al procesar un mensaje:', error, '\nMensaje:', texto);
	return '❌ Se rompió algo de mi lado. Probá de nuevo en un rato.';
}

/** `yo`: los ids del bot, para saber si le están respondiendo a un mensaje suyo. */
export async function recibir(recibido: WAMessage, yo: Array<string | null | undefined>, emisor: Emisor): Promise<void> {
	const mensaje = abrirSobre(recibido);
	const chat = mensaje.key.remoteJid;
	if (!esConversacion(chat)) return;
	const texto = textoDe(mensaje);
	const esTop = esTopDelDia(normalizar(texto.split('\n')[0] ?? ''));
	if (!esTop && !texto.startsWith('/')) return;

	const jid = autorDe(mensaje.key);
	const usuario = buscarUsuario(db, { jid });
	// A los baneados y desactivados no se les responde nada.
	if (usuario && (estaBaneado(usuario) || usuario.estado === 'inactivo')) return;
	const palabra = texto.slice(1).split(/\s+/)[0]!.toLowerCase();
	const comando = esTop ? undefined : buscarComando(palabra);
	if (usuario?.estado !== 'activo' && !comando?.sinUsuario && leerConfig(db).soloRegistrados) return;

	const responder = async (respuesta: Respuesta) => {
		try {
			const id = await emisor.mandar('respuesta', chat, contenidoDe(respuesta), { quoted: mensaje });
			if (id && typeof respuesta === 'object' && 'texto' in respuesta) respuesta.alMandar?.(id);
		} catch (error) {
			console.error('⚠️ No se pudo mandar la respuesta (conexión inestable):', error);
		}
	};
	const aviso = controlarAbuso(jid, usuario);
	if (aviso) return responder(aviso);

	const citado = citadoDe(mensaje);
	const pedido = new Pedido({
		jid,
		telefono: telefonoDe(mensaje.key),
		apodo: mensaje.pushName ?? null,
		usuario,
		chat,
		texto,
		mencionado: mencionadoEn(mensaje),
		mensaje: mensaje.message!,
		citado,
		citadoDelBot: citado !== null && yo.some((id) => soloId(id) !== '' && soloId(id) === citado.autor),
	});
	let respuesta: Respuesta;
	try {
		if (esTop) respuesta = cargarTop(pedido);
		else if (comando) {
			exigirComando(pedido, comando);
			respuesta = await comando.ejecutar(pedido);
			registrarUso(db, jid, chat, comando.nombre);
		} else respuesta = await responderOtraCosa(pedido, palabra);
		console.log(`${new Date().toTimeString().slice(0, 5)} ${usuario ? nombreDe(usuario) : 'sin usuario'}: ${esTop ? 'top del día' : `/${palabra}`}`);
	} catch (error) {
		respuesta = explicar(error, texto);
	}
	await responder(respuesta);
	if (typeof respuesta === 'string' || !('texto' in respuesta) || !respuesta.despues) return;
	const otro = await respuesta.despues();
	if (otro) await responder(otro);
}

/** 👍 o 👎 a la invitación de una juntada. Lo demás se ignora, y nunca se contesta. */
export function recibirReaccion(mensajeId: string, jid: string, emoji: string | null): void {
	const juntadaId = juntadaDelMensaje(db, mensajeId);
	const respuesta = leerReaccion(emoji);
	if (juntadaId === null || respuesta === undefined) return;
	const usuario = buscarUsuario(db, { jid });
	if (usuario?.estado !== 'activo' || estaBaneado(usuario) || !tieneNombre(usuario) || !puedeEnChat(db, usuario, 'chat:juntada.responder')) return;
	try {
		anotarReaccion(usuario, juntadaId, respuesta);
	} catch (error) {
		if (!(error instanceof ErrorDeNegocio)) console.error('💥 Error al anotar una reacción:', error);
	}
}
