import assert from 'assert/strict';
import { test } from 'node:test';
import {
	aplicarVotos, calcularTop, ClaseDelDia, encuestasPendientes, Participante, puestosFinales, tamanioDelTop,
} from '../src/top/calcular';

const fue = (horas: number): ClaseDelDia => ({ horas, estado: 'asistida' });
const falto = (horas: number): ClaseDelDia => ({ horas, estado: 'faltada' });
const suspendida = (horas: number): ClaseDelDia => ({ horas, estado: 'suspendida' });
const p = (id: number, ...clases: ClaseDelDia[]): Participante => ({ id, clases });

function top(participantes: Participante[]) {
	const r = calcularTop(participantes);
	assert.ok(r.hayTop);
	return r;
}
const orden = (participantes: Participante[]) => top(participantes).bloques.map((b) => b.candidatos);

test('sin faltas no hay top, aunque alguien no tenga clases', () => {
	assert.deepEqual(calcularTop([p(1, fue(4)), p(2), p(3, fue(2))]), { hayTop: false, motivo: 'sin-faltas' });
});

test('paro, feriado o mesa: no hay top aunque falten', () => {
	assert.deepEqual(calcularTop([p(1, falto(4)), p(2), p(3)], true), { hayTop: false, motivo: 'dia-sin-top' });
});

test('tamaño según cuántos faltaron', () => {
	const esperado = [null, 3, 3, 3, 5, 5, 7, 7, 10, 10, 10, 10, 10];
	assert.deepEqual(esperado.map((_, n) => tamanioDelTop(n, 13)), esperado);
});

test('si no alcanza la gente baja al tamaño que se llena', () => {
	assert.equal(tamanioDelTop(8, 9), 9);
	assert.equal(tamanioDelTop(6, 9), 7);
	assert.equal(tamanioDelTop(8, 8), 7);
	assert.equal(tamanioDelTop(1, 2), null);
});

test('primero los que faltaron, aunque hayan cursado más', () => {
	const ana = p(1, fue(9), falto(1));
	const beto = p(2, fue(2), falto(3));
	const caro = p(3, fue(2));
	assert.deepEqual(orden([ana, beto, caro]), [[2], [1], [3]]);
});

test('mismas horas cursadas: va primero el que más faltó', () => {
	assert.deepEqual(orden([p(1, fue(3), falto(2)), p(2, fue(3), falto(7)), p(3, fue(1))]), [[2], [1], [3]]);
});

test('dejar una materia es top 1, y entre dos va el que menos cursó', () => {
	const a = { ...p(1, fue(6), falto(2)), dejoMateriaHoy: true };
	const b = { ...p(2, fue(4), falto(2)), dejoMateriaHoy: true };
	assert.deepEqual(orden([p(3, falto(10)), a, b]), [[2], [1], [3]]);
});

test('una clase suspendida no cuenta como cursada ni como faltada', () => {
	assert.equal(calcularTop([p(1, suspendida(4)), p(2, fue(2)), p(3, fue(2))]).hayTop, false);
	assert.deepEqual(orden([p(1, suspendida(4), fue(1)), p(2, fue(2)), p(3, falto(2))]), [[3], [1], [2]]);
});

test('la clase que nadie cargó cuenta como faltada', () => {
	assert.deepEqual(orden([p(1, { horas: 4 }), p(2, fue(2)), p(3, fue(3))]), [[1], [2], [3]]);
});

test('encuesta para entrar: uno falta y cuatro sin clases pelean dos lugares', () => {
	const r = top([p(1, falto(3)), p(2), p(3), p(4), p(5), p(6, fue(4))]);
	const [encuesta] = encuestasPendientes(r.bloques);
	assert.deepEqual(encuesta, { desde: 2, lugares: 2, candidatos: [2, 3, 4, 5] });
	assert.throws(() => puestosFinales(r.tamanio, r.bloques));

	const definidos = aplicarVotos(encuesta!, new Map([[4, 5], [2, 3], [3, 1]]));
	assert.deepEqual(puestosFinales(r.tamanio, [r.bloques[0]!, ...definidos]), [
		{ id: 1, posicion: 1, puntos: 3 },
		{ id: 4, posicion: 2, puntos: 2 },
		{ id: 2, posicion: 3, puntos: 1 },
	]);
});

test('puede haber dos encuestas: una por el orden y otra por entrar', () => {
	const r = top([p(1, falto(3)), p(2, falto(3)), p(3), p(4)]);
	assert.deepEqual(encuestasPendientes(r.bloques), [
		{ desde: 1, lugares: 2, candidatos: [1, 2] },
		{ desde: 3, lugares: 1, candidatos: [3, 4] },
	]);
});

test('si empatan los que quedan afuera no hace falta encuesta', () => {
	const r = top([p(1, falto(3)), p(2), p(3, fue(1)), p(4, fue(5)), p(5, fue(5))]);
	assert.deepEqual(encuestasPendientes(r.bloques), []);
});

test('una encuesta empatada sigue pendiente solo donde importa', () => {
	const bloque = { desde: 1, lugares: 2, candidatos: [1, 2, 3, 4] };
	assert.deepEqual(aplicarVotos(bloque, new Map([[1, 4], [2, 2], [3, 2]])), [
		{ desde: 1, lugares: 1, candidatos: [1] },
		{ desde: 2, lugares: 1, candidatos: [2, 3] },
	]);
});
