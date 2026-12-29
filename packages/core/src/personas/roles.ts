import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { PERMISOS, type Permiso, type RolBase } from './permisos';
import type { Usuario } from './usuarios';

export interface Rol {
	id: number;
	/** null en los que creó el owner. */
	clave: RolBase | null;
	nombre: string;
	/** Jerarquía: 0 es el owner. Solo se puede gestionar a quien tiene un número más alto. */
	orden: number;
}

export interface RolConPermisos extends Rol {
	/** Cuánta gente lo tiene. */
	usuarios: number;
	permisos: Permiso[];
}

export function rolBase(db: Db, clave: RolBase): Rol {
	return db.prepare('SELECT id, clave, nombre, orden FROM roles WHERE clave = ?').get(clave) as Rol;
}

function buscarRol(db: Db, id: number): Rol {
	const rol = db.prepare('SELECT id, clave, nombre, orden FROM roles WHERE id = ?').get(id) as Rol | undefined;
	if (!rol) throw new ErrorDeNegocio('Ese rol no existe.', 404);
	return rol;
}

function buscarEditable(db: Db, id: number): Rol {
	const rol = buscarRol(db, id);
	if (rol.clave === 'owner') throw new ErrorDeNegocio('El rol owner no se puede modificar.', 403);
	return rol;
}

export function listarRoles(db: Db): RolConPermisos[] {
	const roles = db
		.prepare(
			`SELECT r.id, r.clave, r.nombre, r.orden, (SELECT COUNT(*) FROM usuario_roles u WHERE u.rol_id = r.id) AS usuarios
			FROM roles r ORDER BY r.orden`
		)
		.all() as Array<Omit<RolConPermisos, 'permisos'>>;
	const otorgados = db.prepare('SELECT permiso FROM rol_permisos WHERE rol_id = ?').pluck();
	return roles.map((rol) => {
		const suyos = new Set(otorgados.all(rol.id));
		// Se recorre el catálogo: un permiso viejo que quedó en la base no cuenta.
		return { ...rol, permisos: PERMISOS.map((p) => p.clave).filter((p) => rol.clave === 'owner' || suyos.has(p)) };
	});
}

/** La de su rol más alto. */
export const jerarquiaDe = (usuario: Pick<Usuario, 'roles'>): number => Math.min(...usuario.roles.map((r) => r.orden));

/** Reemplaza los roles de esa persona, sin controlar quién lo hace. */
export function ponerRoles(db: Db, usuarioId: number, rolIds: number[]): void {
	db.transaction(() => {
		db.prepare('DELETE FROM usuario_roles WHERE usuario_id = ?').run(usuarioId);
		const poner = db.prepare('INSERT INTO usuario_roles (usuario_id, rol_id) VALUES (?, ?)');
		for (const id of new Set(rolIds)) poner.run(usuarioId, id);
	})();
}

/** Los que esa persona le puede dar a otra: los de menor jerarquía que el suyo. */
export function rolesAsignables(db: Db, actor: Usuario): Rol[] {
	return db.prepare('SELECT id, clave, nombre, orden FROM roles WHERE orden > ? ORDER BY orden').all(jerarquiaDe(actor)) as Rol[];
}

export function rolAsignable(db: Db, actor: Usuario, id: number): Rol {
	const rol = buscarRol(db, id);
	if (rol.clave === 'owner') throw new ErrorDeNegocio('El rol owner no se puede asignar.', 403);
	if (rol.orden <= jerarquiaDe(actor)) throw new ErrorDeNegocio('Solo podés dar un rol de menor jerarquía que el tuyo.', 403);
	return rol;
}

function limpiarNombre(db: Db, nombre: string, id: number | null): string {
	const limpio = nombre.trim().replace(/\s+/g, ' ');
	if (!limpio || limpio.length > 30) throw new ErrorDeNegocio('El nombre del rol tiene que tener entre 1 y 30 letras.');
	const repetido = listarRoles(db).some((r) => r.id !== id && r.nombre.toLowerCase() === limpio.toLowerCase());
	if (repetido) throw new ErrorDeNegocio('Ya hay un rol con ese nombre.');
	return limpio;
}

/** Arranca con los permisos de otro rol, o sin ninguno. Queda justo arriba de miembro. */
export function crearRol(db: Db, actor: Usuario, datos: { nombre: string; copiarDe?: number | null }): Rol {
	return db.transaction(() => {
		const nombre = limpiarNombre(db, datos.nombre, null);
		const permisos = datos.copiarDe ? listarRoles(db).find((r) => r.id === buscarRol(db, datos.copiarDe!).id)!.permisos : [];
		const { orden } = rolBase(db, 'miembro');
		db.prepare('UPDATE roles SET orden = orden + 1 WHERE orden >= ?').run(orden);
		const id = Number(db.prepare('INSERT INTO roles (nombre, orden) VALUES (?, ?)').run(nombre, orden).lastInsertRowid);
		const otorgar = db.prepare('INSERT INTO rol_permisos (rol_id, permiso) VALUES (?, ?)');
		for (const permiso of permisos) otorgar.run(id, permiso);
		auditar(db, actor.id, 'roles.crear', { id, nombre, copiarDe: datos.copiarDe ?? null });
		return buscarRol(db, id);
	}).immediate();
}

export function renombrarRol(db: Db, actor: Usuario, id: number, nombre: string): void {
	db.transaction(() => {
		const rol = buscarEditable(db, id);
		const limpio = limpiarNombre(db, nombre, id);
		db.prepare('UPDATE roles SET nombre = ? WHERE id = ?').run(limpio, id);
		auditar(db, actor.id, 'roles.renombrar', { id, antes: rol.nombre, nombre: limpio });
	}).immediate();
}

/** Lo cambia de lugar con el rol de arriba o el de abajo. Nadie pasa al owner. */
export function moverRol(db: Db, actor: Usuario, id: number, hacia: 'arriba' | 'abajo'): void {
	db.transaction(() => {
		const rol = buscarEditable(db, id);
		const roles = listarRoles(db);
		const vecino = roles[roles.findIndex((r) => r.id === id) + (hacia === 'arriba' ? -1 : 1)];
		if (!vecino || vecino.clave === 'owner') throw new ErrorDeNegocio('Ese rol ya no se puede mover más.');
		const mover = db.prepare('UPDATE roles SET orden = ? WHERE id = ?');
		mover.run(vecino.orden, rol.id);
		mover.run(rol.orden, vecino.id);
		auditar(db, actor.id, 'roles.mover', { id, hacia });
	}).immediate();
}

export function borrarRol(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const rol = buscarEditable(db, id);
		if (rol.clave) throw new ErrorDeNegocio(`El rol ${rol.nombre} no se puede borrar: lo usa el sistema.`, 403);
		const { usuarios, permisos } = listarRoles(db).find((r) => r.id === id)!;
		if (usuarios > 0) throw new ErrorDeNegocio('Hay gente con ese rol. Sacáselo desde Usuarios antes de borrarlo.', 409);
		db.prepare('DELETE FROM roles WHERE id = ?').run(id);
		auditar(db, actor.id, 'roles.borrar', { id, nombre: rol.nombre, permisos });
	}).immediate();
}

/** Reemplaza los permisos del rol, los de la web y los del chat. */
export function guardarPermisos(db: Db, actor: Usuario, id: number, permisos: readonly string[]): void {
	db.transaction(() => {
		buscarEditable(db, id);
		const pedidos = new Set(permisos);
		for (const clave of permisos) {
			const declarado = PERMISOS.find((p) => p.clave === clave);
			if (!declarado) throw new ErrorDeNegocio(`El permiso "${clave}" no existe.`);
			if (declarado.requiere && !pedidos.has(declarado.requiere)) {
				throw new ErrorDeNegocio(`${declarado.pantalla}: para "${declarado.titulo}" también hace falta poder ver esa pantalla.`);
			}
		}
		const antes = new Set<string>(listarRoles(db).find((r) => r.id === id)!.permisos);
		const dados = [...pedidos].filter((p) => !antes.has(p));
		const quitados = [...antes].filter((p) => !pedidos.has(p));
		const otorgar = db.prepare('INSERT INTO rol_permisos (rol_id, permiso) VALUES (?, ?)');
		const quitar = db.prepare('DELETE FROM rol_permisos WHERE rol_id = ? AND permiso = ?');
		for (const permiso of dados) otorgar.run(id, permiso);
		for (const permiso of quitados) quitar.run(id, permiso);
		if (dados.length || quitados.length) auditar(db, actor.id, 'roles.permisos', { id, dados, quitados });
	}).immediate();
}
