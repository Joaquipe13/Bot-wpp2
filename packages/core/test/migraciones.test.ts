import Database from 'better-sqlite3';
import assert from 'assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { test } from 'node:test';
import { abrirBase, borrarChiste, chisteAlAzar, crearUsuario, guardarChiste, importarChistes, listarChistes, listarRoles, migrar, recontar } from '../src';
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

/** Los permisos de la web que había en la versión 15. */
const WEB_15 = {
	top: 'ver cargar finales',
	campeones: 'ver',
	horario: 'ver otros editar',
	calendario: 'ver crear borrar',
	juntadas: 'ver responder crear avisar administrar',
	sugerencias: 'enviar',
	recibidas: 'ver responder',
	usuarios: 'ver estado editar banear roles toperos',
	archivos: 'ver subir editar borrar chistes sincronizar',
	whatsapp: 'ver',
	configuracion: 'ver editar',
};

test('los permisos separados dejan a cada rol pudiendo lo mismo', () => {
	const db = new Database(':memory:');
	db.pragma('foreign_keys = OFF');
	for (const m of MIGRACIONES.slice(0, 15)) typeof m === 'string' ? db.exec(m) : m(db);
	db.pragma('user_version = 15');
	// Un admin al que le sacaron los tops, y un rol propio que solo ve el top y carga su horario.
	const ANTES: Record<string, string[]> = {
		admin: ['web:top.ver', 'web:top.finales', 'web:archivos.ver', 'web:archivos.borrar', 'web:juntadas.ver', 'web:juntadas.administrar', 'chat:final.usar'],
		propio: ['web:top.ver', 'web:horario.ver', 'web:horario.editar'],
		invitado: ['web:horario.ver', 'web:horario.editar', 'web:sugerencias.enviar'],
	};
	db.exec("INSERT INTO roles (clave, nombre, orden) VALUES (NULL, 'propio', 9)");
	const declarar = db.prepare('INSERT INTO permisos VALUES (?, ?, ?, ?)');
	for (const [recurso, acciones] of Object.entries(WEB_15)) for (const a of acciones.split(' ')) declarar.run(`web:${recurso}.${a}`, 'web', recurso, a);
	declarar.run('chat:final.usar', 'chat', 'final', 'usar');
	for (const [rol, claves] of Object.entries(ANTES)) {
		for (const clave of claves) db.prepare('INSERT INTO rol_permisos SELECT id, ? FROM roles WHERE nombre = ?').run(clave, rol);
	}
	migrar(db);

	const web = (nombre: string) => listarRoles(db).find((r) => r.nombre.toLowerCase() === nombre)!.permisos.filter((p) => /top|finales|horario\.|archivos|stickers|ajenas|sugerencias/.test(p) && p.startsWith('web'));
	assert.deepEqual(web('admin'), [
		'web:top.ver', 'web:finales.ver', 'web:finales.crear', 'web:finales.editar', 'web:finales.borrar', 'web:finales.capturas',
		'web:juntadasajenas.ver', 'web:juntadasajenas.editar', 'web:juntadasajenas.borrar', 'web:archivos.ver', 'web:archivos.borrar', 'web:stickers.ver', 'web:stickers.borrar',
	]);
	const horario = ['web:horario.ver', 'web:horario.crear', 'web:horario.editar', 'web:horario.borrar'];
	assert.deepEqual(web('propio'), ['web:top.ver', 'web:misfinales.ver', 'web:misfinales.crear', 'web:misfinales.editar', 'web:misfinales.borrar', 'web:finales.ver', ...horario]);
	assert.deepEqual(web('invitado'), [...horario, 'web:sugerencias.ver', 'web:sugerencias.crear']); // sin ver el top no hay finales
	assert.equal(db.prepare("SELECT COUNT(*) FROM permisos WHERE clave IN ('web:top.cargar', 'web:top.finales', 'web:juntadas.administrar')").pluck().get(), 0);
	assert.deepEqual(db.pragma('foreign_key_check'), []);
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

test('las capturas y las pruebas que estaban en la base pasan a ser adjuntos, sin perder ninguna', () => {
	const db = new Database(':memory:');
	db.pragma('foreign_keys = OFF');
	for (const m of MIGRACIONES.slice(0, 20)) typeof m === 'string' ? db.exec(m) : m(db);
	db.pragma('user_version = 20');
	const [png, jpg] = [Buffer.from('\x89PNG\r\n\x1a\nuno', 'latin1'), Buffer.from([0xff, 0xd8, 0xff, 1, 2])];
	db.exec(`INSERT INTO usuarios (id, nombre, jid, estado) VALUES (5, 'Ana', 'a', 'activo'); INSERT INTO toperos (id, name, usuario_id) VALUES (7, 'Anita', 5);
		INSERT INTO finales (id, topero_id, date_top, points, materia_id) VALUES (3, 7, '2026-12-01', 3, (SELECT MIN(id) FROM materias)), (4, 7, '2026-12-02', 1, NULL);
		INSERT INTO asistencias (id, topero_id, fecha, inicio, materia_id, estado, cargada_por) VALUES (9, 7, '2026-12-29', '08:00', (SELECT MIN(id) FROM materias), 'suspendida', 5)`);
	db.prepare("INSERT INTO final_capturas (final_id, subida_por, subida_en, imagen) VALUES (3, 5, '2026-12-03 10:00:00', ?), (4, 5, '2026-12-04 10:00:00', ?)").run(png, jpg);
	db.prepare('INSERT INTO asistencia_pruebas (asistencia_id, imagen) VALUES (9, ?)').run(jpg);
	migrar(db);
	const materia = db.prepare('SELECT nombre FROM materias ORDER BY id LIMIT 1').pluck().get();
	const adjunto = (tabla: string, columna: string, id: number) => db.prepare(`SELECT carpeta, nombre, mimetype, subido_por, subido_en, drive_id, contenido FROM adjuntos WHERE id = (SELECT adjunto_id FROM ${tabla} WHERE ${columna} = ?)`).raw().get(id);
	assert.deepEqual(adjunto('final_capturas', 'final_id', 3), ['finales', `2026-12-01 Anita - ${materia}`, 'image/png', 5, '2026-12-03 10:00:00', null, png]);
	assert.deepEqual(adjunto('final_capturas', 'final_id', 4), ['finales', '2026-12-02 Anita - final', 'image/jpeg', 5, '2026-12-04 10:00:00', null, jpg]);
	assert.deepEqual((adjunto('asistencia_pruebas', 'asistencia_id', 9) as unknown[]).slice(0, 3), ['clases', `2026-12-29 Anita - ${materia}`, 'image/jpeg']);
	assert.deepEqual(db.pragma('foreign_key_check'), []);
	db.exec('DELETE FROM finales WHERE id = 3');
	assert.equal(db.prepare('SELECT COUNT(*) FROM final_capturas').pluck().get(), 1); // se sigue yendo con el final
});

test('al sumar las copias del chat, los adjuntos siguen iguales y no se repite un id', () => {
	const db = new Database(':memory:');
	db.pragma('foreign_keys = OFF');
	for (const m of MIGRACIONES.slice(0, 26)) typeof m === 'string' ? db.exec(m) : m(db);
	db.pragma('user_version = 26');
	db.exec(`INSERT INTO usuarios (id, nombre, jid, estado) VALUES (5, 'Ana', 'a', 'activo');
		INSERT INTO adjuntos (id, carpeta, nombre, mimetype, subido_por, subido_en, drive_id) VALUES (3, 'finales', 'uno', 'image/png', 5, '2026-12-03 10:00:00', 'D3'), (8, 'clases', 'dos', 'image/png', 5, '2026-12-03 10:00:00', 'D8');
		DELETE FROM adjuntos WHERE id = 8`);
	const antes = db.prepare('SELECT * FROM adjuntos').all();
	migrar(db);
	assert.deepEqual(db.prepare('SELECT * FROM adjuntos').all(), antes);
	assert.equal(db.prepare("INSERT INTO adjuntos (carpeta, nombre, mimetype, contenido) VALUES ('chat', 'x', 'image/webp', x'00')").run().lastInsertRowid, 9);
	assert.deepEqual(db.pragma('foreign_key_check'), []);
	assert.throws(() => db.exec("INSERT INTO final_capturas (final_id, adjunto_id) VALUES (1, 99)"), /FOREIGN KEY/);
});

test('los mensajes que ya estaban quedan sumados por hora, y de las frases se guardan solo las repetidas', () => {
	const db = new Database(':memory:');
	db.pragma('foreign_keys = OFF');
	for (const m of MIGRACIONES.slice(0, 27)) typeof m === 'string' ? db.exec(m) : m(db);
	db.pragma('user_version = 27');
	db.exec(`INSERT INTO chat_numeros (id, telefono) VALUES (1, '5491'), (2, '5492');
		INSERT INTO chat_mensajes (id, wa_id, numero_id, momento, fecha, hora, tipo, texto, palabras) VALUES
			(1, 'a', 1, 10, '2027-03-01', 10, 'texto', 'Buen día', 2), (2, 'b', 2, 20, '2027-03-01', 10, 'texto', 'buen dia', 2), (3, 'c', 1, 30, '2027-03-01', 10, 'texto', 'una sola vez', 3);
		INSERT INTO chat_terminos (id, clase, valor, muestra) VALUES (1, 3, 'buen dia', 'Buen día'), (2, 3, 'una sola vez', 'una sola vez'), (3, 1, 'vez', 'vez');
		INSERT INTO chat_cuentas VALUES (3, '2027-03', 1, 1, 1), (3, '2027-03', 2, 1, 1), (3, '2027-03', 1, 2, 1), (1, '2027-03', 1, 3, 1)`);
	migrar(db);
	assert.deepEqual(db.prepare('SELECT valor FROM chat_terminos ORDER BY id').pluck().all(), ['buen dia', 'vez']);
	assert.deepEqual(db.prepare('SELECT SUM(n) FROM chat_cuentas').pluck().get(), 3);
	assert.deepEqual(db.prepare('SELECT mensaje_id FROM chat_frases').pluck().all(), [3]);
	assert.deepEqual(db.prepare('SELECT numero_id, mensajes, palabras, mas_largo FROM chat_horas').raw().all(), [[1, 2, 5, 3], [2, 1, 2, 2]]);
	recontar(db);
	assert.deepEqual(db.prepare('SELECT mensaje_id FROM chat_frases').pluck().all(), [3], 'contar de nuevo la encuentra igual');
});
