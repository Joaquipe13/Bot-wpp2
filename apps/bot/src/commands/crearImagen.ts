import { sanitizeFileName } from '../utils';
import { biblioteca } from '../drive/media';

export async function crearImagenCommand(nombreCarpeta: string): Promise<string> {
	const nombre = sanitizeFileName(nombreCarpeta || '');
	if (!nombre) {
		throw new Error('❌ Uso: /crear imagen [nombre_carpeta]');
	}
	await biblioteca.crearCarpeta(`memes/${nombre}`);
	return `✅ Carpeta "${nombre}" creada. Ya podés guardar imágenes ahí respondiéndolas con /guardar ${nombre} [nombre].`;
}
