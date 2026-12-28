import { abrirBase, type Db } from '@top/core';

let db: Db | undefined;

/** La misma base que usa el bot. */
export function useDb(): Db {
	if (!db) {
		const ruta = process.env.DB_PATH;
		if (!ruta) throw new Error('Falta DB_PATH');
		db = abrirBase(ruta);
	}
	return db;
}
