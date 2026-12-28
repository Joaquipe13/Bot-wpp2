import path from 'path';
import { biblioteca } from '../drive/media';
import { carpetaDeImagenes } from './imagen';

export async function helpImagenCommand(nombre?: string): Promise<string> {
	if (!nombre) {
		const { memes } = await biblioteca.listar();
		return `🖼️ Carpetas de imágenes disponibles: ${memes.map((c) => c.nombre).join(', ')}\n\nUsá /help imagen [carpeta] para ver las imágenes de una carpeta.`;
	}
	const { archivos } = await carpetaDeImagenes(nombre);
	if (archivos.length === 0) {
		return `📉 La carpeta "${nombre}" no tiene imágenes cargadas todavía.`;
	}
	return `🖼️ Imágenes en "${nombre}":\n${archivos.map((a) => path.parse(a.nombre).name).join('\n')}`;
}
