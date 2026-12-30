import assert from 'assert/strict';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { after, test } from 'node:test';
import {
	abrirBase, adjuntar, Biblioteca, crearUsuario, FOLDER_MIME, leerAdjunto, nombreParaComando, pasarAdjuntosADrive, tipoDeImagen, type ArchivoDrive,
} from '../src';

const temporales: string[] = [];
after(() => temporales.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** Biblioteca con un Drive en memoria. */
function preparar(conDrive = true) {
	const datos = fs.mkdtempSync(path.join(os.tmpdir(), 'archivos-'));
	temporales.push(datos);
	if (conDrive) for (const f of ['google-oauth.json', 'google-token.json']) fs.writeFileSync(path.join(datos, f), '{}');
	const db = abrirBase(':memory:');
	const b = new Biblioteca({ db: () => db, datos, credenciales: datos, carpetaDrive: 'raiz' });
	const nodos: Array<ArchivoDrive & { padre: string; contenido: Buffer }> = [];
	const estado = { falla: '' };
	const crear = (padre: string, name: string, contenido?: Buffer) => {
		const id = `n${nodos.length}`;
		const md5Checksum = contenido && crypto.createHash('md5').update(contenido).digest('hex');
		nodos.push({ id, name, padre, contenido: contenido ?? Buffer.alloc(0), md5Checksum, createdTime: id, mimeType: contenido ? 'x' : FOLDER_MIME });
		return id;
	};
	const nodo = (id: string) => nodos.find((n) => n.id === id)!;
	const sacar = (id: string) => nodos.splice(nodos.indexOf(nodo(id)), 1);
	Object.assign(b.drive, {
		listar: async (padre: string, nombre?: string) => {
			if (estado.falla) throw new Error(estado.falla);
			return nodos.filter((n) => n.padre === padre && (nombre === undefined || n.name === nombre));
		},
		descargar: async (id: string) => nodo(id).contenido,
		subir: async (padre: string, name: string, _tipo: string, contenido: Buffer) => {
			if (estado.falla) throw new Error(estado.falla);
			return crear(padre, name, contenido);
		},
		crearCarpeta: async (padre: string, name: string) => void crear(padre, name),
		mover: async (id: string, name: string, _origen: string, padre: string) => void Object.assign(nodo(id), { name, padre }),
		aPapelera: async (id: string) => void sacar(id),
	});
	const audios = crear('raiz', 'audios');
	const memes = crear('raiz', 'memes');
	const rutas = async () => {
		const { audios: a, memes: m } = await b.listar();
		return [...a, ...m].flatMap((c) => [c.ruta, ...c.archivos.map((f) => f.ruta)]);
	};
	const enDrive = () => nodos.map((n) => n.name).filter((n) => n !== 'audios' && n !== 'memes').sort();
	return { b, db, datos, crear, sacar, audios, memes, estado, rutas, enDrive };
}
const x = Buffer.from('contenido');

test('guardar, mover, renombrar y borrar, a la vez en Drive y en el disco', async () => {
	const { b, rutas, enDrive } = preparar();
	await b.crearCarpeta('audios/loro');
	await b.crearCarpeta('audios/duck');
	await b.guardar('audios/loro/hola.ogg', x, 'audio/ogg');
	await b.crearCarpeta('memes/gente');
	await b.crearCarpeta('memes/perros');
	await b.guardar('memes/gente/chacho.jpg', x, 'image/jpeg');
	assert.deepEqual(await b.leer('audios/loro/hola.ogg'), x);

	await b.mover('audios/loro/hola.ogg', 'audios/duck/chau.ogg');
	await b.mover('audios/duck', 'audios/pato');
	await b.mover('memes/gente/chacho.jpg', 'memes/perros/chacho.jpg');
	await b.mover('memes/perros', 'memes/perritos');
	assert.deepEqual(await rutas(), ['audios/loro', 'audios/pato', 'audios/pato/chau.ogg', 'memes/gente', 'memes/perritos', 'memes/perritos/chacho.jpg']);
	assert.deepEqual(enDrive(), ['chacho.jpg', 'chau.ogg', 'gente', 'loro', 'pato', 'perritos']);
	// Drive y el disco quedaron iguales: sincronizar no cambia nada.
	assert.deepEqual(await b.sincronizar(), { archivos: 2, descargados: 0, borrados: 0, fallidos: 0 });

	await b.borrar('audios/pato');
	await b.borrar('memes/perritos');
	assert.deepEqual(await rutas(), ['audios/loro', 'memes/gente']);
	assert.deepEqual((await b.sincronizar()).borrados, 0);
});

test('no pisa archivos ni sale de las carpetas', async () => {
	const { b, datos, rutas } = preparar();
	fs.writeFileSync(path.join(datos, 'data.db'), 'secreto');
	await b.crearCarpeta('audios/loro');
	await b.crearCarpeta('memes/gente');
	await b.guardar('memes/gente/hola.jpg', x, 'image/jpeg');
	await assert.rejects(b.guardar('memes/gente/hola.png', x, 'image/png'), /Ya existe/); // se piden sin extensión
	await assert.rejects(b.crearCarpeta('audios/loro'), /Ya existe/);
	await assert.rejects(b.guardar('audios/nadie/a.ogg', x, 'audio/ogg'), /ya no existe/);
	for (const ruta of ['memes/../data.db', '../data.db', 'data.db', 'audios/../../x.ogg', 'audios/loro/../../data.db', 'memes/gente/../../data.db', 'memes/gente/.x.jpg', 'memes/gente/a.exe', 'memes/gente/a\\b.jpg', 'audios', 'memes', '']) {
		await assert.rejects(b.leer(ruta), /no es válida/, ruta);
		await assert.rejects(b.borrar(ruta), /no es válida/, ruta);
		await assert.rejects(b.guardar(ruta, x, ''), /no es válida/, ruta);
	}
	await assert.rejects(b.mover('memes/gente/hola.jpg', 'audios/loro/hola.ogg'), /no es válida/);
	await assert.rejects(b.mover('memes/gente/hola.jpg', 'memes/gente/hola.png'), /no es válida/);
	await assert.rejects(b.guardar('memes/suelta.jpg', x, 'image/jpeg'), /no es válida/);
	// En otra carpeta sí se puede repetir el nombre.
	await b.crearCarpeta('memes/otra');
	await b.guardar('memes/otra/hola.png', x, 'image/png');
	await assert.rejects(b.mover('memes/otra/hola.png', 'memes/gente/hola.png'), /Ya existe/);
	// Dos a la vez con el mismo nombre: entra una sola.
	const r = await Promise.allSettled([1, 2].map(() => b.guardar('memes/gente/doble.jpg', x, 'image/jpeg')));
	assert.deepEqual(r.map((p) => p.status).sort(), ['fulfilled', 'rejected']);
	assert.deepEqual(await rutas(), ['audios/loro', 'memes/gente', 'memes/gente/doble.jpg', 'memes/gente/hola.jpg', 'memes/otra', 'memes/otra/hola.png']);
});

test('si Drive falla no cambia el disco, y avisa si venció el permiso', async () => {
	const { b, estado, rutas } = preparar();
	await b.crearCarpeta('memes/gente');
	await b.guardar('memes/gente/hola.jpg', x, 'image/jpeg');
	estado.falla = 'Google OAuth 400: invalid_grant';
	await assert.rejects(b.borrar('memes/gente/hola.jpg'), /permiso de Google Drive venció/);
	estado.falla = 'otra cosa';
	await assert.rejects(b.guardar('memes/gente/dos.jpg', x, 'image/jpeg'), /No se pudo completar en Google Drive/);
	await assert.rejects(b.sincronizar());
	assert.deepEqual(await rutas(), ['memes/gente', 'memes/gente/hola.jpg']);
});

test('sincronizar trae lo nuevo, borra lo que se sacó de Drive y respeta lo local', async () => {
	const { b, datos, crear, sacar, audios, memes, rutas } = preparar();
	const loro = crear(audios, 'loro');
	const hola = crear(loro, 'hola.ogg', x);
	const gente = crear(memes, 'gente');
	crear(gente, 'meme.png', x);
	crear(gente, 'notas.txt', x);
	crear(memes, 'suelta.png', x);
	await b.crearCarpeta('memes/propia');
	fs.writeFileSync(path.join(datos, 'memes', 'propia', 'local.jpg'), 'x');
	// Formato anterior: imágenes sueltas, y la lista de lo que vino de Drive en un archivo.
	fs.writeFileSync(path.join(datos, 'memes', 'vieja.jpg'), 'x');
	fs.writeFileSync(path.join(datos, 'drive-manifest.json'), '["memes/vieja.jpg"]');
	assert.deepEqual(await b.sincronizar(), { archivos: 2, descargados: 2, borrados: 1, fallidos: 0 });
	assert.ok(!fs.existsSync(path.join(datos, 'drive-manifest.json')));
	assert.ok(!fs.existsSync(path.join(datos, 'memes', 'vieja.jpg')));
	sacar(hola);
	sacar(loro);
	assert.equal((await b.sincronizar()).borrados, 2);
	assert.deepEqual(await rutas(), ['memes/gente', 'memes/gente/meme.png', 'memes/propia', 'memes/propia/local.jpg']);
});

test('lo que agrega el otro proceso mientras se sincroniza no se borra', async () => {
	const { b, db, datos, rutas } = preparar();
	await b.crearCarpeta('memes/gente');
	const { listar } = b.drive;
	let una = true;
	b.drive.listar = async (padre: string, nombre?: string) => {
		const lista = await listar(padre, nombre);
		if (una) {
			una = false;
			fs.writeFileSync(path.join(datos, 'memes', 'gente', 'nueva.jpg'), 'x');
			db.prepare("INSERT INTO archivos_drive VALUES ('memes/gente/nueva.jpg')").run();
		}
		return lista;
	};
	assert.equal((await b.sincronizar()).borrados, 0);
	assert.deepEqual(await rutas(), ['memes/gente', 'memes/gente/nueva.jpg']);
});

test('stickers: se listan del más nuevo al más viejo y se borran con su sonido', async () => {
	const { b, enDrive } = preparar();
	await b.archivarSticker({ webp: x });
	await b.archivarSticker({ webp: x, sonido: x });
	const [nuevo, viejo] = await b.listarStickers();
	assert.deepEqual([nuevo!.sonido, viejo!.sonido], [true, false]);
	assert.deepEqual(await b.leerSticker(nuevo!.nombre), x);
	await b.borrarSticker(nuevo!.nombre);
	assert.deepEqual(enDrive(), ['stickers', `${viejo!.nombre}.webp`].sort());
	await assert.rejects(b.leerSticker(nuevo!.nombre), /ya no existe/);
});

test('sin Drive funciona solo con el disco', async () => {
	const { b, rutas } = preparar(false);
	assert.equal(b.usaDrive, false);
	await b.crearCarpeta('memes/gente');
	await b.guardar('memes/gente/hola.jpg', x, 'image/jpeg');
	await b.mover('memes/gente/hola.jpg', 'memes/gente/chau.jpg');
	assert.deepEqual(await rutas(), ['memes/gente', 'memes/gente/chau.jpg']);
	await assert.rejects(b.listarStickers(), /no está configurado/);
});

test('nombres y tipos de imagen', () => {
	assert.equal(nombreParaComando('  Caño de Éscape (1)!'), 'cano_de_escape_1');
	assert.equal(nombreParaComando('../..'), '');
	assert.equal(tipoDeImagen(Buffer.from([0xff, 0xd8, 0xff, 0])).extension, 'jpg');
	assert.throws(() => tipoDeImagen(Buffer.from('<svg onload=x>')), /no es una imagen/);
	assert.throws(() => tipoDeImagen(Buffer.alloc(0)), /no es una imagen/);
});

test('adjuntos: pasan de la base a Drive, se leen de donde estén y se van con lo que probaban', async () => {
	const { b, db, enDrive, estado, sacar } = preparar();
	const ana = crearUsuario(db, { nombre: 'Ana', jid: 'a', rol: 'owner', estado: 'activo' });
	const png = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from('uno')]);
	const enBase = () => db.prepare('SELECT COUNT(*) FROM adjuntos WHERE contenido IS NOT NULL').pluck().get();
	assert.throws(() => adjuntar(db, ana, { carpeta: 'finales', nombre: 'x', contenido: Buffer.from('<input name="replayid"> battle-log-data') }), /no es una imagen/);
	assert.throws(() => adjuntar(db, ana, { carpeta: 'pokemon', nombre: 'x', contenido: Buffer.alloc(5 * 1024 * 1024 + 1) }), /muy pesado/);

	db.exec("INSERT INTO pokemon_torneos (id, nombre, fecha, reglas, tercer_puesto) VALUES (1, 't', '2027-01-01', '', 0); INSERT INTO pokemon_combates (id, torneo_id, ronda, lugar) VALUES (1, 1, 1, 0)");
	const probar = (contenido: Buffer) => {
		const id = adjuntar(db, ana, { carpeta: 'pokemon', nombre: '2027 Ana vs Beto', contenido });
		db.prepare('INSERT INTO pokemon_pruebas (combate_id, subida_por, adjunto_id) VALUES (1, ?, ?)').run(ana.id, id);
		return id;
	};
	const foto = probar(png);
	const repeticion = probar(Buffer.from('<!DOCTYPE html><input type="hidden" name="replayid" value="1" /><script class="battle-log-data">|move|</script>'));
	assert.deepEqual((await leerAdjunto(db, b, foto)).contenido, png); // todavía en la base

	estado.falla = 'invalid_grant';
	await assert.rejects(pasarAdjuntosADrive(db, b));
	assert.equal(enBase(), 2); // no se perdió nada
	estado.falla = '';
	assert.deepEqual(await pasarAdjuntosADrive(db, b), { subidos: 2, borrados: 0 });
	assert.equal(enBase(), 0);
	assert.deepEqual(enDrive(), [`2027 Ana vs Beto (${foto}).png`, `2027 Ana vs Beto (${repeticion}).html`, 'pokemon'].sort());
	const { contenido, mimetype } = await leerAdjunto(db, b, foto);
	assert.deepEqual([contenido, mimetype], [png, 'image/png']);
	assert.equal((await leerAdjunto(db, b, repeticion)).mimetype, 'text/html');
	assert.deepEqual(await pasarAdjuntosADrive(db, b), { subidos: 0, borrados: 0 });

	// Si se cortó después de subirlo y antes de anotarlo, no queda dos veces.
	db.prepare('UPDATE adjuntos SET contenido = ?, drive_id = NULL WHERE id = ?').run(png, foto);
	await pasarAdjuntosADrive(db, b);
	assert.equal(enDrive().length, 3);

	// Uno que ya sacaron a mano de Drive no traba a los demás.
	db.exec('DELETE FROM pokemon_torneos');
	sacar(db.prepare('SELECT drive_id FROM adjuntos WHERE id = ?').pluck().get(foto) as string);
	Object.assign(b.drive, { aPapelera: ((original) => async (id: string) => {
		if (id === db.prepare('SELECT drive_id FROM adjuntos WHERE id = ?').pluck().get(foto)) throw new Error('Google Drive 404: File not found');
		return original(id);
	})(b.drive.aPapelera) });
	assert.deepEqual(await pasarAdjuntosADrive(db, b), { subidos: 0, borrados: 2 });
	assert.deepEqual([enDrive(), db.prepare('SELECT COUNT(*) FROM adjuntos').pluck().get()], [['pokemon'], 0]);
	await assert.rejects(leerAdjunto(db, b, foto), /ya no existe/);
});

test('adjuntos sin Drive: quedan en la base', async () => {
	const { b, db } = preparar(false);
	const ana = crearUsuario(db, { nombre: 'Ana', jid: 'a', rol: 'owner', estado: 'activo' });
	const png = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');
	db.exec("INSERT INTO pokemon_torneos (id, nombre, fecha, reglas, tercer_puesto) VALUES (1, 't', '2027-01-01', '', 0); INSERT INTO pokemon_combates (id, torneo_id, ronda, lugar) VALUES (1, 1, 1, 0)");
	const id = adjuntar(db, ana, { carpeta: 'pokemon', nombre: 'x', contenido: png });
	db.prepare('INSERT INTO pokemon_pruebas (combate_id, subida_por, adjunto_id) VALUES (1, ?, ?)').run(ana.id, id);
	assert.deepEqual(await pasarAdjuntosADrive(db, b), { subidos: 0, borrados: 0 });
	assert.deepEqual((await leerAdjunto(db, b, id)).contenido, png);
});
