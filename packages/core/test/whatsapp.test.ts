import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, anotarEstado, anotarRiesgo, calcularRiesgo, completarTelefonoBot, contar, crearUsuario, DIA_MS, guardarConfig, historialDeWhatsapp, HORA_MS,
	leerConfig, limpiarRegistro, nivelDe, permisoParaResponder, registrarWhatsapp, type Db, type TipoRegistro,
} from '../src';

const AHORA = new Date('2027-01-08T18:00:00').getTime();
const anotar = (db: Db, tipo: TipoRegistro, veces: number, hace = 0) => {
	for (let i = 0; i < veces; i++) registrarWhatsapp(db, tipo, { momento: AHORA - hace });
};
const senial = (db: Db, clave: string) => calcularRiesgo(db, AHORA).seniales.find((s) => s.clave === clave)!.valor;

test('sin actividad está en verde y puede contestar', () => {
	const db = abrirBase(':memory:');
	assert.deepEqual([calcularRiesgo(db, AHORA).indice, calcularRiesgo(db, AHORA).nivel], [0, 'verde']);
	assert.deepEqual(permisoParaResponder(db, AHORA), { ok: true, esperaMs: 1000 });
	assert.deepEqual([49, 50, 79, 80].map(nivelDe), ['verde', 'amarillo', 'amarillo', 'rojo']);
});

test('el índice es el de la peor señal', () => {
	const db = abrirBase(':memory:');
	anotar(db, 'desconexion', 5, HORA_MS);
	assert.equal(calcularRiesgo(db, AHORA).indice, 20);
	anotar(db, 'rechazado', 1, HORA_MS);
	assert.deepEqual([calcularRiesgo(db, AHORA).indice, calcularRiesgo(db, AHORA).nivel], [55, 'amarillo']);
	assert.equal(senial(db, 'desconexiones'), 20);
	// Lo de ayer ya no cuenta.
	assert.equal(calcularRiesgo(db, AHORA + DIA_MS).indice, 0);
});

test('una sanción lo deja en rojo y baja de a poco', () => {
	const db = abrirBase(':memory:');
	anotar(db, 'sancion', 1);
	const en = (dias: number) => calcularRiesgo(db, AHORA + dias * DIA_MS).nivel;
	assert.deepEqual([en(0), en(2), en(12)], ['rojo', 'amarillo', 'verde']);
});

test('restringida no manda nada hasta que termina', () => {
	const db = abrirBase(':memory:');
	anotarEstado(db, 'restriccion', { hasta: AHORA + HORA_MS, tipo: 'reachout' });
	assert.equal(calcularRiesgo(db, AHORA).nivel, 'rojo');
	assert.equal(permisoParaResponder(db, AHORA).ok, false);
	assert.equal(permisoParaResponder(db, AHORA + 2 * HORA_MS).ok, true);
});

test('cupo de chats nuevos que informa WhatsApp', () => {
	const db = abrirBase(':memory:');
	anotarEstado(db, 'cupo', { usados: 10, total: 100, aviso: 'ninguno' });
	assert.equal(senial(db, 'cupo'), 7);
	anotarEstado(db, 'cupo', { usados: 10, total: 100, aviso: 'segundo' });
	assert.equal(calcularRiesgo(db, AHORA).nivel, 'rojo');
});

test('límites por minuto, hora y día', () => {
	const db = abrirBase(':memory:');
	anotar(db, 'respuesta', 15);
	assert.match((permisoParaResponder(db, AHORA) as { motivo: string }).motivo, /minuto/);
	assert.equal(permisoParaResponder(db, AHORA + 61_000).ok, true);
	const owner = crearUsuario(db, { nombre: 'o', jid: 'o', rol: 'owner', estado: 'activo' });
	guardarConfig(db, owner, { mensajesPorHora: 15 });
	assert.match((permisoParaResponder(db, AHORA + 61_000) as { motivo: string }).motivo, /hora/);
	// Cerca del tope va más despacio; en rojo, además, le queda la mitad.
	assert.equal(senial(db, 'volumen'), 70);
	guardarConfig(db, owner, { mensajesPorHora: 200 });
	anotar(db, 'desconexion', 20);
	anotar(db, 'respuesta', 0);
	assert.equal(calcularRiesgo(db, AHORA + 61_000).nivel, 'rojo');
	assert.deepEqual(permisoParaResponder(db, AHORA + 61_000), { ok: true, esperaMs: 2000 });
});

test('historial por día y limpieza a los 30', () => {
	const db = abrirBase(':memory:');
	anotar(db, 'respuesta', 3);
	anotar(db, 'aviso', 1);
	anotar(db, 'respuesta', 2, DIA_MS);
	anotar(db, 'respuesta', 1, 40 * DIA_MS);
	anotarRiesgo(db, AHORA);
	const dias = historialDeWhatsapp(db, 3, AHORA);
	assert.deepEqual(dias.map((d) => [d.fecha, d.mensajes]), [['2027-01-06', 0], ['2027-01-07', 2], ['2027-01-08', 4]]);
	assert.deepEqual(dias.map((d) => d.indice), [null, null, 15]);
	limpiarRegistro(db, AHORA);
	assert.equal(contar(db, ['respuesta'], 0), 5);
});

test('el teléfono del bot se completa solo una vez', () => {
	const db = abrirBase(':memory:');
	completarTelefonoBot(db, 'abc');
	assert.equal(leerConfig(db).telefonoBot, '');
	completarTelefonoBot(db, '5493410000000');
	completarTelefonoBot(db, '5493410999999');
	assert.equal(leerConfig(db).telefonoBot, '5493410000000');
});
