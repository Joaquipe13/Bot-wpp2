import assert from 'assert/strict';
import { test } from 'node:test';
import { abrirBase, buscarMaterias, clavesDeMateria, listarMaterias } from '../src';
import { cargarPlan } from '../src/facultad/planDeEstudios';

test('el plan está completo y ordenado por año', () => {
	const materias = listarMaterias(abrirBase(':memory:'));
	assert.equal(materias.length, 57);
	assert.deepEqual([1, 2, 3, 4, 5].map((a) => materias.filter((m) => m.anio === a).length), [9, 13, 14, 11, 10]);
	assert.deepEqual(materias.map((m) => m.anio), materias.map((m) => m.anio).sort());
	assert.equal(materias.find((m) => m.nombre === 'Seminario Integrador')!.tipo, 'analista');
	assert.equal(materias.filter((m) => m.tipo === 'electiva').length, 18);
	assert.ok(materias.every((m) => m.periodo === null)); // nadie cursó todavía
});

test('buscar por nombre, sigla o comienzo de las palabras', () => {
	const db = abrirBase(':memory:');
	const buscar = (texto: string) => buscarMaterias(db, texto).map((m) => m.nombre);
	for (const [texto, nombre] of [
		['redes', 'Redes de Datos'], ['ALGEBRA', 'Álgebra y Geometría Analítica'], ['física i', 'Física I'], ['fisica 2', 'Física II'],
		['ingles 2', 'Inglés II'], ['am2', 'Análisis Matemático II'], ['AMII', 'Análisis Matemático II'], ['SO', 'Sistemas Operativos'],
		['BDD', 'Bases de Datos'], ['AyED', 'Algoritmos y Estructuras de Datos'], ['DSI', 'Diseño de Sistemas de Información'],
		['SSL', 'Sintaxis y Semántica de los Lenguajes'], ['TPA', 'Tecnologías para la Automatización'], ['TPLA', 'Tecnologías para la Automatización'],
		['java', 'Lenguaje de Programación Java'], ['gest ger', 'Gestión Gerencial'], ['ciencia de datos', 'Ciencia de Datos'],
	]) assert.deepEqual(buscar(texto!), [nombre], texto);
	assert.deepEqual(buscar('física'), ['Física I', 'Física II']);
	assert.deepEqual([buscar('  '), buscar('cocina')], [[], []]);
	assert.ok(clavesDeMateria('Análisis Matemático I').includes('am1'));
});

test('unifica los nombres viejos sin perder clases ni finales', () => {
	const db = abrirBase(':memory:');
	db.exec(`
		DELETE FROM materias;
		ALTER TABLE finales ADD COLUMN materia TEXT;
		INSERT INTO toperos (id, name) VALUES (1, 'Ana');
		INSERT INTO materias (id, nombre) VALUES (1, 'Java'), (2, 'Lenguaje de programacion JAVA'), (3, 'Cocina'), (4, 'Redes de Datos');
		INSERT INTO horarios (id, topero_id, desde) VALUES (1, 1, '2026-03-16');
		INSERT INTO clases (horario_id, materia_id, dia, inicio, modulos) VALUES (1, 1, 1, '08:00', 1), (1, 2, 2, '08:00', 1), (1, 3, 3, '08:00', 1);
		INSERT INTO materias_dejadas VALUES (1, 1, '2026-05-04'), (1, 2, '2026-05-04');
		INSERT INTO finales (topero_id, date_top, points, materia) VALUES (1, '2026-01-01', 1, 'BDD'), (1, '2026-01-02', 1, NULL), (1, '2026-01-03', 1, 'Yoga'), (1, '2026-01-04', 1, 'cocina');
	`);
	cargarPlan(db);
	const lista = (sql: string) => db.prepare(sql).pluck().all();
	assert.deepEqual(lista('SELECT m.nombre FROM clases c JOIN materias m ON m.id = c.materia_id ORDER BY c.dia'), ['Lenguaje de Programación Java', 'Lenguaje de Programación Java', 'Cocina']);
	assert.deepEqual(lista('SELECT m.nombre FROM finales f LEFT JOIN materias m ON m.id = f.materia_id ORDER BY f.id'), ['Bases de Datos', null, 'Yoga', 'Cocina']);
	assert.deepEqual(lista('SELECT nombre FROM materias WHERE anio IS NULL ORDER BY nombre'), ['Cocina', 'Yoga']);
	assert.equal(lista('SELECT 1 FROM materias').length, 59);
	assert.equal(lista('SELECT 1 FROM materias_dejadas').length, 1);
	assert.deepEqual(db.pragma('foreign_key_check'), []);
	// Cómo se cursó: lo dice la mayoría.
	db.exec("UPDATE clases SET periodo = '1C' WHERE dia = 3");
	assert.deepEqual(listarMaterias(db).filter((m) => m.periodo).map((m) => `${m.nombre} ${m.periodo}`), ['Lenguaje de Programación Java anual', 'Cocina 1C']);
});
