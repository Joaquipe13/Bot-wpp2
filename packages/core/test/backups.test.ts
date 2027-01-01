import Database from 'better-sqlite3';
import assert from 'assert/strict';
import fs from 'fs';
import path from 'path';
import { test } from 'node:test';
import { gunzipSync } from 'zlib';
import { abrirBase, backupEnDrive, type Biblioteca, conCarpetaTemporal, crearUsuario, faltaBackup, hacerBackup, listarBackups, recursosDelServidor, type Db } from '../src';

const abrir = (dir: string, comprimido: Buffer) => {
	const ruta = path.join(dir, 'vuelta.db');
	fs.writeFileSync(ruta, gunzipSync(comprimido));
	return new Database(ruta);
};
function conBase(dir: string): Db {
	const db = abrirBase(path.join(dir, 'data.db'));
	crearUsuario(db, { nombre: 'Ana', jid: 'a' });
	db.exec("INSERT INTO auth_state VALUES ('creds', 'sesion-de-whatsapp'); INSERT INTO ia_modelos (proveedor, modelo, clave, orden) VALUES ('groq', 'x', 'clave-secreta', 1)");
	return db;
}

test('el backup se puede abrir, tiene todo y quedan los últimos siete', async () => {
	await conCarpetaTemporal(async (dir) => {
		const db = conBase(dir);
		const dia = (n: number, hora = 6) => new Date(2027, 2, n, hora);
		assert.deepEqual([faltaBackup(dir, dia(1, 4)), faltaBackup(dir, dia(1))], [false, true], 'de madrugada');
		fs.mkdirSync(path.join(dir, 'backups'));
		fs.writeFileSync(path.join(dir, 'backups', 'auto-2027-02-01-100000.db.gz'), 'x');
		for (let n = 1; n <= 9; n++) await hacerBackup(db, dir, dia(n));
		assert.equal(faltaBackup(dir, dia(9)), false);
		const nombres = fs.readdirSync(path.join(dir, 'backups')).sort();
		assert.deepEqual(nombres, ['auto-2027-02-01-100000.db.gz', ...[3, 4, 5, 6, 7, 8, 9].map((n) => `diario-2027-03-0${n}.db.gz`)], 'sin restos, y no toca los de antes de actualizar');
		const { nombre, bytes } = listarBackups(dir).find((b) => b.nombre.includes('09'))!;
		const vuelta = abrir(dir, fs.readFileSync(path.join(dir, 'backups', nombre)));
		assert.deepEqual([vuelta.prepare('SELECT nombre FROM usuarios').pluck().get(), vuelta.prepare('SELECT COUNT(*) FROM auth_state').pluck().get(), bytes > 1000], ['Ana', 1, true]);
		vuelta.close();
		const r = recursosDelServidor(db, dir);
		assert.ok(r.disco.usado > 0 && r.disco.total > r.disco.usado && r.memoria.total > r.memoria.usada && r.base > 10_000 && r.mensajes === 0);
		db.close();
	});
});

test('a Drive va una por semana, sin la sesión de WhatsApp ni las claves', async () => {
	await conCarpetaTemporal(async (dir) => {
		const db = conBase(dir);
		const drive: Array<{ id: string; name: string; contenido: Buffer }> = [];
		const biblioteca = {
			usaDrive: true,
			listarPropia: async () => [...drive],
			subirAdjunto: async (_: string, name: string, _tipo: string, contenido: Buffer) => (drive.push({ id: name, name, contenido }), name),
			drive: { aPapelera: async (id: string) => void drive.splice(drive.findIndex((a) => a.id === id), 1) },
		} as unknown as Biblioteca;
		const subir = (hoy: string) => backupEnDrive(db, dir, biblioteca, hoy);
		assert.equal(await subir('2027-03-01'), 'diario-2027-03-01.db.gz');
		assert.equal(await subir('2027-03-07'), null);
		for (const hoy of ['2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29']) assert.ok(await subir(hoy));
		assert.deepEqual(drive.map((a) => a.name.slice(7, 17)), ['2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29']);
		const crudo = gunzipSync(drive[3]!.contenido);
		assert.ok(!crudo.includes('sesion-de-whatsapp') && !crudo.includes('clave-secreta') && crudo.includes('Ana'));
		assert.equal(db.prepare('SELECT COUNT(*) FROM auth_state').pluck().get(), 1, 'la base sigue igual');
		assert.deepEqual(fs.readdirSync(path.join(dir, 'backups')), []);
		assert.equal(await backupEnDrive(db, dir, { usaDrive: false } as Biblioteca, '2027-05-01'), null);
		db.close();
	});
});
