import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, asignarTopero, crearEvento, crearTopero, crearUsuario, finalesDeTopero, guardarGrupos, guardarMensaje, manoAMano, perfilDeTopero, puntosPala, resumenDelMes, type Db,
} from '../src';

// 2027-03-15 es lunes.
function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: 'a', rol: 'admin', estado: 'activo' });
	crearEvento(db, admin, { tipo: 'cuatrimestre', desde: '2027-03-15', hasta: '2027-07-02', descripcion: '' });
	crearEvento(db, admin, { tipo: 'cuatrimestre', desde: '2027-08-02', hasta: '2027-11-26', descripcion: '' });
	const [ana, beto, caro] = ['Ana', 'Beto', 'Caro'].map((n) => crearTopero(db, n)) as [any, any, any];
	top(db, '2027-03-15', [ana, beto, caro]);
	top(db, '2027-03-16', [beto, ana]);
	top(db, '2027-03-17', []);
	top(db, '2027-03-19', [ana, caro]);
	top(db, '2027-04-05', [caro, beto]);
	top(db, '2027-08-02', [ana, beto]);
	return { db, admin, ana, beto, caro };
}
function top(db: Db, fecha: string, quienes: Array<{ id: number }>) {
	const { lastInsertRowid } = db.prepare('INSERT INTO top_diarios (date_top) VALUES (?)').run(fecha);
	quienes.forEach((q, i) => db.prepare('INSERT INTO top_diario_toperos (top_diario_id, topero_id, posicion, points) VALUES (?, ?, ?, ?)').run(lastInsertRowid, q.id, i + 1, quienes.length - i));
}
const final = (db: Db, id: number, fecha: string, nota: number | null, estimada = 0) =>
	db.prepare('INSERT INTO finales (topero_id, date_top, nota, points, fecha_estimada) VALUES (?, ?, ?, ?, ?)').run(id, fecha, nota, puntosPala(nota), estimada);

test('el perfil junta títulos, rachas y el puesto en cada torneo', () => {
	const { db, ana, beto, caro } = preparar();
	const perfil = perfilDeTopero(db, ana, '2027-08-10');
	assert.deepEqual([perfil.entro, perfil.primero, perfil.racha, perfil.porDia], [4, 3, 3, [2, 1, 0, 0, 1, 0]], 'el día sin nadie no corta la racha');
	assert.deepEqual(perfil.titulos, ['Top Antipala 2027 Apertura']);
	assert.deepEqual(perfil.torneos, [
		{ torneo: 'Apertura 2027', enJuego: false, puesto: 1, compiten: 3, puntos: 6 },
		{ torneo: 'Clausura 2027', enJuego: true, puesto: 1, compiten: 2, puntos: 2 },
	]);
	assert.equal(perfilDeTopero(db, caro, '2027-08-10').torneos.length, 1);
	assert.deepEqual(manoAMano(db, ana.id, beto.id), { uno: 2, otro: 1 });
	assert.deepEqual(manoAMano(db, beto.id, ana.id), { uno: 1, otro: 2 });
	assert.deepEqual(perfilDeTopero(db, crearTopero(db, 'Nuevo'), '2027-08-10'), { titulos: [], entro: 0, primero: 0, racha: 0, porDia: [0, 0, 0, 0, 0, 0], torneos: [] });
});

test('los finales de un topero: el promedio es solo de los que tienen nota', () => {
	const { db, ana, beto } = preparar();
	final(db, ana.id, '2027-05-10', 8);
	final(db, ana.id, '2027-05-20', 4);
	final(db, ana.id, '2027-05-21', null);
	assert.deepEqual(finalesDeTopero(db, ana.id), { rendidos: 3, aprobados: 1, promedio: 6 });
	assert.deepEqual(finalesDeTopero(db, beto.id), { rendidos: 0, aprobados: 0, promedio: null });
});

test('el resumen del mes junta el top, los finales y el chat de los toperos', () => {
	const { db, ana, beto } = preparar();
	final(db, ana.id, '2027-03-20', 8);
	final(db, beto.id, '2027-03-21', 2);
	final(db, beto.id, '2027-03-22', 10, 1);
	const vacio = resumenDelMes(db, '2027-06', '2027-06-10');
	assert.deepEqual(vacio, { tops: 0, top: [], finales: [], juntadas: 0, chat: null });
	const usuario = crearUsuario(db, { nombre: 'ana', jid: 'lid0', estado: 'activo' });
	asignarTopero(db, usuario.id, ana.id);
	guardarGrupos(db, [{ jid: '5@g.us', nombre: 'Grupo', personas: 3 }]);
	['asado el viernes', 'asado 😂', 'dale'].forEach((texto, i) =>
		guardarMensaje(db, { waId: `W${i}`, grupo: '5@g.us', autor: { jid: 'lid0' }, momento: new Date(`2027-03-1${i < 2 ? 5 : 6}T10:0${i}:00`).getTime() / 1000, tipo: 'texto', texto })
	);
	guardarMensaje(db, { waId: 'X', grupo: '5@g.us', autor: { jid: 'sin-topero' }, momento: new Date('2027-03-15T10:00:00').getTime() / 1000, tipo: 'texto', texto: 'hola' });
	const marzo = resumenDelMes(db, '2027-03', '2027-03-31');
	assert.equal(marzo.tops, 3, 'el día que no entró nadie no es un top');
	assert.deepEqual(marzo.top.map((f) => `${f.puesto} ${f.nombre} ${f.puntos} ${f.primero}`), ['1 Ana 6 2', '2 Beto 4 1', '3 Caro 2 0']);
	assert.deepEqual(marzo.finales, [{ nombre: 'Ana', rendidos: 1, aprobados: 1 }, { nombre: 'Beto', rendidos: 1, aprobados: 0 }], 'sin el que no se sabe de qué día es');
	assert.deepEqual(marzo.chat, { mensajes: 3, stickers: 0, fotos: 0, audios: 0, hablan: [{ nombre: 'Ana', mensajes: 3 }], palabra: 'asado', emoji: '😂', mejorDia: { fecha: '2027-03-15', n: 2 } });
	assert.throws(() => resumenDelMes(db, '2027-13', '2027-03-31'), /no existe/);
});
