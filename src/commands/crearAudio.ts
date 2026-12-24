import { getFoldersInPath, AUDIOS_DIR, sanitizeFileName } from '../utils';
import { crearCarpetaMedia } from '../drive/media';

export async function crearAudioCommand(nombreCarpeta: string): Promise<string> {
	const nombreLimpio = sanitizeFileName(nombreCarpeta || '');
	if (!nombreLimpio) {
		throw new Error('❌ Uso: /crear audio [nombre_carpeta]');
	}

	const disponibles = getFoldersInPath(AUDIOS_DIR);
	if (disponibles.includes(nombreLimpio)) {
		throw new Error(`❌ La carpeta "${nombreLimpio}" ya existe.`);
	}

	await crearCarpetaMedia(`audios/${nombreLimpio}`);
	return `✅ Carpeta "${nombreLimpio}" creada. Ya podés guardar audios ahí con /guardar ${nombreLimpio} [nombre].`;
}
