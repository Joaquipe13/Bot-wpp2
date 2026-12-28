import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, asignarTopero, borrarClase, borrarEvento, buscarUsuario, cicloACargar, cicloDe, ciclosConHorario, clasesDelDia, crearEvento, crearTopero,
	crearUsuario, cuatrimestreDe, dejarMateria, diaDeSemana, esFecha, guardarClase, guardarConfig, horarioDelCuatrimestre, leerConfig, leerModulos,
	listarEventos, horarioVigente, motivoSinTop, sumarDias, toperosConHorario, type Clase, type Db, type Usuario,
} from '../src';

// 2027-03-15 es lunes.
const LUNES = '2027-03-15';

function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: 'a', rol: 'admin', estado: 'activo' });
	const sinTopero = crearUsuario(db, { nombre: 'ana', jid: 'b', estado: 'activo' });
	const topero = crearTopero(db, 'Ana');
	asignarTopero(db, sinTopero.id, topero.id);
	const id = (nombre: string) => db.prepare('SELECT id FROM materias WHERE nombre = ?').pluck().get(nombre) as number;
	const fisica: Clase = { materiaId: id('Física I'), dia: 1, inicio: '08:00', modulos: 3, periodo: 'anual' };
	const algebra: Clase = { materiaId: id('Álgebra y Geometría Analítica'), dia: 2, inicio: '08:45', modulos: 2, periodo: 'anual' };
	const ana = buscarUsuario(db, { id: sinTopero.id })!;
	const cuatri = (desde: string, hasta: string) => crearEvento(db, admin, { tipo: 'cuatrimestre', desde, hasta, descripcion: '' });
	return { db, admin, sinTopero, ana, toperoId: topero.id, fisica, algebra, id, cuatri };
}
const miHorario = (db: Db, { topero }: Usuario, dia: string) => horarioVigente(db, topero!.id, dia);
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
	const { db, ana, toperoId, fisica, algebra } = preparar();
	const despues = sumarDias(LUNES, 7);
	guardarClase(db, ana, null, fisica, LUNES);
	guardarClase(db, ana, null, algebra, LUNES);
	borrarClase(db, ana, miHorario(db, ana, despues)[0]!.id, despues);
	assert.deepEqual(materias(clasesDelDia(db, toperoId, LUNES)), ['Física I']);
	assert.deepEqual(clasesDelDia(db, toperoId, despues), []);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(LUNES, -7)), []);
	assert.deepEqual(materias(miHorario(db, ana, despues)), ['Álgebra y Geometría Analítica']);
	// Reemplazar una clase: la que había deja de estar, y su id ya no sirve.
	const { id } = miHorario(db, ana, despues)[0]!;
	guardarClase(db, ana, id, { ...algebra, inicio: '10:30' }, despues);
	assert.deepEqual(miHorario(db, ana, despues).map((c) => c.inicio), ['10:30']);
	assert.throws(() => guardarClase(db, ana, id, algebra, despues), /Recargá/);
	assert.throws(() => borrarClase(db, ana, id, despues), /Recargá/);
});

test('rechaza clases imposibles sin perder el horario', () => {
	const { db, ana, sinTopero, fisica, algebra } = preparar();
	guardarClase(db, ana, null, fisica, LUNES);
	const malas: Array<[Partial<Clase>, RegExp]> = [
		[{ dia: 1 }, /ya tenés Física I, de 08:00 a 10:30/], // 08:45 cae adentro
		[{ dia: 1, inicio: '07:15' }, /ya tenés Física I/],
		[{ inicio: '08:10' }, /facultad/],
		[{ dia: 0 }, /facultad/],
		[{ modulos: 99 }, /facultad/],
		[{ modulos: 0 }, /facultad/],
		[{ materiaId: 999 }, /de la lista/],
		[{ periodo: '3C' as never }, /cuatrimestre/],
	];
	for (const [mal, motivo] of malas) assert.throws(() => guardarClase(db, ana, null, { ...algebra, ...mal }, LUNES), motivo);
	assert.deepEqual(materias(miHorario(db, ana, LUNES)), ['Física I']);
	guardarClase(db, ana, null, { ...algebra, dia: 1, inicio: '10:30' }, LUNES); // justo cuando termina
	assert.throws(() => guardarClase(db, sinTopero, null, fisica, LUNES), /topero asignado/);
});

test('cada clase es de un cuatrimestre o de todo el año', () => {
	const { db, ana, toperoId, fisica, algebra, id, cuatri } = preparar();
	assert.deepEqual([cuatrimestreDe(db, '2027-07-14'), cuatrimestreDe(db, '2027-07-15'), cuatrimestreDe(db, '2028-02-01')], ['1C', '2C', '2C']);
	cuatri('2027-03-15', '2027-07-03');
	cuatri('2027-08-02', '2027-11-20');
	assert.deepEqual([cuatrimestreDe(db, '2027-08-01'), cuatrimestreDe(db, '2027-08-02')], ['1C', '2C']);

	const so = id('Sistemas Operativos');
	guardarClase(db, ana, null, { ...fisica, periodo: '1C' }, LUNES);
	guardarClase(db, ana, null, { ...fisica, materiaId: so, periodo: '2C' }, LUNES); // misma hora, otro cuatrimestre
	assert.throws(() => guardarClase(db, ana, null, { ...fisica, periodo: 'anual' }, LUNES), /ya tenés/);
	guardarClase(db, ana, null, algebra, LUNES);
	const ver = (c: '1C' | '2C', hoy: string) => horarioDelCuatrimestre(db, toperoId, 2027, c, hoy).map((x) => `${x.materia.split(' ')[0]} ${x.periodo}`);
	assert.deepEqual([ver('1C', LUNES), ver('2C', LUNES)], [['Física 1C', 'Álgebra anual'], ['Sistemas 2C', 'Álgebra anual']]);
	assert.deepEqual(materias(clasesDelDia(db, toperoId, '2027-07-26')), ['Física I']);
	assert.deepEqual(materias(clasesDelDia(db, toperoId, '2027-08-02')), ['Sistemas Operativos']);

	// Ya en el segundo, el primero queda como terminó aunque se borre una anual.
	const anual = miHorario(db, ana, '2027-09-06').find((c) => c.periodo === 'anual')!;
	borrarClase(db, ana, anual.id, '2027-09-06');
	assert.deepEqual([ver('1C', '2027-09-06'), ver('2C', '2027-09-06')], [['Física 1C', 'Álgebra anual'], ['Sistemas 2C']]);
	assert.throws(() => guardarClase(db, ana, null, { ...algebra, periodo: '1C' }, '2027-09-06'), /ya terminó/);
});

test('si la facultad cambia sus horas, se puede corregir una clase por vez', () => {
	const { db, admin, ana, fisica, algebra } = preparar();
	guardarClase(db, ana, null, fisica, LUNES);
	guardarClase(db, ana, null, algebra, LUNES);
	guardarConfig(db, admin, { modulos: '09:00-09:45, 09:45-10:30, 10:30-11:15' });
	const [una] = miHorario(db, ana, LUNES);
	guardarClase(db, ana, una!.id, { ...fisica, inicio: '09:00' }, LUNES);
	assert.deepEqual(miHorario(db, ana, LUNES).map((c) => c.inicio), ['09:00', '08:45']);
});

test('dejar una materia: figura ese día y después desaparece', () => {
	const { db, ana, toperoId, fisica, algebra } = preparar();
	const proximo = sumarDias(LUNES, 7);
	guardarClase(db, ana, null, fisica, LUNES);
	const { materiaId } = fisica;
	assert.throws(() => dejarMateria(db, ana, materiaId, sumarDias(LUNES, 1), LUNES), /no tenés esa materia/);
	assert.throws(() => dejarMateria(db, ana, materiaId, sumarDias(LUNES, -7), LUNES), /desde ayer/);

	dejarMateria(db, ana, materiaId, proximo, LUNES);
	assert.equal(clasesDelDia(db, toperoId, LUNES)[0]!.dejadaEl, proximo);
	assert.equal(clasesDelDia(db, toperoId, proximo)[0]!.dejadaEl, proximo);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);

	// Cambiar el horario antes de esa fecha no deshace la baja, y después no la trae de vuelta.
	guardarClase(db, ana, null, algebra, sumarDias(LUNES, 2));
	assert.equal(clasesDelDia(db, toperoId, proximo).length, 1);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);
	guardarClase(db, ana, null, { ...algebra, dia: 4 }, sumarDias(proximo, 2));
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);
	// Recursarla más adelante sí, sin cambiar lo anterior.
	guardarClase(db, ana, null, fisica, sumarDias(proximo, 100));
	assert.equal(clasesDelDia(db, toperoId, sumarDias(proximo, 105)).length, 1);
	assert.deepEqual(clasesDelDia(db, toperoId, sumarDias(proximo, 7)), []);
});

test('dejar una materia se puede deshacer', () => {
	const { db, ana, toperoId, fisica } = preparar();
	guardarClase(db, ana, null, fisica, LUNES);
	dejarMateria(db, ana, fisica.materiaId, LUNES, LUNES);
	dejarMateria(db, ana, fisica.materiaId, null, sumarDias(LUNES, 1));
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
	const { db, ana, toperoId, fisica, algebra, cuatri } = preparar();
	guardarClase(db, ana, null, fisica, LUNES);
	assert.deepEqual(materias(miHorario(db, ana, '2028-02-29')), ['Física I']);
	assert.deepEqual(miHorario(db, ana, '2028-03-01'), []); // en marzo se arranca de cero
	assert.deepEqual([2026, 2027, 2028].map((a) => toperosConHorario(db, a).length), [0, 1, 0]);

	// Terminado el segundo cuatrimestre, lo que se carga es el del ciclo que viene.
	cuatri('2027-03-15', '2027-07-03');
	assert.equal(cicloACargar(db, '2027-07-10'), 2027);
	cuatri('2027-08-02', '2027-11-20');
	assert.deepEqual([cicloACargar(db, '2027-11-20'), cicloACargar(db, '2027-11-21')], [2027, 2028]);
	guardarClase(db, ana, null, { ...algebra, periodo: '1C' }, '2028-01-10');
	assert.deepEqual(materias(horarioDelCuatrimestre(db, toperoId, 2028, '1C', '2028-01-10')), ['Álgebra y Geometría Analítica']);
	assert.deepEqual(materias(miHorario(db, ana, '2028-01-10')), ['Física I']);
	assert.deepEqual(ciclosConHorario(db), [2027, 2028]);
	// Un horario vacío no alcanza para participar.
	borrarClase(db, ana, horarioDelCuatrimestre(db, toperoId, 2028, '1C', '2028-01-11')[0]!.id, '2028-01-11');
	assert.equal(toperosConHorario(db, 2028).length, 0);
});
