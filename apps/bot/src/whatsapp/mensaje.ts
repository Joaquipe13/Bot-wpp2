import type { proto, WAMessage, WAMessageKey } from '@whiskeysockets/baileys';

/** "549…:12@s.whatsapp.net" → "549…". Así se guarda cada persona en la base. */
export const soloId = (jid?: string | null): string => (jid || '').split(':')[0]!.split('@')[0]!;

/** El id que manda WhatsApp puede ser el número o el otro (LID). */
export const quienEs = (jid?: string | null) => ({ jid: soloId(jid), telefono: jid?.endsWith('@s.whatsapp.net') ? soloId(jid) : null });

/** Un grupo o un chat con alguien. Los estados y los canales también llegan como mensajes, y no se contestan. */
export const esConversacion = (chat?: string | null): chat is string => /@(g\.us|lid|s\.whatsapp\.net)$/.test(chat ?? '');

/** Con los mensajes temporales activados, lo que escriben viene adentro de otro mensaje. */
export const abrirSobre = (mensaje: WAMessage): WAMessage => {
	const adentro = mensaje.message?.ephemeralMessage?.message;
	return adentro ? { ...mensaje, message: adentro } : mensaje;
};

export const esGrupo = (chat: string): boolean => chat.endsWith('@g.us');

export const textoDe = ({ message }: Pick<WAMessage, 'message'>): string =>
	(
		message?.conversation ||
		message?.extendedTextMessage?.text ||
		message?.imageMessage?.caption ||
		message?.videoMessage?.caption ||
		''
	).trim();

export const autorDe = (key: WAMessageKey): string => soloId(key.participant || key.remoteJid);

/** El id de WhatsApp puede no ser el teléfono (LID); en ese caso el número viene aparte. */
export function telefonoDe(key: WAMessageKey): string | null {
	const jid = [key.participantAlt, key.participant, key.remoteJidAlt, key.remoteJid].find((j) => j?.endsWith('@s.whatsapp.net'));
	return jid ? soloId(jid) : null;
}

export interface Citado {
	mensaje: proto.IMessage;
	/** Quién lo había mandado. */
	autor: string;
}

export function citadoDe({ message }: Pick<WAMessage, 'message'>): Citado | null {
	const contexto = message?.extendedTextMessage?.contextInfo;
	return contexto?.quotedMessage ? { mensaje: contexto.quotedMessage, autor: soloId(contexto.participant) } : null;
}

export const mencionadoEn = ({ message }: Pick<WAMessage, 'message'>): string | null =>
	soloId(message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0]) || null;
