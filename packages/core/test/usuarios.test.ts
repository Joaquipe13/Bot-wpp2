import assert from 'assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { test } from 'node:test';
import Database from 'better-sqlite3';
import {
	abrirBase, asignarTopero, banearHasta, buscarUsuario, completarLogin, confirmarLogin, crearTopero, crearUsuario,
	estaBaneado, guardarConfig, iniciarLogin, leerConfig, LimiteComandos, listarToperos, listarUsuarios, modificarUsuario, puede,
	usuarioDeSesion,
} from '../src';

function preparar() {
	const db = abrirBase(':memory:');
	const crear = (nombre: string, rol: any, estado: any = 'activo') => crearUsuario(db, { nombre, jid: nombre, rol, estado });
	return { db, crear, owner: crear('owner', 'owner'), admin: crear('admin', 'admin'), miembro: crear('miembro', 'miembro') };
}

test('migra una base vieja del bot sin perder datos', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'core-'));
	const ruta = path.join(dir, 'vieja.db');
	const vieja = new Database(ruta);
	vieja.exec(`
		CREATE TABLE toperos (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, jid TEXT UNIQUE,
			role TEXT NOT NULL DEFAULT 'common', banned INTEGER NOT NULL DEFAULT 0);
		CREATE TABLE finales (id INTEGER PRIMARY KEY, topero_id INTEGER, date_top TEXT, nota INTEGER, materia TEXT, points INTEGER);
		INSERT INTO toperos (name, jid, role, banned) VALUES
			('Ana', '111', 'admin', 0), ('Beto', NULL, 'common', 0), ('222', '222', 'common', 1);
		INSERT INTO finales VALUES (1, 2, '2026-12-01', 8, 'Fisica', 4);`);
	vieja.close();

	const db = abrirBase(ruta);
	const ana = buscarUsuario(db, { jid: '111' })!;
	assert.deepEqual([ana.rol, ana.estado, ana.topero?.nombre], ['admin', 'activo', 'Ana']);
	assert.ok(estaBaneado(buscarUsuario(db, { jid: '222' })!));
	assert.deepEqual(listarToperos(db).map((t) => t.nombre), ['Ana', 'Beto']);
	assert.equal(db.prepare('SELECT COUNT(*) FROM finales').pluck().get(), 1);
	db.close();
	abrirBase(ruta).close(); // volver a abrir no migra de nuevo
	fs.rmSync(dir, { recursive: true });
});

test('migra una base de las primeras, con toperos sin número ni rol', () => {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'core-'));
	const ruta = path.join(dir, 'primera.db');
	const vieja = new Database(ruta);
	vieja.exec("CREATE TABLE toperos (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE); INSERT INTO toperos (name) VALUES ('Ana')");
	vieja.close();
	const db = abrirBase(ruta);
	assert.deepEqual(listarToperos(db), [{ id: 1, nombre: 'Ana', usuarioId: null }]);
	db.close();
	fs.rmSync(dir, { recursive: true });
});

test('permisos: según el rol, y ninguno si no está activo', () => {
	const { crear, admin, miembro } = preparar();
	assert.ok(puede(admin, 'usuarios.gestionar') && !puede(admin, 'usuarios.roles'));
	assert.ok(puede(miembro, 'encuestas.votar') && !puede(miembro, 'usuarios.ver'));
	assert.ok(!puede(crear('nuevo', 'admin', 'pendiente'), 'bot.usar'));
});

test('un miembro no gestiona usuarios ni configuración', () => {
	const { db, miembro, admin } = preparar();
	assert.throws(() => listarUsuarios(db, miembro), /permiso/);
	assert.throws(() => modificarUsuario(db, miembro, admin.id, { baneado: true }), /permiso/);
	assert.throws(() => guardarConfig(db, miembro, { soloRegistrados: true }), /permiso/);
});

test('un admin no escala privilegios ni toca a pares o al owner', () => {
	const { db, crear, owner, admin, miembro } = preparar();
	assert.throws(() => modificarUsuario(db, admin, miembro.id, { rol: 'admin' }), /permiso/);
	assert.throws(() => modificarUsuario(db, admin, admin.id, { rol: 'owner' }), /propio/);
	assert.throws(() => modificarUsuario(db, admin, owner.id, { baneado: true }), /superior/);
	assert.throws(() => modificarUsuario(db, admin, crear('otro', 'admin').id, { estado: 'inactivo' }), /superior/);
	assert.throws(() => modificarUsuario(db, owner, miembro.id, { rol: 'owner' }), /owner/);
	assert.equal(modificarUsuario(db, owner, miembro.id, { rol: 'admin' }).rol, 'admin');
});

test('un cambio que falla no deja nada a medias', () => {
	const { db, admin, miembro } = preparar();
	assert.throws(() => modificarUsuario(db, admin, miembro.id, { nombre: 'Otro', toperoId: 999 }));
	assert.equal(buscarUsuario(db, { id: miembro.id })!.nombre, 'miembro');
});

test('un topero es de un solo usuario', () => {
	const { db, admin, miembro } = preparar();
	const ana = crearTopero(db, 'Ana');
	asignarTopero(db, miembro.id, ana.id);
	assert.throws(() => asignarTopero(db, admin.id, ana.id), /otro usuario/);
	assert.throws(() => crearTopero(db, 'ANA'), /Ya existe/);
});

test('el baneo temporal vence solo', () => {
	const { db, miembro } = preparar();
	banearHasta(db, miembro.id, new Date(Date.now() + 1000));
	const baneado = buscarUsuario(db, { id: miembro.id })!;
	assert.ok(estaBaneado(baneado) && !estaBaneado(baneado, new Date(Date.now() + 2000)));
});

test('login: el código solo sirve al navegador que lo pidió y una vez', () => {
	const { db } = preparar();
	const { codigo, secreto } = iniciarLogin(db);
	assert.deepEqual(completarLogin(db, secreto), { estado: 'esperando' });
	assert.throws(() => confirmarLogin(db, '000000', { jid: '9' }), /código/);
	const nuevo = confirmarLogin(db, codigo, { jid: '9', telefono: '5491100000000', nombre: 'Nuevo' });
	assert.deepEqual([nuevo.estado, nuevo.telefono], ['pendiente', '5491100000000']);
	assert.throws(() => confirmarLogin(db, codigo, { jid: '10' }), /código/);
	assert.deepEqual(completarLogin(db, 'otro-secreto'), { estado: 'vencido' });
	const listo = completarLogin(db, secreto);
	assert.ok(listo.estado === 'listo' && usuarioDeSesion(db, listo.token)?.id === nuevo.id);
	assert.deepEqual(completarLogin(db, secreto), { estado: 'vencido' });
});

test('desactivar a alguien le cierra la sesión', () => {
	const { db, owner, miembro } = preparar();
	const { codigo, secreto } = iniciarLogin(db);
	confirmarLogin(db, codigo, { jid: miembro.jid! });
	const listo = completarLogin(db, secreto);
	assert.ok(listo.estado === 'listo');
	modificarUsuario(db, owner, miembro.id, { estado: 'inactivo' });
	assert.equal(usuarioDeSesion(db, listo.token), null);
});

test('configuración: valores por defecto y validación', () => {
	const { db, admin } = preparar();
	assert.equal(leerConfig(db).limiteComandos, 30);
	assert.equal(guardarConfig(db, admin, { limiteComandos: 10 }).limiteComandos, 10);
	assert.throws(() => guardarConfig(db, admin, { limiteComandos: -1 }), /inválido/);
	assert.throws(() => guardarConfig(db, admin, { toString: 1 }), /no existe/);
	assert.throws(() => guardarConfig(db, admin, { horaCierreCarga: '25:00' }), /inválido/);
});

test('límite de comandos: ventana móvil, por persona', () => {
	const limite = new LimiteComandos();
	assert.deepEqual([0, 1, 2].map((t) => limite.registrar('a', 2, 10, t)), [false, false, true]);
	assert.equal(limite.registrar('b', 2, 10, 2), false);
	assert.deepEqual([0, 20, 40, 60].map((t) => limite.registrar('c', 2, 10, t)), [false, false, false, false]);
	assert.equal(limite.registrar('d', 0, 10), false);
});
