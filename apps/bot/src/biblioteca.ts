import { backupEnDrive, Biblioteca, faltaBackup, hacerBackup, leerConfig, pasarAdjuntosADrive } from '@top/core';
import path from 'path';
import { db } from './db';
import { CARPETA_DRIVE, DATOS, RAIZ } from './entorno';

/** Audios, imágenes y stickers. La lógica está en packages/core, compartida con la web. */
export const biblioteca = new Biblioteca({
	db: () => db,
	datos: DATOS,
	// Relativo al código (no a la base) para que la autorización se pueda correr en la PC
	// aunque el .env tenga la ruta de Docker. En el contenedor es /app/data.
	credenciales: path.join(RAIZ, 'data'),
	carpetaDrive: CARPETA_DRIVE,
	audiosSinDrive: path.join(RAIZ, 'audios'),
});

/** Se llama al arrancar, sin esperarla. Si Drive no responde, el bot sigue con lo que hay en disco. */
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

const MINUTO = 60_000;
let proximoPase = 0;

/** Se llama cada minuto. Si Drive falla, espera media hora: los archivos siguen en la base. */
export async function pasarAdjuntos(): Promise<void> {
	if (Date.now() < proximoPase) return;
	proximoPase = Infinity; // uno a la vez
	try {
		const { subidos, borrados } = await pasarAdjuntosADrive(db, biblioteca);
		if (subidos || borrados) console.log(`✅ Adjuntos en Drive: ${subidos} subidos, ${borrados} borrados`);
		proximoPase = 0;
	} catch (error) {
		console.error('❌ No se pudieron pasar los adjuntos a Drive, pruebo de nuevo en media hora:', error);
		proximoPase = Date.now() + 30 * MINUTO;
	}
}

/** Se llama cada hora y hace uno por día. */
export async function hacerBackups(): Promise<void> {
	if (!faltaBackup(DATOS)) return;
	const { nombre, bytes } = await hacerBackup(db, DATOS);
	console.log(`✅ Backup: ${nombre} (${Math.round(bytes / 1e6)} MB)`);
	if (!leerConfig(db).backupEnDrive) return;
	const subido = await backupEnDrive(db, DATOS, biblioteca);
	if (subido) console.log('✅ Copia de la base en Drive');
}
