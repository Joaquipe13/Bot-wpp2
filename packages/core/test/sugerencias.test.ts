import assert from 'assert/strict';
import { test } from 'node:test';
import { abrirBase, crearSugerencia, crearUsuario, listarSugerencias, misSugerencias, responderSugerencia } from '../src';

function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'Ada', jid: '1', rol: 'admin', estado: 'activo' });
	const ana = crearUsuario(db, { nombre: 'Ana', jid: '2', estado: 'activo' });
	return { db, admin, ana };
}

test('una anónima no le muestra a nadie quién la mandó, pero su autor ve la respuesta', () => {
	const { db, admin, ana } = preparar();
	crearSugerencia(db, '2', ' con nombre ');
	crearSugerencia(db, '2', 'sin nombre', { anonima: true });
	crearSugerencia(db, '99', 'desde el chat, sin usuario', { telefono: '549341' });
	crearUsuario(db, { nombre: '88', jid: '88', rol: 'invitado' }); // lo anotó el bot sin conocerlo
	crearSugerencia(db, '88', 'sin nombre todavía', { telefono: '549342' });
	const todas = listarSugerencias(db, admin);
	assert.deepEqual(todas.map((s) => [s.texto, s.autor]), [
		['sin nombre todavía', '+549342'],
		['desde el chat, sin usuario', '+549341'],
		['sin nombre', null],
		['con nombre', 'Ana'],
	]);
	assert.doesNotMatch(JSON.stringify(todas[2]), /Ana|"2"/);

	responderSugerencia(db, admin, todas[2]!.id, { estado: 'aceptada', respuesta: 'Dale' });
	const [anonima, conNombre] = misSugerencias(db, ana);
	assert.deepEqual([anonima!.estado, anonima!.respuesta, anonima!.respondidaPor], ['aceptada', 'Dale', 'Ada']);
	assert.equal(conNombre!.estado, 'pendiente');
	assert.deepEqual(misSugerencias(db, admin), []);
	assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM auditoria').all()), /Ana/);
});

test('responder: solo admins, con o sin decisión, y se puede cambiar', () => {
	const { db, admin, ana } = preparar();
	crearSugerencia(db, '2', 'idea');
	assert.throws(() => listarSugerencias(db, ana), /permiso/);
	assert.throws(() => responderSugerencia(db, ana, 1, { estado: 'aceptada', respuesta: '' }), /permiso/);
	assert.throws(() => responderSugerencia(db, admin, 1, { respuesta: ' ' }), /Escribí/);
	assert.throws(() => responderSugerencia(db, admin, 9, { respuesta: 'x' }), /no existe/);
	const ver = () => misSugerencias(db, ana).map((s) => [s.estado, s.respuesta])[0];
	responderSugerencia(db, admin, 1, { respuesta: '¿Cómo sería?' });
	assert.deepEqual(ver(), ['pendiente', '¿Cómo sería?']);
	responderSugerencia(db, admin, 1, { estado: 'rechazada', respuesta: '' });
	assert.deepEqual(ver(), ['rechazada', null]);
	assert.throws(() => crearSugerencia(db, '2', '  '), /Escribí/);
	assert.throws(() => crearSugerencia(db, '2', 'x'.repeat(2001)), /muy largo/);
});
