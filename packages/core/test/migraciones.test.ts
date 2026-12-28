import Database from 'better-sqlite3';
import assert from 'assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { test } from 'node:test';
import { abrirBase, borrarChiste, chisteAlAzar, crearUsuario, guardarChiste, importarChistes, listarChistes, migrar } from '../src';
import { MIGRACIONES } from '../src/base/migraciones';

/** Una base como la que dejaba la versión anterior a la limpieza. */
function vieja() {
	const db = new Database(':memory:');
	db.pragma('foreign_keys = OFF');
	for (const m of MIGRACIONES.slice(0, 12)) typeof m === 'string' ? db.exec(m) : m(db);
	db.pragma('user_version = 12');
	db.exec(`
		INSERT INTO toperos (id, name) VALUES (3, 'Ana'), (7, 'Beto');
		INSERT INTO top_diarios (id, date_top, nota) VALUES (5, '2026-03-16', 'algo');
		INSERT INTO top_diario_toperos (top_diario_id, topero_id, posicion, points) VALUES (5, 7, 1, 3), (5, 3, 2, 2);
		INSERT INTO finales (topero_id, date_top, nota, points) VALUES (3, '2026-03-20', 8, 4);
	`);
	return db;
}

test('la limpieza conserva los datos y las referencias', () => {
	const db = vieja();
	migrar(db);
	assert.deepEqual(db.prepare('SELECT * FROM toperos').all(), [{ id: 3, name: 'Ana', usuario_id: null }, { id: 7, name: 'Beto', usuario_id: null }]);
	assert.deepEqual(db.prepare('SELECT topero_id, points FROM top_diario_toperos ORDER BY posicion').all(), [{ topero_id: 7, points: 3 }, { topero_id: 3, points: 2 }]);
	assert.equal(db.prepare('SELECT COUNT(*) FROM finales').pluck().get(), 1);
	assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
	const repetir = (topero: number, puesto: number) => () => db.prepare('INSERT INTO top_diario_toperos VALUES (5, ?, ?, 1)').run(topero, puesto);
	assert.throws(repetir(7, 3), /UNIQUE/);
	assert.throws(repetir(99, 3), /FOREIGN KEY/);
	assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'faltas'").get(), undefined);
});

test('si alguien usó la tabla de faltas, se queda', () => {
	const db = vieja();
	db.exec("INSERT INTO faltas (absence_date, absences_hours, absences_classes, topero_id) VALUES ('2026-03-16', 2, 1, 3)");
	migrar(db);
	assert.equal(db.prepare('SELECT COUNT(*) FROM faltas').pluck().get(), 1);
});

test('una referencia rota no se deja pasar', () => {
	const db = vieja();
	db.exec("INSERT INTO finales (topero_id, date_top, points) VALUES (99, '2026-03-20', 1)");
	assert.throws(() => migrar(db), /referencias rotas/);
	assert.equal(db.pragma('user_version', { simple: true }), 12);
});

test('chistes: pasan del archivo a la base una sola vez', () => {
	const db = abrirBase(':memory:');
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chistes-'));
	const ruta = path.join(dir, 'chistes.json');
	assert.equal(importarChistes(db, ruta), 0);
	fs.writeFileSync(ruta, JSON.stringify(['uno', ' dos ', 'uno', '']));
	assert.equal(importarChistes(db, ruta), 2);
	assert.ok(!fs.existsSync(ruta) && fs.existsSync(`${ruta}.importado`));
	fs.rmSync(dir, { recursive: true });

	const ana = crearUsuario(db, { nombre: 'Ana', jid: 'a' });
	guardarChiste(db, ana.id, 'tres');
	assert.throws(() => guardarChiste(db, ana.id, ' tres '), /ya está/);
	assert.throws(() => guardarChiste(db, ana.id, ' '), /Escribí/);
	assert.deepEqual(listarChistes(db).map((c) => [c.texto, c.autor]), [['tres', 'Ana'], ['dos', null], ['uno', null]]);
	for (const { id } of listarChistes(db)) borrarChiste(db, ana, id);
	assert.equal(chisteAlAzar(db), null);
});
