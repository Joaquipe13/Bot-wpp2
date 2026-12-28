import './preparar';
import { abrirBase, contar, leerEstado, type Db } from '@top/core';
import assert from 'assert/strict';
import { test } from 'node:test';
import { leerDia, leerHora } from '../src/dias';
import { anotarCupo, anotarRestriccion } from '../src/whatsapp/conexion';
import { Emisor } from '../src/whatsapp/emisor';
import { decidir } from '../src/whatsapp/reconexion';
import { db as delBot } from '../src/db';

const SEGUNDO = 1000;

test('reconexión: cada vez espera más, y con la cuenta sancionada no insiste', () => {
	const esperas = [1, 2, 3, 6, 7, 20].map((n) => (decidir(428, n, { azar: 0.5 }) as { esperaMs: number }).esperaMs / SEGUNDO);
	assert.deepEqual(esperas, [4, 8, 16, 128, 256, 300]);
	for (const codigo of [402, 403, 406]) assert.deepEqual(decidir(codigo, 0), { accion: 'detener', sancion: true });
	assert.equal(decidir(401, 0).accion, 'pedir-qr');
	assert.deepEqual(decidir(515, 5), { accion: 'reconectar', esperaMs: SEGUNDO });
	assert.deepEqual(decidir(440, 0), { accion: 'reconectar', esperaMs: 600 * SEGUNDO });
	assert.deepEqual(decidir(408, 9, { conSesion: false }), { accion: 'reconectar', esperaMs: 10 * SEGUNDO });
	assert.ok((decidir(undefined, 0) as { esperaMs: number }).esperaMs > 0);
});

function emisorDePrueba(db: Db) {
	const mandados: string[] = [];
	const esperas: number[] = [];
	const emisor = new Emisor(db, { dormir: async (ms) => void esperas.push(ms) });
	const sendMessage = async (_chat: string, contenido: { text: string }) => {
		if (contenido.text === 'falla') throw new Error('se cortó');
		mandados.push(contenido.text);
		return { key: { id: `id-${contenido.text}` } };
	};
	emisor.conectar({ sendMessage } as never);
	return { emisor, mandados, esperas, mandar: (text: string) => emisor.mandar('respuesta', '1@g.us', { text }) };
}

test('emisor: de a uno, separados, y uno que falla no frena al resto', async () => {
	const db = abrirBase(':memory:');
	const { mandados, esperas, mandar } = emisorDePrueba(db);
	const [uno, falla, dos] = await Promise.allSettled([mandar('uno'), mandar('falla'), mandar('dos')]);
	assert.deepEqual(mandados, ['uno', 'dos']);
	assert.deepEqual([uno!.status, falla!.status, dos!.status], ['fulfilled', 'rejected', 'fulfilled']);
	assert.equal((uno as PromiseFulfilledResult<string>).value, 'id-uno');
	assert.ok(esperas.length === 2 && esperas.every((ms) => ms > 500 && ms <= 1000));
	assert.equal(contar(db, ['respuesta'], 0), 3);
});

test('emisor: sin conexión, con mucha cola o pasado del límite no manda, y queda anotado', async () => {
	const db = abrirBase(':memory:');
	const { emisor, mandados, mandar } = emisorDePrueba(db);
	const todos = await Promise.all(Array.from({ length: 20 }, (_, i) => mandar(String(i))));
	// 15 es el largo de la cola y también el máximo por minuto.
	assert.deepEqual([mandados.length, todos.filter((id) => id === null).length], [15, 5]);
	assert.equal(await mandar('otro'), null);
	assert.equal(contar(db, ['descartado'], 0), 6);
	db.prepare('DELETE FROM whatsapp_registro').run();
	emisor.conectar(null);
	assert.equal(await mandar('nadie'), null);
	assert.equal(contar(db, ['respuesta'], 0), 0);
});

test('lo que informa WhatsApp de la cuenta', () => {
	anotarRestriccion({ isActive: true, timeEnforcementEnds: new Date(5000), enforcementType: 'WEB_COMPANION_ONLY' as never });
	anotarRestriccion({ isActive: true, timeEnforcementEnds: new Date(9000) });
	assert.equal(leerEstado(delBot).restriccion?.hasta, 9000);
	assert.equal(contar(delBot, ['sancion'], 0), 1);
	anotarRestriccion({ isActive: false });
	assert.equal(leerEstado(delBot).restriccion, null);
	anotarCupo({ total_quota: -1, used_quota: -1 });
	assert.equal(leerEstado(delBot).cupo, null);
	anotarCupo({ total_quota: 100, used_quota: 40, capping_status: 'FIRST_WARNING' as never });
	assert.deepEqual(leerEstado(delBot).cupo, { usados: 40, total: 100, aviso: 'primero' });
});

test('días y horas escritos a mano', () => {
	const viernes = '2027-01-08';
	const atras = (t: string) => leerDia(t, viernes, 'atras');
	const adelante = (t: string) => leerDia(t, viernes, 'adelante');
	assert.deepEqual(['', 'hoy', ' AYER ', 'viernes', 'Miércoles', '5/1', '20/12', '5/1/2026'].map(atras), [
		viernes, viernes, '2027-01-07', viernes, '2027-01-06', '2027-01-05', '2026-12-20', '2026-01-05',
	]);
	assert.deepEqual(['hoy', 'mañana', 'viernes', 'sábado', 'jueves', '8/1', '9/1', '5/1'].map(adelante), [
		viernes, '2027-01-09', viernes, '2027-01-09', '2027-01-14', viernes, '2027-01-09', '2028-01-05',
	]);
	for (const mal of ['fruta', '31/2', '40/1', '5/13']) assert.throws(() => atras(mal));
	assert.deepEqual(['21', '21hs', '9:30', '9.05', '24', '21:60', 'x', ''].map(leerHora), ['21:00', '21:00', '09:30', '09:05', null, null, null, null]);
});
