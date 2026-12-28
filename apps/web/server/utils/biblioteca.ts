import { Biblioteca } from '@top/core';
import path from 'node:path';

let biblioteca: Biblioteca | undefined;

/** Los mismos archivos que usa el bot. */
export function useBiblioteca(): Biblioteca {
	if (!biblioteca) {
		const datos = path.dirname(process.env.DB_PATH!);
		biblioteca = new Biblioteca({
			db: useDb,
			datos,
			credenciales: datos,
			carpetaDrive: (process.env.DRIVE_FOLDER_ID ?? '').trim(),
		});
	}
	return biblioteca;
}
