import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, asignarTopero, asistenciaDelDia, borrarClase, buscarPrueba, buscarUsuario, crearEvento, crearTopero, crearUsuario, diasSinCargar, faltasPorDia, faltasPorMateria,
	faltasPorPersona, guardarClase, guardarPrueba, horarioVigente, marcarAsistencia, registroDeAsistencia, type EstadoClase, type Usuario,
} from '../src';

// 2027-03-15 es lunes. Ana y Beto cursan Física los lunes y miércoles, y Álgebra los lunes.
const [LUNES, MARTES, MIERCOLES] = ['2027-03-15', '2027-03-16', '2027-03-17'];
const a = (fecha: string, hora = '12:00') => new Date(`${fecha}T${hora}:00`);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: 'x', rol: 'admin', estado: 'activo' });
	const evento = (tipo: 'cuatrimestre' | 'paro', desde: string, hasta = desde) => crearEvento(db, admin, { tipo, desde, hasta, descripcion: '' });
	evento('cuatrimestre', LUNES, '2027-06-25');
	const materia = (nombre: string) => db.prepare('SELECT id FROM materias WHERE nombre = ?').pluck().get(nombre) as number;
	const [fisica, algebra] = [materia('Física I'), materia('Álgebra y Geometría Analítica')];
	const [ana, beto] = ['Ana', 'Beto'].map((nombre) => {
		const { id } = crearUsuario(db, { nombre: nombre.toLowerCase(), jid: nombre, estado: 'activo' });
		asignarTopero(db, id, crearTopero(db, nombre).id);
		const usuario = buscarUsuario(db, { id })!;
		for (const [dia, inicio, materiaId, modulos] of [[1, '08:00', fisica, 3], [1, '10:30', algebra, 2], [3, '08:00', fisica, 4]] as const) {
			guardarClase(db, usuario, null, { materiaId, dia, inicio, modulos, periodo: 'anual' }, LUNES);
		}
		return usuario;
	}) as [Usuario, Usuario];
	const marcar = (actor: Usuario, fecha: string, marcas: Record<string, EstadoClase>, ahora = a(fecha), { de = actor, corrige = false } = {}) =>
		marcarAsistencia(db, actor, { toperoId: de.topero!.id, fecha, marcas: Object.entries(marcas).map(([inicio, estado]) => ({ inicio, estado })), corrige }, ahora);
	const estados = (quien: Usuario, fecha: string) => asistenciaDelDia(db, quien.topero!.id, fecha).map((c) => c.estado);
	return { db, admin, ana, beto, evento, marcar, estados };
}

test('se marca hasta las 20 del día siguiente, y solo la propia', () => {
	const { db, ana, beto, marcar, estados } = preparar();
	assert.deepEqual(asistenciaDelDia(db, ana.topero!.id, LUNES).map((c) => [c.materia, c.inicio, c.modulos, c.estado]), [['Física I', '08:00', 3, null], ['Álgebra y Geometría Analítica', '10:30', 2, null]]);
	assert.deepEqual(diasSinCargar(db, ana.topero!.id, a(MARTES)), [LUNES]);
	marcar(ana, LUNES, { '08:00': 'asistida' });
	marcar(ana, LUNES, { '08:00': 'faltada', '10:30': 'asistida' }, a(MARTES, '19:59'));
	assert.deepEqual(estados(ana, LUNES), ['faltada', 'asistida']);
	assert.deepEqual(diasSinCargar(db, ana.topero!.id, a(MARTES)), []);
	assert.throws(() => marcar(ana, LUNES, { '08:00': 'asistida' }, a(MARTES, '20:00')), /del lunes 15 de marzo ya cerró/);
	assert.throws(() => marcar(ana, MIERCOLES, { '08:00': 'asistida' }, a(MARTES)), /todavía no llegó/);
	assert.throws(() => marcar(ana, LUNES, { '09:00': 'asistida' }), /no está en el horario/);
	assert.throws(() => marcar(ana, LUNES, { '08:00': 'asistida' }, a(LUNES), { de: beto }), /Solo podés cargar tu/);
	assert.throws(() => marcar(ana, MARTES, { '08:00': 'asistida' }), /no está en el horario/);
});

test('un admin corrige la de cualquiera, y su dueño ya no la cambia', () => {
	const { db, admin, ana, marcar, estados } = preparar();
	marcar(ana, LUNES, { '08:00': 'suspendida', '10:30': 'asistida' });
	marcar(admin, LUNES, { '08:00': 'faltada' }, a('2027-04-20'), { de: ana, corrige: true });
	assert.deepEqual(estados(ana, LUNES), ['faltada', 'asistida']);
	assert.deepEqual(asistenciaDelDia(db, ana.topero!.id, LUNES).map((c) => c.corregida), [true, false]);
	assert.throws(() => marcar(ana, LUNES, { '08:00': 'asistida' }), /la corrigió un admin/);
	marcar(ana, LUNES, { '10:30': 'faltada' });
});

test('la prueba de una suspendida se borra si deja de estarlo', () => {
	const { db, ana, beto, marcar } = preparar();
	const adjuntar = (imagen = PNG, ahora = a(LUNES), quien = ana) => guardarPrueba(db, quien, { fecha: LUNES, inicio: '08:00', imagen }, ahora);
	assert.throws(() => adjuntar(), /Primero marcá/);
	marcar(ana, LUNES, { '08:00': 'suspendida' });
	assert.throws(() => adjuntar(Buffer.from('hola')), /no es una imagen/);
	assert.throws(() => adjuntar(PNG, a(MIERCOLES)), /ya cerró/);
	assert.throws(() => adjuntar(PNG, a(LUNES), beto), /Primero marcá/);
	adjuntar();
	const { prueba } = asistenciaDelDia(db, ana.topero!.id, LUNES)[0]!;
	assert.equal(buscarPrueba(db, prueba!).toperoId, ana.topero!.id);
	assert.match(String(db.prepare('SELECT nombre FROM adjuntos WHERE id = ?').pluck().get(buscarPrueba(db, prueba!).adjuntoId)), /^2027-03-15 Ana - Física I$/);
	marcar(ana, LUNES, { '08:00': 'suspendida' });
	assert.equal(asistenciaDelDia(db, ana.topero!.id, LUNES)[0]!.prueba, prueba);
	marcar(ana, LUNES, { '08:00': 'asistida' });
	assert.throws(() => buscarPrueba(db, prueba!), /no tiene prueba/);
});

test('lo que nadie marcó a tiempo es falta; un paro cargado después lo corrige', () => {
	const { db, ana, evento, marcar } = preparar();
	marcar(ana, LUNES, { '08:00': 'asistida', '10:30': 'suspendida' });
	const personas = (ahora: Date) => faltasPorPersona(registroDeAsistencia(db, '2027-03-01', '2027-12-31', ahora)).map((f) => [f.puesto, f.nombre, f.horasFaltadas, f.faltadas, f.clases, f.sinCargar, f.suspendidas, f.porcentaje]);
	assert.deepEqual(personas(a(MARTES, '19:00')), [[1, 'Ana', 0, 0, 1, 0, 1, 0]]); // Beto todavía puede cargar
	assert.deepEqual(personas(a(MARTES, '20:00')), [[1, 'Beto', 5, 2, 2, 2, 0, 100], [2, 'Ana', 0, 0, 1, 0, 1, 0]]);
	assert.deepEqual(personas(a('2027-03-19')), [[1, 'Beto', 9, 3, 3, 3, 0, 100], [2, 'Ana', 4, 1, 2, 1, 1, 57]]);
	evento('paro', MIERCOLES);
	assert.deepEqual(personas(a('2027-03-19')), [[1, 'Beto', 5, 2, 2, 2, 0, 100], [2, 'Ana', 0, 0, 1, 0, 1, 0]]);
	assert.deepEqual(asistenciaDelDia(db, ana.topero!.id, MIERCOLES), []);
});

test('cambiar el horario no toca lo registrado', () => {
	const { db, ana, marcar, estados } = preparar();
	marcar(ana, LUNES, { '08:00': 'faltada', '10:30': 'faltada' });
	const antes = registroDeAsistencia(db, LUNES, LUNES, a('2027-03-30'));
	borrarClase(db, ana, horarioVigente(db, ana.topero!.id, MARTES)[0]!.id, MARTES);
	assert.deepEqual(registroDeAsistencia(db, LUNES, LUNES, a('2027-03-30')), antes);
	// El mismo día sí: la clase que se sacó deja de contar.
	const siguiente = '2027-03-22';
	marcar(ana, siguiente, { '10:30': 'asistida' });
	borrarClase(db, ana, horarioVigente(db, ana.topero!.id, siguiente).find((c) => c.dia === 1)!.id, siguiente);
	assert.deepEqual(estados(ana, siguiente), []);
});

test('por materia, por día y la racha más larga', () => {
	const { db, ana, marcar } = preparar();
	marcar(ana, LUNES, { '08:00': 'faltada', '10:30': 'faltada' });
	marcar(ana, MIERCOLES, { '08:00': 'faltada' });
	marcar(ana, '2027-03-22', { '08:00': 'suspendida', '10:30': 'suspendida' }); // ni corta ni suma
	marcar(ana, '2027-03-24', { '08:00': 'faltada' });
	marcar(ana, '2027-03-29', { '08:00': 'asistida', '10:30': 'faltada' });
	const suyos = registroDeAsistencia(db, LUNES, '2027-12-31', a('2027-03-30')).filter((r) => r.nombre === 'Ana');
	assert.deepEqual(faltasPorMateria(suyos).map((m) => [m.materia, m.horasFaltadas, m.clases, m.suspendidas]), [['Física I', 11, 4, 1], ['Álgebra y Geometría Analítica', 4, 2, 1]]);
	assert.deepEqual(faltasPorDia(suyos).map((d) => [d.dia, d.horasFaltadas, d.horas]), [[1, 7, 10], [3, 8, 8]]);
	assert.equal(faltasPorPersona(suyos)[0]!.racha, 3);
	assert.deepEqual(registroDeAsistencia(db, '2026-03-01', '2026-12-28', a('2027-03-30')), []); // de antes no hay datos
});
