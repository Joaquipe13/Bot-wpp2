import { Biblioteca } from '@top/core';
import path from 'path';
import DatabaseManager, { DB_PATH } from '../db/database';
import { RAIZ } from '../utils/raiz';

/** Audios, imágenes y stickers. La lógica está en packages/core, compartida con la web. */
export const biblioteca = new Biblioteca({
	db: () => DatabaseManager.getInstance().getDB(),
	datos: path.dirname(DB_PATH),
	// Relativo al código (no a DB_PATH) para que la autorización se pueda correr en
	// la PC aunque el .env tenga la ruta de Docker. En el contenedor es /app/data.
	credenciales: path.join(RAIZ, 'data'),
	carpetaDrive: (process.env.DRIVE_FOLDER_ID || '').trim(),
	audiosSinDrive: path.join(RAIZ, 'audios'),
});

/** Se llama al arrancar. Si Drive no responde, el bot sigue con lo que ya tiene en disco. */
export async function sincronizarDrive(): Promise<void> {
	await biblioteca.listar(); // crea las carpetas si faltan
	if (!biblioteca.usaDrive) {
		console.log('ℹ️ Google Drive desactivado (falta DRIVE_FOLDER_ID o las credenciales): se usan solo archivos locales');
		return;
	}
	try {
		const { archivos, descargados, borrados, fallidos } = await biblioteca.sincronizar();
		console.log(`✅ Drive sincronizado: ${archivos} archivos (${descargados} descargados, ${borrados} borrados, ${fallidos} con error)`);
	} catch (error) {
		console.error('❌ No se pudo sincronizar con Google Drive, sigo con los archivos locales:', error);
	}
}
