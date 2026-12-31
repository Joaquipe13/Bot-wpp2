import { borrarMensaje, editarMensaje, guardarMensaje, guardarReaccion, type MensajeNuevo, type Quien, type TipoMensaje } from '@top/core';
import { normalizeMessageContent, proto, WAMessageStubType, type WAMessage, type WAMessageUpdate } from '@whiskeysockets/baileys';
import { db } from '../db';
import { copiarSiEntra } from './copias';
import { autorDe, esGrupo, quienEs, telefonoDe, textoDe } from './mensaje';

/** De lo que manda WhatsApp a lo que guarda la base para las estadísticas. Nunca contesta nada. */

const { AssociationType } = proto.MessageAssociation;
/** Con una foto en HD llega también la común, y con una con movimiento, el video: es un solo mensaje. */
const REPETIDOS = [AssociationType.HD_IMAGE_DUAL_UPLOAD, AssociationType.HD_VIDEO_DUAL_UPLOAD, AssociationType.MOTION_PHOTO];

type Adentro = proto.IMessage;
interface Medio {
	tipo: TipoMensaje;
	fileSha256?: Uint8Array | null;
	nombre?: string | null;
	segundos?: number | null;
	contextInfo?: proto.IContextInfo | null;
}

/** null si no es algo que mandó una persona: un cambio de clave, un voto, una reacción. */
function medioDe(m: Adentro): Medio | null {
	const sticker = m.stickerMessage ?? m.lottieStickerMessage?.message?.stickerMessage;
	if (sticker) return { tipo: 'sticker', fileSha256: sticker.fileSha256, contextInfo: sticker.contextInfo };
	if (m.imageMessage) return { tipo: 'foto', fileSha256: m.imageMessage.fileSha256, contextInfo: m.imageMessage.contextInfo };
	const video = m.videoMessage ?? m.ptvMessage;
	if (video) return { tipo: video.gifPlayback ? 'gif' : 'video', fileSha256: video.fileSha256, segundos: video.seconds, contextInfo: video.contextInfo };
	if (m.audioMessage) return { tipo: 'audio', fileSha256: m.audioMessage.fileSha256, segundos: m.audioMessage.seconds, contextInfo: m.audioMessage.contextInfo };
	if (m.documentMessage) return { tipo: 'archivo', fileSha256: m.documentMessage.fileSha256, nombre: m.documentMessage.fileName, contextInfo: m.documentMessage.contextInfo };
	if (m.conversation || m.extendedTextMessage) return { tipo: 'texto', contextInfo: m.extendedTextMessage?.contextInfo };
	const encuesta = m.pollCreationMessage ?? m.pollCreationMessageV2 ?? m.pollCreationMessageV3 ?? m.pollCreationMessageV5 ?? m.pollCreationMessageV6;
	if (encuesta || m.pollCreationMessageV4) return { tipo: 'encuesta', contextInfo: encuesta?.contextInfo };
	const otro = m.locationMessage ?? m.liveLocationMessage ?? m.contactMessage ?? m.contactsArrayMessage ?? m.eventMessage;
	return otro ? { tipo: 'otro', contextInfo: otro.contextInfo } : null;
}

export function leerMensaje(recibido: WAMessage): MensajeNuevo | null {
	const { key, message } = recibido;
	const adentro = normalizeMessageContent(message);
	if (!key.id || !key.remoteJid || !esGrupo(key.remoteJid) || key.fromMe || !adentro) return null;
	const asociado = (adentro.messageContextInfo ?? message?.messageContextInfo)?.messageAssociation?.associationType;
	if (asociado && REPETIDOS.includes(asociado)) return null;
	const medio = medioDe(adentro);
	if (!medio) return null;
	const { tipo, fileSha256, nombre, segundos, contextInfo } = medio;
	return {
		waId: key.id,
		grupo: key.remoteJid,
		autor: { jid: autorDe(key), telefono: telefonoDe(key), apodo: recibido.pushName },
		momento: Number(recibido.messageTimestamp) || Math.floor(Date.now() / 1000),
		tipo,
		texto: textoDe({ message: adentro }) || adentro.documentMessage?.caption?.trim() || null,
		archivo: fileSha256?.length ? { huella: Buffer.from(fileSha256), nombre: nombre ?? null } : null,
		segundos: segundos ?? null,
		// Sin mensaje citado es una respuesta a otra cosa, como un estado.
		respondeA: contextInfo?.quotedMessage && contextInfo.participant ? quienEs(contextInfo.participant) : null,
		menciona: (contextInfo?.mentionedJid ?? []).filter(Boolean).map(quienEs),
		reenviado: contextInfo?.isForwarded === true,
	};
}

/** Un error acá no puede frenar al bot: se pierde ese mensaje de la cuenta y nada más. */
function sinFrenar(que: string, hacer: () => void): void {
	try {
		hacer();
	} catch (error) {
		console.error(`⚠️ No se pudo ${que} para las estadísticas:`, error);
	}
}

export const anotarMensaje = (recibido: WAMessage): void =>
	sinFrenar('guardar un mensaje', () => {
		const mensaje = leerMensaje(recibido);
		if (!mensaje) return;
		if (guardarMensaje(db, mensaje) && mensaje.archivo) void copiarSiEntra(normalizeMessageContent(recibido.message)!, mensaje.tipo, mensaje.archivo.huella);
		// Al volver de un corte llega todo junto: las reacciones y la edición vienen pegadas al mensaje, sin aviso aparte.
		if (recibido.message?.editedMessage) editarMensaje(db, mensaje.waId, mensaje.texto);
		for (const { key, text } of recibido.reactions ?? []) {
			if (key && !key.fromMe) guardarReaccion(db, mensaje.waId, quienEs(key.participant || key.remoteJid), text || null);
		}
	});

/** Alguien editó o borró un mensaje suyo. Los demás cambios, como que llegó o se leyó, se ignoran. */
export const anotarCambio = ({ key, update }: WAMessageUpdate): void =>
	sinFrenar('anotar un cambio', () => {
		if (!key.id || key.fromMe) return;
		if (update.messageStubType === WAMessageStubType.REVOKE) return borrarMensaje(db, key.id);
		const editado = update.message?.editedMessage?.message;
		if (editado) editarMensaje(db, key.id, textoDe({ message: normalizeMessageContent(editado) }) || null);
	});

export const anotarReaccionDelChat = (mensajeId: string, autor: Quien, emoji: string | null): void =>
	sinFrenar('anotar una reacción', () => guardarReaccion(db, mensajeId, autor, emoji));
