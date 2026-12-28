import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, asignarTopero, buscarUsuario, campeones, crearEvento, crearTopero, crearUsuario, diasDelTorneo, estadisticas, evolucion,
	exigirParticipantes, finalesDelAnio, guardarHorario, listarTorneos,
	puntosPala, tablasAntipala, tablasPala, torneoActual, type Db, type TipoEvento,
} from '../src';

const HOY = '2027-12-01';

// 2027-03-15 y 2027-08-02 son lunes.
function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: 'a', rol: 'admin', estado: 'activo' });
	const evento = (tipo: TipoEvento, desde: string, hasta = desde) => crearEvento(db, admin, { tipo, desde, hasta, descripcion: '' });
	evento('cuatrimestre', '2027-03-15', '2027-03-26');
	evento('cuatrimestre', '2027-08-02', '2027-08-06');
	evento('paro', '2027-03-16');
	evento('feriado', '2027-03-24');
	const ids = Object.fromEntries(['Ana', 'Beto', 'Caro'].map((n) => [n, crearTopero(db, n).id]));
	return { db, evento, ids };
}
function top(db: Db, ids: Record<string, number>, fecha: string, nombres: string[]) {
	const { lastInsertRowid } = db.prepare('INSERT INTO top_diarios (date_top) VALUES (?)').run(fecha);
	nombres.forEach((n, i) =>
		db.prepare('INSERT INTO top_diario_toperos (top_diario_id, topero_id, posicion, points) VALUES (?, ?, ?, ?)').run(lastInsertRowid, ids[n], i + 1, nombres.length - i)
	);
}
const final = (db: Db, id: number, fecha: string, nota: number | null) =>
	db.prepare('INSERT INTO finales (topero_id, date_top, nota, materia, points) VALUES (?, ?, ?, ?, ?)').run(id, fecha, nota, 'X', puntosPala(nota));
const resumen = (filas: Array<{ puesto: number; nombre: string; puntos: number }>) => filas.map((f) => `${f.puesto} ${f.nombre} ${f.puntos}`);

test('puntos pala según la nota', () => {
	assert.deepEqual([null, 2, 6, 7, 8, 9, 10].map(puntosPala), [1, 1, 3, 3, 4, 4, 5]);
});

test('antipala = tops menos finales, y los finales cuentan hasta que empieza el cuatrimestre siguiente', () => {
	const { db, ids } = preparar();
	top(db, ids, '2027-03-15', ['Ana', 'Beto', 'Caro']);
	top(db, ids, '2027-03-17', ['Beto', 'Ana', 'Caro']);
	top(db, ids, '2027-08-02', ['Caro', 'Ana', 'Beto']);
	final(db, ids.Ana!, '2027-08-01', 8);
	final(db, ids.Beto!, '2027-08-02', null);
	const antipala = tablasAntipala(db, 2027, HOY);
	assert.deepEqual(resumen(antipala.Apertura), ['1 Beto 5', '2 Caro 2', '3 Ana 1']);
	assert.deepEqual(resumen(antipala.Clausura), ['1 Caro 3', '2 Ana 2', '3 Beto 0']);
	assert.deepEqual(resumen(antipala.Anual), ['1 Beto 5', '1 Caro 5', '3 Ana 3']);
	assert.deepEqual(resumen(tablasPala(db, 2027, HOY).Anual), ['1 Ana 4', '2 Beto 1', '3 Caro 0']);
	assert.equal(finalesDelAnio(db, 2027, HOY).length, 2);
	assert.deepEqual(tablasAntipala(db, 2026, HOY), { Apertura: [], Clausura: [], Anual: [] });
	const { fechas, series } = evolucion(db, listarTorneos(db, HOY), HOY);
	assert.ok(fechas.includes('2027-08-01'));
	assert.deepEqual(series.map((s) => [s.nombre, s.puntos.at(-1), s.puestos.at(-1)]), [['Ana', 3, 3], ['Beto', 5, 1], ['Caro', 5, 2]]);
});

test('estadísticas: clase, sin top, paros y lo que falta', () => {
	const { db, ids } = preparar();
	top(db, ids, '2027-03-15', ['Ana', 'Beto', 'Caro']);
	const [apertura] = listarTorneos(db, '2027-03-19');
	const { total, porDia } = estadisticas(diasDelTorneo(db, apertura!, '2027-03-19'));
	assert.deepEqual(total, { clase: 3, sinTop: 2, paro: 1, mesa: 0, feriado: 1, receso: 0, restantes: 5 });
	assert.deepEqual([porDia[0]!.clase, porDia[0]!.restantes, porDia[1]!.paro], [1, 1, 1]);
});

test('campeones: solo de torneos terminados', () => {
	const { db, evento, ids } = preparar();
	db.prepare("INSERT INTO titulos_viejos (anio, torneo, topero_id) VALUES (2023, 'Top Antipala 2023', ?)").run(ids.Caro);
	top(db, ids, '2027-03-15', ['Ana', 'Beto', 'Caro']);
	const ver = () => campeones(db, '2028-03-13').titulos.map((t) => `${t.torneo}: ${t.campeones.join()}`);
	assert.deepEqual(ver(), [
		'Top Antipala 2023: Caro',
		'Top Antipala 2027 Apertura: Ana', 'Top Pala 2027 Apertura: ',
		'Top Antipala 2027 Clausura: ', 'Top Pala 2027 Clausura: ', 'Top Antipala 2027: ', 'Top Pala 2027: ',
	]);
	evento('cuatrimestre', '2028-03-13', '2028-07-01');
	assert.ok(ver().includes('Top Antipala 2027: Ana'));
	assert.deepEqual(campeones(db, '2028-03-13').historica[0], { puesto: 1, nombre: 'Ana', titulos: 2 });
	assert.equal(torneoActual(db, '2028-03-12')?.nombre, 'Clausura');
	assert.equal(torneoActual(db, '2027-01-01'), null);
});

test('participan los que cargaron su horario ese año', () => {
	const { db, ids } = preparar();
	const quienes = (...nombres: string[]) => nombres.map((nombre) => ({ id: ids[nombre]!, nombre }));
	top(db, ids, '2027-03-15', ['Ana', 'Beto']);
	final(db, ids.Beto!, '2027-03-18', 8);
	exigirParticipantes(db, quienes('Ana', 'Caro'), '2027-03-17'); // nadie cargó: vale cualquiera
	for (const nombre of ['Ana', 'Caro']) {
		const { id } = crearUsuario(db, { nombre, jid: nombre, estado: 'activo' });
		asignarTopero(db, id, ids[nombre]!);
		guardarHorario(db, buscarUsuario(db, { id })!, [{ materia: 'X', dia: 1, inicio: '08:00', modulos: 1 }], '2027-03-10');
	}
	assert.deepEqual(resumen(tablasAntipala(db, 2027, HOY).Apertura), ['1 Ana 2', '2 Caro 0']);
	assert.deepEqual(resumen(tablasPala(db, 2027, HOY).Anual), ['1 Ana 0', '1 Caro 0']);
	assert.deepEqual(finalesDelAnio(db, 2027, HOY), []);
	assert.deepEqual(evolucion(db, listarTorneos(db, HOY), HOY).series.map((s) => s.nombre), ['Ana', 'Caro']);
	exigirParticipantes(db, quienes('Ana', 'Caro'), '2027-03-17');
	assert.throws(() => exigirParticipantes(db, quienes('Ana', 'Beto'), '2027-03-17'), /Beto no participa del top 2027/);
	exigirParticipantes(db, quienes('Beto'), '2027-01-01'); // antes del torneo no hay nada que controlar
});
