import { proto, downloadContentFromMessage } from '@whiskeysockets/baileys';
import { biblioteca } from '../drive/media';
import { imagenASticker, Sticker, videoASticker } from '../utils/ffmpeg';

const MAX_ORIGEN = 30 * 1024 * 1024;
const USO = '❌ Respondé a una foto o un video con /s, o mandalo con /s como texto.';

/** `propio` es el mensaje que trae el /s; `citado`, el mensaje al que responde. */
export async function stickerCommand(
	propio?: proto.IMessage | null,
	citado?: proto.IMessage | null
): Promise<Sticker> {
	const origen = propio?.imageMessage || propio?.videoMessage ? propio : citado;
	const media = origen?.imageMessage || origen?.videoMessage;
	if (!media) throw new Error(USO);
	if (media.viewOnce) {
		throw new Error('❌ No se pueden hacer stickers de fotos o videos de una sola vez.');
	}
	const muyGrande = new Error('❌ Ese archivo es muy pesado para hacer un sticker (máximo 30 MB).');
	if (Number(media.fileLength || 0) > MAX_ORIGEN) throw muyGrande;

	const esVideo = !origen?.imageMessage;
	const chunks: Buffer[] = [];
	let total = 0;
	for await (const chunk of await downloadContentFromMessage(media, esVideo ? 'video' : 'image')) {
		// El tamaño declarado lo pone quien manda el mensaje: se controla también el real.
		total += (chunk as Buffer).length;
		if (total > MAX_ORIGEN) throw muyGrande;
		chunks.push(chunk as Buffer);
	}
	const buffer = Buffer.concat(chunks);

	let sticker: Sticker;
	try {
		sticker = esVideo ? await videoASticker(buffer) : await imagenASticker(buffer, media.mimetype);
	} catch (error) {
		console.error('❌ Falló la conversión a sticker:', error);
		throw new Error('❌ No pude convertir eso en sticker. Probá con otra foto o un video más corto.');
	}

	// No se espera: el sticker sale enseguida y una falla de Drive no lo frena.
	void biblioteca.archivarSticker(sticker);
	return sticker;
}
