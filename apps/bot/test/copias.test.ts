import './preparar';
import { conCarpetaTemporal, correr, guardarGrupos } from '@top/core';
import { encryptedStream, type proto, type WAMessage } from '@whiskeysockets/baileys';
import assert from 'assert/strict';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { test } from 'node:test';
import { db } from '../src/db';
import { copiarSiEntra } from '../src/whatsapp/copias';
import { anotarMensaje } from '../src/whatsapp/estadisticas';

const GRUPO = '5@g.us';
guardarGrupos(db, [{ jid: GRUPO, nombre: 'Grupo', personas: 13 }]);
let n = 0;
const mandar = (message: proto.IMessage) =>
	anotarMensaje({ key: { remoteJid: GRUPO, participant: '900@lid', id: `C${++n}`, fromMe: false }, messageTimestamp: 1_803_900_000 + n, message } as WAMessage);
/** Lo que se encoló antes ya terminó. */
const esperarCola = () => copiarSiEntra({}, 'texto', Buffer.alloc(0));

/** Un archivo como lo deja WhatsApp: cifrado en su servidor, y la llave en el mensaje. */
async function subir(contenido: Buffer, tipo: 'sticker' | 'audio') {
	const { mediaKey, encFilePath, fileSha256 } = await encryptedStream(contenido, tipo);
	const cifrado = fs.readFileSync(encFilePath);
	fs.rmSync(encFilePath);
	return { cifrado, media: { mediaKey, fileSha256, directPath: `/v/${tipo}`, url: `https://mmg.whatsapp.net/v/${tipo}` } };
}

test('lo que entra entre los más mandados se baja una sola vez, y si falla el bot sigue', async (t) => {
	const webp = await conCarpetaTemporal(async (dir) => {
		await correr('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=512x512', '-frames:v', '1', path.join(dir, 's.webp')]);
		return fs.readFileSync(path.join(dir, 's.webp'));
	});
	const { cifrado, media } = await subir(webp, 'sticker');
	const pedidos: string[] = [];
	let anda = false;
	t.mock.method(globalThis, 'fetch', async (url: string) => (pedidos.push(String(url)), new Response(anda ? new Uint8Array(cifrado) : null, { status: anda ? 200 : 404 })));
	t.mock.method(console, 'error', () => {});
	const copias = () => db.prepare('SELECT a.nombre, a.mimetype, a.subido_por, length(a.contenido) > 100 AS algo FROM adjuntos a JOIN chat_archivos c ON c.adjunto_id = a.id').all();

	mandar({ stickerMessage: media });
	await esperarCola();
	assert.equal(pedidos.length, 0, 'con una sola vez no se baja');
	mandar({ stickerMessage: media });
	await esperarCola();
	assert.deepEqual([pedidos.length, copias().length], [1, 0], 'WhatsApp no lo dio');
	anda = true;
	mandar({ stickerMessage: media });
	await esperarCola();
	const codigo = createHash('sha256').update(webp).digest('hex').slice(0, 6);
	assert.deepEqual(copias(), [{ nombre: `sticker ${codigo}`, mimetype: 'image/webp', subido_por: null, algo: 1 }]);
	mandar({ stickerMessage: media });
	await esperarCola();
	assert.equal(pedidos.length, 2, 'ya estaba');
	assert.equal(db.prepare('SELECT COUNT(*) FROM chat_mensajes').pluck().get(), 4);
});

test('no se guarda lo de ver una sola vez, ni lo que no coincide con su huella', async (t) => {
	const { cifrado, media } = await subir(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(3000, 1)]), 'audio');
	const pedir = t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(cifrado)));
	const antes = db.prepare('SELECT COUNT(*) FROM adjuntos').pluck().get();
	for (let i = 0; i < 2; i++) mandar({ viewOnceMessageV2: { message: { audioMessage: { ...media, viewOnce: true } } } });
	await esperarCola();
	assert.equal(pedir.mock.callCount(), 0);
	for (let i = 0; i < 2; i++) {
		mandar({ audioMessage: { ...media, fileSha256: new Uint8Array(32).fill(3) } });
		await esperarCola();
	}
	assert.equal(pedir.mock.callCount(), 1);
	assert.equal(db.prepare('SELECT COUNT(*) FROM adjuntos').pluck().get(), antes);
	mandar({ audioMessage: media });
	await esperarCola();
	assert.equal(db.prepare('SELECT COUNT(*) FROM adjuntos').pluck().get(), (antes as number) + 1, 'el mismo, mandado normal, sí');
});
