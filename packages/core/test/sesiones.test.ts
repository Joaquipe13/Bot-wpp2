import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, buscarUsuario, cambiarClave, completarLogin, confirmarLogin, crearEnlaceDeRegistro, crearUsuario, entrarConClave,
	iniciarLogin, LimiteIntentos, modificarUsuario, pideClaveActual, registrar, usuarioDeSesion, verificarClave,
} from '../src';

const CLAVE = 'una clave larga';
const nuevo = { jid: '9', telefono: '5491100000000', nombre: 'Nuevo' };

function preparar() {
	const db = abrirBase(':memory:');
	return { db, owner: crearUsuario(db, { nombre: 'Dueño', jid: '1', rol: 'owner', estado: 'activo' }) };
}
async function registrado(db: ReturnType<typeof abrirBase>, contacto = nuevo) {
	const token = await registrar(db, crearEnlaceDeRegistro(db, contacto)!, { nombre: contacto.nombre, clave: CLAVE });
	return { token, usuario: usuarioDeSesion(db, token)! };
}

test('registro desde la web: código, confirmación por WhatsApp y formulario', async () => {
	const { db } = preparar();
	const { codigo, secreto } = iniciarLogin(db);
	assert.deepEqual(completarLogin(db, secreto), { estado: 'esperando' });
	await assert.rejects(registrar(db, secreto, { nombre: 'X', clave: CLAVE }), /venció/); // sin confirmar no se puede
	assert.throws(() => confirmarLogin(db, '000000', nuevo), /código/);
	assert.equal(confirmarLogin(db, codigo, nuevo), null);
	assert.throws(() => confirmarLogin(db, codigo, { jid: '10' }), /código/); // ya lo usó otro número
	assert.deepEqual(completarLogin(db, 'otro-secreto'), { estado: 'vencido' });
	assert.deepEqual(completarLogin(db, secreto), { estado: 'registrar', nombre: 'Nuevo', existe: false });

	const u = usuarioDeSesion(db, await registrar(db, secreto, { nombre: ' Ana  Paz ', clave: CLAVE }))!;
	assert.deepEqual([u.nombre, u.jid, u.telefono, u.estado, u.roles[0]!.clave], ['Ana Paz', '9', '5491100000000', 'pendiente', 'miembro']);
	assert.deepEqual(completarLogin(db, secreto), { estado: 'vencido' });
	await assert.rejects(registrar(db, secreto, { nombre: 'Otra', clave: CLAVE }), /venció/);
});

test('registro desde el chat: el link sirve una vez y uno nuevo anula el anterior', async () => {
	const { db } = preparar();
	const viejo = crearEnlaceDeRegistro(db, nuevo)!;
	const link = crearEnlaceDeRegistro(db, nuevo)!;
	assert.deepEqual(completarLogin(db, viejo), { estado: 'vencido' });
	// Dos envíos a la vez crean un solo usuario.
	const r = await Promise.allSettled([1, 2].map((n) => registrar(db, link, { nombre: `Ana ${n}`, clave: CLAVE })));
	assert.deepEqual(r.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
	assert.equal(crearEnlaceDeRegistro(db, nuevo), null);
});

test('quien ya tiene contraseña entra directo con el código', async () => {
	const { db } = preparar();
	const { usuario } = await registrado(db);
	const { codigo, secreto } = iniciarLogin(db);
	assert.equal(confirmarLogin(db, codigo, nuevo)?.id, usuario.id);
	const listo = completarLogin(db, secreto);
	assert.ok(listo.estado === 'listo' && usuarioDeSesion(db, listo.token)?.id === usuario.id);
	assert.deepEqual(completarLogin(db, secreto), { estado: 'vencido' });
});

test('completar un usuario que ya existía conserva su rol y estado', async () => {
	const { db, owner } = preparar();
	const pedido = crearEnlaceDeRegistro(db, { jid: '1', nombre: 'Otro' })!;
	assert.deepEqual(completarLogin(db, pedido), { estado: 'registrar', nombre: 'Dueño', existe: true });
	const { usuario } = await registrado(db, { jid: '1', telefono: '54', nombre: 'Dueño' });
	assert.deepEqual([usuario.id, usuario.roles[0]!.clave, usuario.estado], [owner.id, 'owner', 'activo']);
	// Al que el bot anotó como invitado sin conocerlo le sigue faltando la aprobación.
	crearUsuario(db, { jid: '7', nombre: '7', rol: 'invitado' });
	const link = crearEnlaceDeRegistro(db, { jid: '7', nombre: 'Beto' })!;
	assert.deepEqual(completarLogin(db, link), { estado: 'registrar', nombre: 'Beto', existe: false });
	const beto = usuarioDeSesion(db, await registrar(db, link, { nombre: 'Beto', clave: CLAVE }))!;
	assert.deepEqual([beto.roles[0]!.clave, beto.estado], ['miembro', 'pendiente']);
});

test('nombre repetido o contraseña corta: avisa y deja reintentar', async () => {
	const { db, owner } = preparar();
	const link = crearEnlaceDeRegistro(db, nuevo)!;
	await assert.rejects(registrar(db, link, { nombre: ' DUENO ', clave: CLAVE }), /Ya hay alguien/);
	await assert.rejects(registrar(db, link, { nombre: 'Ana', clave: 'cort' }), /entre 5/);
	assert.equal(buscarUsuario(db, { jid: '9' }), null);
	const ana = usuarioDeSesion(db, await registrar(db, link, { nombre: 'Ana', clave: CLAVE }))!;
	assert.throws(() => modificarUsuario(db, owner, ana.id, { nombre: 'dueño' }), /Ya hay alguien/);
});

test('entrar con nombre y contraseña', async () => {
	const { db, owner } = preparar();
	const { usuario } = await registrado(db);
	assert.equal(usuarioDeSesion(db, await entrarConClave(db, ' NUEVO ', CLAVE))?.id, usuario.id);
	await assert.rejects(entrarConClave(db, 'Nuevo', 'otra clave larga'), /no son correctos/);
	await assert.rejects(entrarConClave(db, 'Nadie', CLAVE), /no son correctos/);
	await assert.rejects(entrarConClave(db, 'Dueño', ''), /no son correctos/); // todavía sin contraseña
	assert.equal(await verificarClave('', null), false);
	modificarUsuario(db, owner, usuario.id, { estado: 'inactivo' });
	await assert.rejects(entrarConClave(db, 'Nuevo', CLAVE), /desactivado/);
	assert.throws(() => crearEnlaceDeRegistro(db, nuevo), /desactivado/);
});

test('cambiar la contraseña cierra las otras sesiones; desactivar, todas', async () => {
	const { db, owner } = preparar();
	const { token, usuario } = await registrado(db);
	const otra = await entrarConClave(db, 'Nuevo', CLAVE);
	await assert.rejects(cambiarClave(db, usuario, { clave: 'clave cambiada' }, token), /actual no es correcta/);
	await assert.rejects(cambiarClave(db, usuario, { actual: 'no es', clave: 'clave cambiada' }, token), /actual no es correcta/);
	await assert.rejects(cambiarClave(db, usuario, { actual: CLAVE, clave: '1234' }, token), /entre 5/);
	assert.ok(usuarioDeSesion(db, otra));
	await cambiarClave(db, usuario, { actual: CLAVE, clave: '12345' }, token);
	assert.ok(usuarioDeSesion(db, token) && !usuarioDeSesion(db, otra));
	await assert.rejects(entrarConClave(db, 'Nuevo', CLAVE), /no son correctos/);
	modificarUsuario(db, owner, usuario.id, { estado: 'inactivo' });
	assert.equal(usuarioDeSesion(db, token), null);
});

test('quien entró por WhatsApp puede elegir otra contraseña sin la actual, una vez y por un rato', async () => {
	const { db } = preparar();
	const { usuario } = await registrado(db);
	const entrar = () => {
		const { codigo, secreto } = iniciarLogin(db);
		confirmarLogin(db, codigo, nuevo);
		const r = completarLogin(db, secreto);
		return r.estado === 'listo' ? r.token : assert.fail();
	};
	const token = entrar();
	await cambiarClave(db, usuario, { clave: 'nueva' }, token);
	assert.ok(await entrarConClave(db, 'Nuevo', 'nueva'));
	assert.equal(pideClaveActual(db, usuario, token), true);
	const vencida = entrar();
	assert.equal(pideClaveActual(db, usuario, vencida), false);
	db.prepare('UPDATE sesiones SET sin_clave_hasta = ?').run(Date.now() - 1);
	await assert.rejects(cambiarClave(db, usuario, { clave: 'otra más' }, vencida), /actual no es correcta/);
});

test('límite de intentos: corta al llegar al máximo y se libera con el tiempo', () => {
	const l = new LimiteIntentos(2, 10);
	assert.deepEqual([0, 1, 2, 3, 11].map((t) => l.permitir('a', t)), [true, true, false, false, true]);
	assert.ok(l.permitir('b', 3));
	l.olvidar('a');
	assert.ok(l.permitir('a', 11));
});
