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

test('permisos por defecto de cada rol', () => {
	const { db, crear, owner, admin, miembro } = preparar();
	const faltan = PERMISOS.map((p) => p.clave).filter((p) => !puede(db, admin, p));
	const eventos = PERMISOS.map((p) => p.clave).filter((p) => /^web:(awards|fim|pokemon|chat)\./.test(p));
	assert.equal(eventos.length, 18);
	// Lo nuevo arranca solo para el owner, hasta que lo reparta.
	assert.deepEqual(faltan, [
		'web:misfinales.sincaptura', 'web:perfiles.ver', ...eventos, 'web:usuarios.roles', 'web:servidor.ver', 'web:servidor.copiar', 'chat:resumen.usar', 'chat:admin.usar',
	]);
	assert.ok(PERMISOS.every((p) => puede(db, owner, p.clave)));
	assert.deepEqual(permisosWeb(db, miembro), [
		'web:top.ver', 'web:misfinales.ver', 'web:misfinales.crear', 'web:misfinales.editar', 'web:misfinales.borrar', 'web:finales.ver', 'web:campeones.ver',
		'web:horario.ver', 'web:horario.crear', 'web:horario.editar', 'web:horario.borrar', 'web:horarios.ver',
		'web:asistencia.ver', 'web:asistencia.editar', 'web:asistencias.ver', 'web:calendario.ver',
		'web:juntadas.ver', 'web:juntadas.crear', 'web:juntadas.editar', 'web:juntadas.borrar', 'web:juntadas.responder', 'web:juntadas.avisar',
		'web:sugerencias.ver', 'web:sugerencias.crear',
	]);
	assert.deepEqual(permisosWeb(db, crear('nuevo', 'admin', 'pendiente')), []);
	assert.throws(() => exigir(db, miembro, 'web:usuarios.ver'), /permiso/);
	exigir(db, miembro, 'web:finales.crear', 'web:misfinales.crear'); // con uno alcanza
	assert.throws(() => exigir(db, miembro, 'web:finales.crear', 'web:finales.editar'), /permiso/);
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
	guardarPermisos(db, owner, miembro.roles[0]!.id, ['web:archivos.ver', 'web:archivos.crear', 'chat:guardar.audio', 'chat:guardar.audio']);
	assert.ok(puede(db, miembro, 'web:archivos.crear') && puede(db, miembro, 'chat:guardar.audio'));
	assert.ok(!puede(db, miembro, 'web:top.ver') && !puede(db, miembro, 'web:archivos.borrar') && !puede(db, miembro, 'chat:guardar.imagen'));
	const { detalle } = db.prepare("SELECT detalle FROM auditoria WHERE accion = 'roles.permisos'").get() as { detalle: string };
	assert.deepEqual(JSON.parse(detalle).dados, ['web:archivos.ver', 'web:archivos.crear', 'chat:guardar.audio']);
});

test('guardar permisos: rechaza los que no existen, los que no se ven y el owner', () => {
	const { db, owner, permisosDe, miembro } = preparar();
	const antes = permisosDe(miembro.roles[0]!.id);
	assert.throws(() => guardarPermisos(db, owner, miembro.roles[0]!.id, ['web:top.ver', 'web:nada.ver']), /no existe/);
	assert.throws(() => guardarPermisos(db, owner, miembro.roles[0]!.id, ['web:usuarios.banear']), /poder ver/);
	// Los finales están adentro del top: hace falta ver las dos cosas.
	assert.throws(() => guardarPermisos(db, owner, miembro.roles[0]!.id, ['web:finales.ver']), /Finales de todos: para "Ver"/);
	assert.throws(() => guardarPermisos(db, owner, miembro.roles[0]!.id, ['web:top.ver', 'web:finales.crear']), /poder ver/);
	assert.throws(() => guardarPermisos(db, owner, owner.roles[0]!.id, []), /owner/);
	assert.throws(() => guardarPermisos(db, owner, 999, []), /no existe/);
	assert.deepEqual(permisosDe(miembro.roles[0]!.id), antes);
});

test('cada requisito existe y no hay vueltas', () => {
	for (const p of PERMISOS) {
		const pasos = [p.clave];
		for (let r = p.requiere; r; r = PERMISOS.find((x) => x.clave === r)!.requiere) {
			assert.ok(PERMISOS.some((x) => x.clave === r), r);
			assert.ok(!pasos.includes(r), `${pasos.join(' → ')} → ${r}`);
			pasos.push(r);
		}
	}
});

test('una actualización agrega permisos nuevos sin pisar lo elegido', () => {
	const { db, owner, permisosDe, miembro } = preparar();
	guardarPermisos(db, owner, miembro.roles[0]!.id, []);
	db.prepare("DELETE FROM permisos WHERE clave = 'web:top.ver'").run(); // como si recién apareciera
	sincronizarPermisos(db);
	sincronizarPermisos(db);
	assert.deepEqual(permisosDe(miembro.roles[0]!.id), ['web:top.ver']);
});

test('roles propios: crear copiando, asignar, mover, renombrar y borrar', () => {
	const { db, owner, admin, miembro, permisosDe } = preparar();
	const nombres = () => listarRoles(db).map((r) => r.nombre).join(' ');
	const mod = crearRol(db, owner, { nombre: ' Moderador ', copiarDe: miembro.roles[0]!.id });
	assert.equal(nombres(), 'Owner Admin Moderador Miembro Invitado');
	assert.deepEqual(permisosDe(mod.id), permisosDe(miembro.roles[0]!.id));
	assert.deepEqual(permisosDe(crearRol(db, owner, { nombre: 'Vacío' }).id), []);
	assert.throws(() => crearRol(db, owner, { nombre: 'moderador' }), /Ya hay/);
	assert.throws(() => crearRol(db, owner, { nombre: 'Otro', copiarDe: 999 }), /no existe/);

	assert.deepEqual(rolesAsignables(db, admin).map((r) => r.nombre), ['Moderador', 'Vacío', 'Miembro', 'Invitado']);
	modificarUsuario(db, admin, miembro.id, { roles: [mod.id] });
	assert.throws(() => borrarRol(db, owner, mod.id), /Hay gente/);

	moverRol(db, owner, mod.id, 'arriba');
	assert.equal(nombres(), 'Owner Moderador Admin Vacío Miembro Invitado');
	assert.throws(() => moverRol(db, owner, mod.id, 'arriba'), /mover más/);
	assert.throws(() => modificarUsuario(db, admin, miembro.id, { estado: 'inactivo' }), /superior/);

	modificarUsuario(db, owner, miembro.id, { baneado: true });
	assert.equal(buscarUsuario(db, { id: miembro.id })!.roles[0]!.clave, 'miembro');
	borrarRol(db, owner, mod.id);
	renombrarRol(db, owner, admin.roles[0]!.id, 'Capo');
	assert.equal(nombres(), 'Owner Capo Vacío Miembro Invitado');
	assert.throws(() => borrarRol(db, owner, admin.roles[0]!.id), /no se puede borrar/);
	assert.throws(() => renombrarRol(db, owner, owner.roles[0]!.id, 'X'), /owner/);
});

test('con varios roles valen los permisos de todos y manda el más alto', () => {
	const { db, crear, owner, admin, miembro } = preparar();
	const [fotos, avisos] = ['Fotos', 'Avisos'].map((nombre) => crearRol(db, owner, { nombre }));
	guardarPermisos(db, owner, fotos!.id, ['chat:guardar.imagen']);
	guardarPermisos(db, owner, avisos!.id, ['web:calendario.ver', 'web:calendario.crear']);
	const ids = [miembro.roles[0]!.id, avisos!.id, fotos!.id, fotos!.id];
	const varios = modificarUsuario(db, owner, miembro.id, { roles: ids });
	assert.deepEqual(varios.roles.map((r) => r.nombre), ['Fotos', 'Avisos', 'Miembro']); // de mayor a menor
	for (const p of ['chat:guardar.imagen', 'web:calendario.crear', 'web:top.ver'] as const) assert.ok(puede(db, varios, p), p);
	assert.ok(!puede(db, varios, 'chat:guardar.audio') && puedeEnChat(db, varios, 'chat:guardar.imagen'));
	assert.equal(listarRoles(db).find((r) => r.id === fotos!.id)!.usuarios, 1);
	assert.throws(() => borrarRol(db, owner, fotos!.id), /Hay gente/);

	// Alcanza con uno alto para no poder tocarlo, y no se puede dar uno del propio nivel junto con otros.
	const otro = crear('otro', 'miembro');
	assert.throws(() => modificarUsuario(db, varios, varios.id, { roles: ids }), /propio/);
	assert.throws(() => modificarUsuario(db, modificarUsuario(db, owner, otro.id, { roles: [fotos!.id] }), miembro.id, { baneado: true }), /superior/);
	assert.throws(() => modificarUsuario(db, admin, miembro.id, { roles: [miembro.roles[0]!.id, admin.roles[0]!.id] }), /menor jerarquía/);
	assert.throws(() => modificarUsuario(db, owner, miembro.id, { roles: [] }), /al menos un rol/);
	assert.equal(buscarUsuario(db, { id: miembro.id })!.roles.length, 3);

	// El baneo saca solo los más altos que miembro.
	assert.deepEqual(modificarUsuario(db, owner, miembro.id, { baneado: true }).roles.map((r) => r.nombre), ['Miembro']);
	assert.deepEqual(modificarUsuario(db, owner, otro.id, { baneado: true }).roles.map((r) => r.nombre), ['Miembro']);
});
