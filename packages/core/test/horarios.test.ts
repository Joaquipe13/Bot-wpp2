import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, asignarTopero, borrarEvento, buscarUsuario, cicloACargar, cicloDe, ciclosConHorario, clasesDelDia, crearEvento, crearTopero, crearUsuario, dejarMateria,
	diaDeSemana, esFecha, guardarConfig, guardarHorario, leerConfig, listarEventos, listarMaterias, miHorario, leerModulos,
	motivoSinTop, sumarDias, toperosConHorario, versionesDelCiclo,
} from '../src';

// 2027-03-15 es lunes.
const LUNES = '2027-03-15';
const fisica = { materia: 'Física', dia: 1, inicio: '08:00', modulos: 3 };
const algebra = { materia: 'Álgebra', dia: 2, inicio: '08:45', modulos: 2 };

function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: 'a', rol: 'admin', estado: 'activo' });
	const sinTopero = crearUsuario(db, { nombre: 'ana', jid: 'b', estado: 'activo' });
	const topero = crearTopero(db, 'Ana');
	asignarTopero(db, sinTopero.id, topero.id);
	return { db, admin, sinTopero, ana: buscarUsuario(db, { id: sinTopero.id })!, toperoId: topero.id };
}
const materias = (clases: Array<{ materia: string }>) => clases.map((c) => c.materia);

test('fechas', () => {
	assert.equal(diaDeSemana(LUNES), 1);
	assert.equal(sumarDias('2027-02-28', 1), '2027-03-01');
	assert.ok(esFecha('2028-02-29') && !esFecha('2027-02-29') && !esFecha('2027-13-01') && !esFecha('hoy'));
});

test('horas cátedra: en orden, y solo la última pasa la medianoche', () => {
	assert.deepEqual(leerModulos('22:40-23:25,  23:25 - 00:10'), [{ inicio: '22:40', fin: '23:25' }, { inicio: '23:25', fin: '00:10' }]);
	for (const mal of ['', '10-11', '08:00-08:45, 08:30-09:15', '23:25-00:10, 08:00-08:45', '08:00-08:45-09:30']) {
		assert.throws(() => leerModulos(mal), /Las horas cátedra/, mal);
	}
	const { db, admin } = preparar();
	assert.throws(() => guardarConfig(db, admin, { modulos: '10-11' }), /Las horas cátedra/);
	assert.equal(guardarConfig(db, admin, { modulos: '08:00-08:45' }).modulos, '08:00-08:45');
});

test('cambiar el horario no toca los días anteriores', () => {
	const { db, ana, toperoId } = preparar();
	guardarHorario(db, ana, [fisica, algebra], LUNES);
	guardarHorario(db, ana, [algebra], sumarDias(LUNES, 7));
	assert.deepEqual(materias(clasesDelDia(db, toperoId, LUNES)), ['Física']);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(LUNES, 7)), []);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(LUNES, -7)), []);
	// Guardar dos veces el mismo día reemplaza.
	guardarHorario(db, ana, [fisica], sumarDias(LUNES, 7));
	assert.deepEqual(materias(miHorario(db, ana, sumarDias(LUNES, 7))), ['Física']);
});

test('las materias se comparten aunque se escriban distinto', () => {
	const { db, ana } = preparar();
	guardarHorario(db, ana, [fisica, { ...fisica, dia: 3, materia: ' FISICA ' }], LUNES);
	assert.deepEqual(listarMaterias(db), ['Física']);
});

test('rechaza horarios imposibles sin perder el anterior', () => {
	const { db, ana, sinTopero } = preparar();
	guardarHorario(db, ana, [fisica], LUNES);
	const malos = [
		[fisica, { ...algebra, dia: 1 }], // se pisan
		[{ ...fisica, inicio: '08:10' }],
		[{ ...fisica, dia: 0 }],
		[{ ...fisica, modulos: 99 }],
		[{ ...fisica, modulos: 0 }],
		[{ ...fisica, materia: ' ' }],
	];
	for (const clases of malos) assert.throws(() => guardarHorario(db, ana, clases, LUNES));
	assert.deepEqual(materias(miHorario(db, ana, LUNES)), ['Física']);
	assert.throws(() => guardarHorario(db, sinTopero, [fisica], LUNES), /topero asignado/);
});

test('dejar una materia: figura ese día y después desaparece', () => {
	const { db, ana, toperoId } = preparar();
	const proximo = sumarDias(LUNES, 7);
	const { materiaId } = guardarHorario(db, ana, [fisica, algebra], LUNES)[0]!;
	assert.throws(() => dejarMateria(db, ana, materiaId, sumarDias(LUNES, 1), LUNES), /no tenés esa materia/);
	assert.throws(() => dejarMateria(db, ana, materiaId, sumarDias(LUNES, -7), LUNES), /desde ayer/);

	dejarMateria(db, ana, materiaId, proximo, LUNES);
	assert.equal(clasesDelDia(db, toperoId, LUNES)[0]!.dejadaEl, proximo);
	assert.equal(clasesDelDia(db, toperoId, proximo)[0]!.dejadaEl, proximo);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);

	// Guardar el horario antes de esa fecha no deshace la baja.
	guardarHorario(db, ana, [fisica, algebra], sumarDias(LUNES, 2));
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);
	// Recursarla más adelante sí la trae de vuelta, sin cambiar lo anterior.
	guardarHorario(db, ana, [fisica], sumarDias(proximo, 100));
	assert.equal(clasesDelDia(db, toperoId, sumarDias(proximo, 105)).length, 1);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);
});

test('dejar una materia se puede deshacer', () => {
	const { db, ana, toperoId } = preparar();
	const { materiaId } = guardarHorario(db, ana, [fisica], LUNES)[0]!;
	dejarMateria(db, ana, materiaId, LUNES, LUNES);
	dejarMateria(db, ana, materiaId, null, sumarDias(LUNES, 1));
	assert.equal(clasesDelDia(db, toperoId, sumarDias(LUNES, 7))[0]!.dejadaEl, null);
});

test('calendario: solo hay top en cursada y sin feriado, paro, mesa ni receso', () => {
	const { db, admin, ana } = preparar();
	assert.equal(motivoSinTop(db, LUNES)?.tipo, 'fuera-de-cursada');
	crearEvento(db, admin, { tipo: 'cuatrimestre', desde: '2027-03-15', hasta: '2027-07-03', descripcion: '1.º' });
	assert.equal(motivoSinTop(db, LUNES), null);
	const paro = crearEvento(db, admin, { tipo: 'paro', desde: LUNES, hasta: '2027-03-16', descripcion: ' Docente ' });
	assert.deepEqual(motivoSinTop(db, '2027-03-16'), { tipo: 'paro', descripcion: 'Docente' });
	assert.equal(motivoSinTop(db, '2027-03-17'), null);
	borrarEvento(db, admin, paro.id);
	assert.equal(motivoSinTop(db, LUNES), null);
	assert.throws(() => crearEvento(db, admin, { tipo: 'paro', desde: LUNES, hasta: '2027-03-01', descripcion: '' }), /anterior/);
	assert.equal(listarEventos(db, 2027).length, 1);
	assert.equal(listarEventos(db, 2028).length, 0);
	assert.equal(leerModulos(leerConfig(db).modulos).length, 21);
});

test('cada ciclo, de marzo a febrero, tiene su horario', () => {
	assert.deepEqual(['2027-02-28', '2027-03-01', '2027-12-31', '2028-01-10'].map(cicloDe), [2026, 2027, 2027, 2027]);
	const { db, admin, ana, toperoId } = preparar();
	guardarHorario(db, ana, [fisica], LUNES);
	guardarHorario(db, ana, [algebra], '2027-08-02');
	assert.deepEqual(versionesDelCiclo(db, toperoId, 2027), [LUNES, '2027-08-02']);
	assert.deepEqual(materias(miHorario(db, ana, '2028-02-29')), ['Álgebra']);
	assert.deepEqual(miHorario(db, ana, '2028-03-01'), []); // en marzo se arranca de cero
	assert.deepEqual([toperosConHorario(db, 2027).length, toperosConHorario(db, 2028).length, toperosConHorario(db, 2026).length], [1, 0, 0]);

	// Terminado el segundo cuatrimestre, lo que se carga es el del ciclo que viene.
	const cuatri = (desde: string, hasta: string) => crearEvento(db, admin, { tipo: 'cuatrimestre', desde, hasta, descripcion: '' });
	cuatri('2027-03-15', '2027-07-03');
	assert.equal(cicloACargar(db, '2027-07-10'), 2027);
	cuatri('2027-08-02', '2027-11-20');
	assert.deepEqual([cicloACargar(db, '2027-11-20'), cicloACargar(db, '2027-11-21')], [2027, 2028]);
	assert.deepEqual(materias(guardarHorario(db, ana, [fisica], '2028-01-10')), ['Física']);
	assert.deepEqual(versionesDelCiclo(db, toperoId, 2028), ['2028-03-01']);
	assert.deepEqual(materias(miHorario(db, ana, '2028-01-10')), ['Álgebra']);
	assert.deepEqual(ciclosConHorario(db), [2027, 2028]);
	// Guardar un horario vacío no alcanza para participar.
	guardarHorario(db, ana, [], '2028-01-11');
	assert.equal(toperosConHorario(db, 2028).length, 0);
});
