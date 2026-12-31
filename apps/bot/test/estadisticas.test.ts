import './preparar';
import { crearUsuario, guardarGrupos } from '@top/core';
import { proto, WAMessageStubType, type WAMessage } from '@whiskeysockets/baileys';
import assert from 'assert/strict';
import { test } from 'node:test';
import { db } from '../src/db';
import { anotarCambio, anotarMensaje, anotarReaccionDelChat, leerMensaje } from '../src/whatsapp/estadisticas';

const GRUPO = '5@g.us';
const sha = new Uint8Array(32).fill(7);
let n = 0;
const de = (message: proto.IMessage, key: object = {}): WAMessage =>
	({ key: { remoteJid: GRUPO, participant: '900:3@lid', participantAlt: '549900@s.whatsapp.net', id: `W${++n}`, fromMe: false, ...key }, messageTimestamp: 1_803_900_000, pushName: 'Ada', message }) as WAMessage;
const leer = (message: proto.IMessage) => leerMensaje(de(message));

test('cada tipo de mensaje se lee con lo suyo', () => {
	const texto = leer({ extendedTextMessage: { text: ' hola @901 ', contextInfo: { mentionedJid: ['901@lid', '549903@s.whatsapp.net'], participant: '902:1@lid', quotedMessage: { conversation: 'x' }, isForwarded: true } } })!;
	assert.deepEqual([texto.tipo, texto.texto, texto.autor, texto.respondeA, texto.menciona, texto.reenviado, texto.momento], [
		'texto', 'hola @901', { jid: '900', telefono: '549900', apodo: 'Ada' }, { jid: '902', telefono: null }, [{ jid: '901', telefono: null }, { jid: '549903', telefono: '549903' }], true, 1_803_900_000,
	]);
	const foto = leer({ ephemeralMessage: { message: { imageMessage: { fileSha256: sha, caption: 'mirá' } } } })!;
	assert.deepEqual([foto.tipo, foto.texto, foto.archivo!.huella.equals(Buffer.from(sha)), foto.archivo!.nombre], ['foto', 'mirá', true, null]);
	const tipos: Array<[proto.IMessage, string]> = [
		[{ conversation: 'a' }, 'texto'], [{ stickerMessage: { fileSha256: sha } }, 'sticker'], [{ lottieStickerMessage: { message: { stickerMessage: { fileSha256: sha } } } }, 'sticker'],
		[{ videoMessage: { fileSha256: sha } }, 'video'], [{ videoMessage: { fileSha256: sha, gifPlayback: true } }, 'gif'], [{ ptvMessage: { fileSha256: sha } }, 'video'],
		[{ pollCreationMessageV3: { name: 'x' } }, 'encuesta'], [{ locationMessage: {} }, 'otro'],
	];
	assert.deepEqual(tipos.map(([m]) => leer(m)?.tipo), tipos.map(([, t]) => t));
	const audio = leer({ audioMessage: { fileSha256: sha, seconds: 12, ptt: true } })!;
	assert.deepEqual([audio.tipo, audio.segundos], ['audio', 12]);
	const pdf = leer({ documentWithCaptionMessage: { message: { documentMessage: { fileSha256: sha, fileName: 'a.pdf', caption: 'el apunte' } } } })!;
	assert.deepEqual([pdf.tipo, pdf.archivo!.nombre, pdf.texto], ['archivo', 'a.pdf', 'el apunte']);
});

test('lo que no es un mensaje de una persona en un grupo no se lee', () => {
	const { AssociationType } = proto.MessageAssociation;
	for (const m of [{ reactionMessage: { text: '👍' } }, { protocolMessage: {} }, { pollUpdateMessage: {} }, { senderKeyDistributionMessage: {} }, {}]) assert.equal(leer(m), null);
	assert.equal(leer({ messageContextInfo: { messageAssociation: { associationType: AssociationType.HD_IMAGE_DUAL_UPLOAD } }, associatedChildMessage: { message: { imageMessage: { fileSha256: sha } } } }), null);
	assert.equal(leer({ messageContextInfo: { messageAssociation: { associationType: AssociationType.MEDIA_ALBUM } }, imageMessage: { fileSha256: sha } })?.tipo, 'foto', 'la foto de un álbum sí');
	assert.equal(leerMensaje(de({ conversation: 'privado' }, { remoteJid: '900@lid' })), null);
	assert.equal(leerMensaje(de({ conversation: 'mío' }, { fromMe: true })), null);
});

test('lo que llega pegado al mensaje, después de un corte, también cuenta', () => {
	guardarGrupos(db, [{ jid: GRUPO, nombre: 'Grupo', personas: 13 }]);
	const reaccion = (participant: string, text: string, fromMe = false) => ({ key: { remoteJid: GRUPO, participant, id: 'R', fromMe }, text });
	anotarMensaje({ ...de({ editedMessage: { message: { conversation: 'corregido' } } }, { id: 'JUNTO' }), reactions: [reaccion('901:2@lid', '🔥'), reaccion('902@lid', ''), reaccion('1@lid', '👍', true)] });
	assert.deepEqual(db.prepare('SELECT texto, editado FROM chat_mensajes').all(), [{ texto: 'corregido', editado: 1 }]);
	assert.deepEqual(db.prepare('SELECT r.emoji, n.jid FROM chat_reacciones r JOIN chat_numeros n ON n.id = r.numero_id').all(), [{ emoji: '🔥', jid: '901' }]);
	db.exec('DELETE FROM chat_mensajes');
});

test('se guarda, se edita, se reacciona y se borra', () => {
	crearUsuario(db, { nombre: 'Ada', jid: '900', estado: 'activo' });
	crearUsuario(db, { nombre: 'Memo', jid: '901', estado: 'activo' });
	guardarGrupos(db, [{ jid: GRUPO, nombre: 'Grupo', personas: 13 }]);
	const filas = () => db.prepare('SELECT texto, editado, borrado, (SELECT emoji FROM chat_reacciones WHERE mensaje_id = m.id) AS emoji FROM chat_mensajes m').all();
	const clave = { id: 'EDITAR', remoteJid: GRUPO, participant: '900@lid', fromMe: false };
	anotarMensaje(de({ conversation: 'hola' }, { id: 'EDITAR' }));
	anotarMensaje(de({ conversation: 'nadie' }, { participant: '777@lid', participantAlt: undefined }));
	anotarReaccionDelChat('EDITAR', { jid: '901' }, '🔥');
	anotarCambio({ key: clave, update: { status: 3 } });
	assert.deepEqual(filas(), [{ texto: 'hola', editado: 0, borrado: 0, emoji: '🔥' }, { texto: 'nadie', editado: 0, borrado: 0, emoji: null }]);
	anotarCambio({ key: clave, update: { message: { editedMessage: { message: { conversation: 'chau' } } } } });
	assert.deepEqual(filas().slice(0, 1), [{ texto: 'chau', editado: 1, borrado: 0, emoji: '🔥' }]);
	anotarCambio({ key: clave, update: { message: null, messageStubType: WAMessageStubType.REVOKE } });
	assert.deepEqual(filas().slice(0, 1), [{ texto: null, editado: 1, borrado: 1, emoji: '🔥' }]);
});
