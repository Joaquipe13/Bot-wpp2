import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, borrarRol, buscarUsuario, crearRol, crearUsuario, exigir, guardarPermisos, listarRoles, modificarUsuario, moverRol,
	PERMISOS, permisosWeb, puede, puedeEnChat, renombrarRol, rolBase, rolesAsignables, sincronizarPermisos,
} from '../src';

function preparar() {
	const db = abrirBase(':memory:');
	const crear = (nombre: string, rol: any, estado: any = 'activo') => crearUsuario(db, { nombre, jid: nombre, rol, estado });
	const permisosDe = (id: number) => listarRoles(db).find((r) => r.id === id)!.permisos;
	return { db, crear, permisosDe, owner: crear('owner', 'owner'), admin: crear('admin', 'admin'), miembro: crear('miembro', 'miembro') };
}

test('permisos por defecto: los mismos que antes de poder elegirlos', () => {
	const { db, crear, owner, admin, miembro } = preparar();
	const faltan = PERMISOS.map((p) => p.clave).filter((p) => !puede(db, admin, p));
	assert.deepEqual(faltan, ['web:usuarios.roles', 'chat:admin.usar']);
	assert.ok(PERMISOS.every((p) => puede(db, owner, p.clave)));
	assert.deepEqual(permisosWeb(db, miembro), [
		'web:top.ver', 'web:campeones.ver', 'web:horario.ver', 'web:horario.otros', 'web:horario.editar', 'web:calendario.ver', 'web:sugerencias.enviar',
	]);
	assert.deepEqual(permisosWeb(db, crear('nuevo', 'admin', 'pendiente')), []);
	assert.throws(() => exigir(db, miembro, 'web:usuarios.ver'), /permiso/);
});

test('chat: sin usuario o pendiente vale lo del rol invitado', () => {
	const { db, crear, owner, miembro } = preparar();
	const pendiente = crear('nuevo', 'admin', 'pendiente');
	assert.ok(puedeEnChat(db, null, 'chat:audio.usar') && puedeEnChat(db, pendiente, 'chat:audio.usar'));
	assert.ok(!puedeEnChat(db, null, 'chat:ban.usar') && !puedeEnChat(db, pendiente, 'chat:ban.usar'));
	guardarPermisos(db, owner, rolBase(db, 'invitado').id, ['web:top.ver']);
	assert.ok(!puedeEnChat(db, null, 'chat:audio.usar') && puedeEnChat(db, miembro, 'chat:audio.usar'));
});

test('guardar permisos: reemplaza, vale enseguida y queda anotado', () => {
	const { db, owner, miembro } = preparar();
	guardarPermisos(db, owner, miembro.rol.id, ['web:archivos.ver', 'web:archivos.subir', 'chat:guardar.audio', 'chat:guardar.audio']);
	assert.ok(puede(db, miembro, 'web:archivos.subir') && puede(db, miembro, 'chat:guardar.audio'));
	assert.ok(!puede(db, miembro, 'web:top.ver') && !puede(db, miembro, 'web:archivos.borrar') && !puede(db, miembro, 'chat:guardar.imagen'));
	const { detalle } = db.prepare("SELECT detalle FROM auditoria WHERE accion = 'roles.permisos'").get() as { detalle: string };
	assert.deepEqual(JSON.parse(detalle).dados, ['web:archivos.ver', 'web:archivos.subir', 'chat:guardar.audio']);
});

test('guardar permisos: rechaza los que no existen, los que no se ven y el owner', () => {
	const { db, owner, permisosDe, miembro } = preparar();
	const antes = permisosDe(miembro.rol.id);
	assert.throws(() => guardarPermisos(db, owner, miembro.rol.id, ['web:top.ver', 'web:nada.ver']), /no existe/);
	assert.throws(() => guardarPermisos(db, owner, miembro.rol.id, ['web:usuarios.banear']), /poder ver/);
	assert.throws(() => guardarPermisos(db, owner, owner.rol.id, []), /owner/);
	assert.throws(() => guardarPermisos(db, owner, 999, []), /no existe/);
	assert.deepEqual(permisosDe(miembro.rol.id), antes);
});

test('una actualización agrega permisos nuevos sin pisar lo elegido', () => {
	const { db, owner, permisosDe, miembro } = preparar();
	guardarPermisos(db, owner, miembro.rol.id, []);
	db.prepare("DELETE FROM permisos WHERE clave = 'web:top.ver'").run(); // como si recién apareciera
	sincronizarPermisos(db);
	sincronizarPermisos(db);
	assert.deepEqual(permisosDe(miembro.rol.id), ['web:top.ver']);
});

test('roles propios: crear copiando, asignar, mover, renombrar y borrar', () => {
	const { db, owner, admin, miembro, permisosDe } = preparar();
	const nombres = () => listarRoles(db).map((r) => r.nombre).join(' ');
	const mod = crearRol(db, owner, { nombre: ' Moderador ', copiarDe: miembro.rol.id });
	assert.equal(nombres(), 'Owner Admin Moderador Miembro Invitado');
	assert.deepEqual(permisosDe(mod.id), permisosDe(miembro.rol.id));
	assert.deepEqual(permisosDe(crearRol(db, owner, { nombre: 'Vacío' }).id), []);
	assert.throws(() => crearRol(db, owner, { nombre: 'moderador' }), /Ya hay/);
	assert.throws(() => crearRol(db, owner, { nombre: 'Otro', copiarDe: 999 }), /no existe/);

	assert.deepEqual(rolesAsignables(db, admin).map((r) => r.nombre), ['Moderador', 'Vacío', 'Miembro', 'Invitado']);
	modificarUsuario(db, admin, miembro.id, { rolId: mod.id });
	assert.throws(() => borrarRol(db, owner, mod.id), /Hay gente/);

	moverRol(db, owner, mod.id, 'arriba');
	assert.equal(nombres(), 'Owner Moderador Admin Vacío Miembro Invitado');
	assert.throws(() => moverRol(db, owner, mod.id, 'arriba'), /mover más/);
	assert.throws(() => modificarUsuario(db, admin, miembro.id, { estado: 'inactivo' }), /superior/);

	modificarUsuario(db, owner, miembro.id, { baneado: true });
	assert.equal(buscarUsuario(db, { id: miembro.id })!.rol.clave, 'miembro');
	borrarRol(db, owner, mod.id);
	renombrarRol(db, owner, admin.rol.id, 'Capo');
	assert.equal(nombres(), 'Owner Capo Vacío Miembro Invitado');
	assert.throws(() => borrarRol(db, owner, admin.rol.id), /no se puede borrar/);
	assert.throws(() => renombrarRol(db, owner, owner.rol.id, 'X'), /owner/);
});
