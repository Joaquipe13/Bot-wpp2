import Database from 'better-sqlite3';
import { sincronizarPermisos } from '../personas/permisos';
import { MIGRACIONES } from './migraciones';

export type Db = Database.Database;

export function migrar(db: Db): void {
	// Apagadas para poder rehacer una tabla que otras referencian; antes de confirmar se revisan
	// todas. Dentro de una transacción este PRAGMA no hace nada.
	db.pragma('foreign_keys = OFF');
	// IMMEDIATE + releer la versión adentro: el bot y la web pueden arrancar a la vez.
	db.transaction(() => {
		const version = db.pragma('user_version', { simple: true }) as number;
		if (version > MIGRACIONES.length) {
			throw new Error('La base es de una versión más nueva que este código');
		}
		MIGRACIONES.slice(version).forEach((migracion, i) => {
			if (typeof migracion === 'string') db.exec(migracion);
			else migracion(db);
			db.pragma(`user_version = ${version + i + 1}`);
		});
		if (version < MIGRACIONES.length && (db.pragma('foreign_key_check') as unknown[]).length) {
			throw new Error('La migración dejó referencias rotas: no se aplicó');
		}
		sincronizarPermisos(db);
	}).immediate();
	db.pragma('foreign_keys = ON');
}

export function abrirBase(ruta: string): Db {
	const db = new Database(ruta, { timeout: 5000 });
	db.pragma('journal_mode = WAL');
	migrar(db);
	return db;
}

export function auditar(db: Db, usuarioId: number | null, accion: string, detalle: unknown): void {
	db.prepare('INSERT INTO auditoria (usuario_id, accion, detalle) VALUES (?, ?, ?)').run(
		usuarioId,
		accion,
		JSON.stringify(detalle)
	);
}
