import type { Db } from '../base/db';
import { esOwner, puede, type PermisoWeb } from '../personas/permisos';
import { listarUsuarios, tieneNombre } from '../personas/usuarios';

export interface Persona {
	id: number;
	nombre: string;
}

const conCuenta = (db: Db) => listarUsuarios(db).filter((u) => u.estado === 'activo' && tieneNombre(u));

/** Los que tienen la cuenta activa, por nombre. */
export const personasActivas = (db: Db): Persona[] => conCuenta(db).map(({ id, nombre }) => ({ id, nombre }));

/** Los que tienen ese permiso. El owner tiene todos, así que siempre está: `owner` dice cuál es. */
export const personasCon = (db: Db, permiso: PermisoWeb): Array<Persona & { owner: boolean }> =>
	conCuenta(db)
		.filter((u) => puede(db, u, permiso))
		.map((u) => ({ id: u.id, nombre: u.nombre, owner: esOwner(u) }));
