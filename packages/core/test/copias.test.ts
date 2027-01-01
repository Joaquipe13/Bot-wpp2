import assert from 'assert/strict';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { test } from 'node:test';
import {
	abrirBase, archivosDelChat, asignarTopero, Biblioteca, borrarMensaje, buscarCopia, conCarpetaTemporal, copiasQueFaltan, correr, crearTopero, crearUsuario, faltaCopia, guardarCopia, guardarGrupos, guardarMensaje, leerAdjunto, pasarAdjuntosADrive, prepararCopia, rangoDe,
	recortarCopias, type TipoMensaje,
} from '../src';

const GRUPO = '5@g.us';
const huella = (nombre: string) => createHash('sha256').update(nombre).digest();
const webp = (relleno: number) => ({ mimetype: 'image/webp', contenido: Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.alloc(relleno - 12)]) });

function preparar() {
	const db = abrirBase(':memory:');
	const topero = (nombre: string) => asignarTopero(db, crearUsuario(db, { nombre, jid: nombre.toLowerCase(), estado: 'activo' }).id, crearTopero(db, nombre).id);
	topero('Ana');
	topero('Beto');
	guardarGrupos(db, [{ jid: GRUPO, nombre: 'Grupo', personas: 13 }]);
	let n = 0;
	const mandar = (nombre: string, veces: number, { mes = '2027-03', autor = 'ana', tipo = 'sticker' as TipoMensaje } = {}) => {
		for (let i = 0; i < veces; i++) {
			guardarMensaje(db, { waId: `W${++n}`, grupo: GRUPO, autor: { jid: autor }, momento: new Date(`${mes}-10T10:00:00`).getTime() / 1000 + n, tipo, texto: null, archivo: { huella: huella(nombre), nombre: null } });
		}
		return `W${n}`;
	};
	const id = (nombre: string) => db.prepare('SELECT id FROM chat_archivos WHERE huella = ?').pluck().get(huella(nombre)) as number;
	const conCopia = () => (db.prepare('SELECT huella FROM chat_archivos WHERE adjunto_id IS NOT NULL ORDER BY id').pluck().all() as Buffer[]).map((h) => h.toString('hex'));
	return { db, mandar, id, conCopia, topero };
}
const hex = (...nombres: string[]) => nombres.map((n) => huella(n).toString('hex'));

test('hay que tener copia de los primeros de cada período, y no de los demás', () => {
	const { db, mandar, id } = preparar();
	for (let i = 0; i < 20; i++) mandar(`marzo${i}`, 30 - i);
	mandar('una vez', 1);
	mandar('video', 5, { tipo: 'video' });
	mandar('foto', 2, { tipo: 'foto' });
	const faltan = () => [...copiasQueFaltan(db).keys()];
	const marzo = Array.from({ length: 15 }, (_, i) => `marzo${i}`);
	assert.deepEqual(faltan().sort(), hex(...marzo, 'foto').sort());
	assert.equal(copiasQueFaltan(db).get(hex('foto')[0]!)!.tipo, 'foto');

	assert.equal(faltaCopia(db, huella('marzo0')), id('marzo0'));
	assert.deepEqual(['marzo19', 'una vez', 'video', 'nunca'].map((n) => faltaCopia(db, huella(n))), [null, null, null, null]);
	mandar('una vez', 1, { mes: '2027-04' });
	assert.equal(faltaCopia(db, huella('una vez')), null, 'dos veces, pero en meses distintos y lejos de los primeros del año');
	mandar('una vez', 1, { mes: '2027-04' });
	assert.equal(faltaCopia(db, huella('una vez')), id('una vez'), 'entre los primeros de abril');

	// Lo que Beto mandó más no llega a los del grupo, pero se ve al filtrar por él, también en un año o un mes.
	for (let i = 0; i < 16; i++) mandar(`beto${i}`, 4, { autor: 'beto', mes: '2026-05' });
	mandar('de beto', 3, { autor: 'beto' });
	assert.ok(faltan().includes(hex('de beto')[0]!));
	// Y lo de alguien sin topero va al final, para cuando tenga uno.
	mandar('de otro', 50, { autor: 'otro' });
	const orden = faltan();
	assert.ok(orden.indexOf(hex('de otro')[0]!) > orden.indexOf(hex('de beto')[0]!));
});

test('al pasarse del límite se sueltan las menos importantes, y las que salieron de los primeros puestos', async () => {
	const { db, mandar, id, conCopia } = preparar();
	for (const [nombre, veces] of [['a', 9], ['b', 8], ['c', 7]] as const) mandar(nombre, veces);
	for (const nombre of ['a', 'b', 'c']) guardarCopia(db, id(nombre), webp(1000));
	guardarCopia(db, id('a'), webp(5000)); // ya estaba
	assert.equal(db.prepare('SELECT SUM(bytes) FROM chat_archivos').pluck().get(), 3000);
	recortarCopias(db);
	assert.deepEqual(conCopia(), hex('a', 'b', 'c'));
	recortarCopias(db, 2500);
	assert.deepEqual(conCopia(), hex('a', 'b'));
	assert.equal(faltaCopia(db, huella('c')), id('c'), 'si después hay lugar, vuelve');

	for (let i = 0; i < 14; i++) mandar(`nuevo${i}`, 20);
	recortarCopias(db);
	assert.deepEqual(conCopia(), hex('a'), 'b quedó en el puesto 16');

	// Lo que se soltó se borra solo, junto con los demás adjuntos sueltos.
	const biblioteca = { usaDrive: false } as Biblioteca;
	assert.deepEqual(await pasarAdjuntosADrive(db, biblioteca), { subidos: 0, borrados: 2 });
	assert.equal(db.prepare('SELECT nombre FROM adjuntos').pluck().get(), `sticker ${hex('a')[0]!.slice(0, 6)}`);
});

test('se ve solo lo que mandó un topero', async () => {
	const { db, mandar, id, topero } = preparar();
	const biblioteca = { usaDrive: false } as Biblioteca;
	mandar('a', 1);
	const ultimo = mandar('a', 1);
	mandar('de otro', 2, { autor: 'otro' });
	for (const nombre of ['a', 'de otro']) guardarCopia(db, id(nombre), webp(20));
	const vistos = () => archivosDelChat(db, rangoDe('siempre'), null).stickers.repetidos.map((r) => [r.id, r.copia]);
	assert.deepEqual(vistos(), [[id('a'), true]]);
	const { nombre, mimetype, contenido } = await leerAdjunto(db, biblioteca, buscarCopia(db, id('a')));
	assert.deepEqual([nombre.endsWith('.webp'), mimetype, contenido.length], [true, 'image/webp', 20]);
	assert.throws(() => buscarCopia(db, id('de otro')), /no hay copia/);
	assert.throws(() => buscarCopia(db, 999), /no hay copia/);
	topero('Otro');
	assert.ok(buscarCopia(db, id('de otro')));

	// Si lo borran para todos y queda uno solo, sale.
	borrarMensaje(db, ultimo);
	recortarCopias(db);
	assert.throws(() => buscarCopia(db, id('a')), /no hay copia/);
});

test('las fotos se achican, los audios quedan como nota de voz y lo que no es no pasa', async () => {
	const { foto, mp3, quieto, animado } = await conCarpetaTemporal(async (dir) => {
		const crear = async (nombre: string, args: string[]) => (await correr('ffmpeg', ['-v', 'error', '-f', 'lavfi', ...args, path.join(dir, nombre)]), fs.readFileSync(path.join(dir, nombre)));
		return { foto: await crear('f.jpg', ['-i', 'testsrc=size=1200x1600', '-frames:v', '1']), mp3: await crear('a.mp3', ['-i', 'sine=duration=1']),
			quieto: await crear('q.webp', ['-i', 'testsrc=size=512x512', '-frames:v', '1']), animado: await crear('m.webp', ['-i', 'testsrc=size=512x512:rate=20:duration=2', '-c:v', 'libwebp_anim']) };
	});
	const chica = await prepararCopia('foto', foto);
	assert.deepEqual([chica.mimetype, chica.contenido.toString('latin1', 8, 12), chica.contenido.length < foto.length], ['image/webp', 'WEBP', true]);
	const medidas = (webp: Buffer) =>
		conCarpetaTemporal(async (dir) => {
			fs.writeFileSync(path.join(dir, 'x.webp'), webp);
			return (await correr('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'csv=p=0', path.join(dir, 'x.webp')])).trim();
		});
	assert.equal(await medidas(chica.contenido), '600,800,1');
	assert.equal(await medidas((await prepararCopia('sticker', quieto)).contenido), '320,320,1');
	assert.equal(await medidas((await prepararCopia('sticker', animado)).contenido), '224,224,20', 'sigue animado, con la mitad de los cuadros');
	const unCuadro = Buffer.from(animado.subarray(0, animado.indexOf('ANMF', animado.indexOf('ANMF') + 4)));
	unCuadro.writeUInt32LE(unCuadro.length - 8, 4);
	assert.equal(await medidas((await prepararCopia('sticker', unCuadro)).contenido), '320,320,1', 'dice ser animado y tiene un solo cuadro');
	const voz = await prepararCopia('audio', mp3);
	assert.deepEqual([voz.mimetype, voz.contenido.toString('latin1', 0, 4)], ['audio/ogg', 'OggS']);
	assert.equal((await prepararCopia('audio', voz.contenido)).contenido, voz.contenido, 'la nota de voz queda igual');
	await assert.rejects(prepararCopia('sticker', Buffer.from('PK\x03\x04')), /no es una imagen/);
	await assert.rejects(prepararCopia('audio', Buffer.concat([Buffer.from('OggS'), Buffer.alloc(2_000_001)])), /Pesa mucho/);
});
