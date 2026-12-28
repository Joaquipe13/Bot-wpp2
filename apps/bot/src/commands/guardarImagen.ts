import { proto, downloadContentFromMessage } from '@whiskeysockets/baileys';
import { sanitizeFileName } from '../utils';
import { biblioteca } from '../drive/media';
import { carpetaDeImagenes } from './imagen';

function extensionFromMimetype(mimetype?: string | null): string {
	if (mimetype?.includes('png')) return 'png';
	if (mimetype?.includes('webp')) return 'webp';
	return 'jpg';
}

function nextAutoName(archivos: Array<{ nombre: string }>): string {
	const numeros = archivos.map(({ nombre }) => Number(/^imagen(\d+)\./.exec(nombre)?.[1] ?? 0));
	return `imagen${Math.max(0, ...numeros) + 1}`;
}

export async function guardarImagenCommand(
	nombreCarpeta: string | undefined,
	nombreImagen: string | undefined,
	imageMessage: proto.Message.IImageMessage
): Promise<string> {
	const carpeta = await carpetaDeImagenes(nombreCarpeta);
	const nombre = sanitizeFileName(nombreImagen || '') || nextAutoName(carpeta.archivos);
	const fileName = `${nombre}.${extensionFromMimetype(imageMessage.mimetype)}`;

	const stream = await downloadContentFromMessage(imageMessage, 'image');
	const chunks: Buffer[] = [];
	for await (const chunk of stream) {
		chunks.push(chunk as Buffer);
	}

	await biblioteca.guardar(`${carpeta.ruta}/${fileName}`, Buffer.concat(chunks), imageMessage.mimetype || 'image/jpeg');
	return `✅ Imagen guardada en "${carpeta.nombre}" como ${fileName}.`;
}
