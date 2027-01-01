import { Biblioteca } from '@top/core';
import path from 'node:path';

let biblioteca: Biblioteca | undefined;

/** Donde está la base, con los backups y las credenciales de Drive. */
export const carpetaDeDatos = () => path.dirname(process.env.DB_PATH!);

/** Los mismos archivos que usa el bot. */
export function useBiblioteca(): Biblioteca {
	if (!biblioteca) {
		const datos = carpetaDeDatos();
		biblioteca = new Biblioteca({
			db: useDb,
			datos,
			credenciales: datos,
			carpetaDrive: (process.env.DRIVE_FOLDER_ID ?? '').trim(),
		});
	}
	return biblioteca;
}
