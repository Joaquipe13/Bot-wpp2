import path from 'path';
import { sanitizeFileName } from '../utils';
import { biblioteca } from '../drive/media';
import { carpetaDeImagenes } from './imagen';

export async function editarImagenCommand(nombreCarpeta: string, nombreViejo: string, nombreNuevo: string): Promise<string> {
	const viejo = sanitizeFileName(nombreViejo || '');
	const nuevo = sanitizeFileName(nombreNuevo || '');
	if (!viejo || !nuevo) {
		throw new Error('❌ Uso: /editar imagen [carpeta] [nombre_viejo] [nombre_nuevo]');
	}

	const carpeta = await carpetaDeImagenes(nombreCarpeta);
	const imagen = carpeta.archivos.find((a) => path.parse(a.nombre).name === viejo);
	if (!imagen) {
		throw new Error(`❌ No existe la imagen "${viejo}" en "${carpeta.nombre}". Usá /help imagen ${carpeta.nombre} para ver las disponibles.`);
	}

	await biblioteca.mover(imagen.ruta, `${carpeta.ruta}/${nuevo}${path.extname(imagen.nombre)}`);
	return `✅ Imagen renombrada: "${viejo}" → "${nuevo}" en "${carpeta.nombre}".`;
}
