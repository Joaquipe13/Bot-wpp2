import './preparar';
import { abrirPuerta, crearUsuario, guardarGrupos, juntadaDelMensaje, listarJuntadas, proximasJuntadas, anotarEstado, pedirAviso, buscarJuntada, type Usuario } from '@top/core';
import type { WAMessage } from '@whiskeysockets/baileys';
import assert from 'assert/strict';
import { test } from 'node:test';
import { db } from '../src/db';
import { asegurarOwners } from '../src/personas';
import { recibir, recibirReaccion } from '../src/recibir';
import { Emisor } from '../src/whatsapp/emisor';
import { mandarAviso } from '../src/whatsapp/vigilancia';

const GRUPO = '5@g.us';
asegurarOwners();
const crear = (nombre: string, jid: string, rol: 'admin' | 'miembro') => crearUsuario(db, { nombre, jid, rol, estado: 'activo' });
const ada = crear('Ada', '900', 'admin');
const memo = crear('Memo', '901', 'miembro');
const pepe = crear('Pepe', '903', 'miembro');
for (const clave of ['limiteComandos', 'mensajesPorMinuto']) db.prepare('INSERT INTO configuracion VALUES (?, ?)').run(clave, clave === 'limiteComandos' ? '0' : '9999');

let ultimo: { chat: string; texto: string; id: string; menciones?: string[] }[] = [];
let n = 0;
const emisor = new Emisor(db, { dormir: async () => {} });
emisor.conectar({
	sendMessage: async (chat: string, { text, mentions }: { text: string; mentions?: string[] }) => {
		const id = `M${++n}`;
		ultimo.push({ chat, texto: text, id, menciones: mentions });
		return { key: { id } };
	},
} as never);

async function decir(jid: string, texto: string, chat = GRUPO): Promise<string> {
	ultimo = [];
	const key = chat === GRUPO ? { remoteJid: chat, participant: `${jid}@lid` } : { remoteJid: `${jid}@lid` };
	await recibir({ key, message: { conversation: texto } } as WAMessage, ['1:5@s.whatsapp.net'], emisor);
	assert.ok(ultimo.every((m) => m.chat === key.remoteJid), 'solo contesta donde le escribieron');
	return ultimo.map((m) => m.texto).join('\n---\n');
}
const como = (usuario: Usuario) => ({ usuario, administra: false });

test('/register en un grupo no le escribe por privado a nadie', async () => {
	assert.match(await decir('555', '/register'), /escribime \/register por privado/);
	db.prepare("INSERT INTO configuracion VALUES ('telefonoBot', '\"549111\"')").run();
	assert.match(await decir('555', '/register'), /https:\/\/wa\.me\/549111\?text=\/register/);
	assert.match(await decir('555', '/register', 'privado'), /https:\/\/web\.prueba\/registro#[0-9a-f]{48}/);
});

test('lo que no es para el bot no se contesta', async () => {
	assert.equal(await decir('900', 'hola'), '');
	assert.equal(await decir('900', 'el top antipala del día'), '');
});

test('un estado o un canal que empieza con / no se contesta', async () => {
	for (const remoteJid of ['status@broadcast', '1203@newsletter', '55@broadcast']) {
		ultimo = [];
		await recibir({ key: { remoteJid, participant: '900@lid' }, message: { conversation: '/ping' } } as WAMessage, [], emisor);
		assert.equal(ultimo.length, 0, remoteJid);
	}
});

test('con mensajes temporales el bot lee igual', async () => {
	ultimo = [];
	const message = { ephemeralMessage: { message: { extendedTextMessage: { text: '/ping' } } } };
	await recibir({ key: { remoteJid: GRUPO, participant: '900@lid' }, message } as WAMessage, [], emisor);
	assert.match(ultimo[0]!.texto, /Pong/);
});

test('juntada por el chat: armarla, contestar, reaccionar, confirmar y suspender', async () => {
	assert.match(await decir('901', '/juntada'), /No hay ninguna juntada/);
	assert.match(await decir('555', '/juntada'), /No tenés permiso/);
	assert.match(await decir('901', '/juntada crear mañana'), /Uso:/);
	const texto = await decir('901', '/juntada crear mañana 21hs Asado en lo de Seba');
	assert.ok(texto.includes('🍻 *Asado en lo de Seba*') && texto.includes('21:00') && texto.includes('Organiza: Memo'));
	const [juntada] = proximasJuntadas(db, como(memo));
	const mensajeId = ultimo[0]!.id;
	assert.equal(juntadaDelMensaje(db, mensajeId), juntada!.id);

	assert.match(await decir('903', '/voy'), /Anotado: vas a .* Van 2\./);
	assert.match(await decir('903', '/novoy'), /no vas a .* Va 1 persona\./);
	const respuestaDe = (u: Usuario) => buscarJuntada(db, como(u), juntada!.id).respuesta;
	ultimo = [];
	recibirReaccion(mensajeId, '903', '👍🏼');
	assert.equal(respuestaDe(pepe), 'va');
	recibirReaccion(mensajeId, '903', '😂');
	assert.equal(respuestaDe(pepe), 'va');
	recibirReaccion(mensajeId, '903', null);
	assert.equal(respuestaDe(pepe), null);
	recibirReaccion(mensajeId, '555', '👍');
	recibirReaccion('otro', '903', '👍');
	assert.deepEqual([respuestaDe(pepe), ultimo.length], [null, 0]);

	assert.match(await decir('903', '/juntada confirmar'), /quien la organiza/);
	assert.match(await decir('900', '/juntada confirmar'), /Se hace/);
	assert.match(await decir('901', '/juntada suspender Llueve mucho'), /Se suspende .*\nLlueve mucho/);
	assert.match(await decir('903', '/voy'), /No hay ninguna juntada/);
	assert.match(await decir('901', '/juntada fruta'), /Uso:/);
});

test('/llegue con la frase de la puerta', async () => {
	const ahora = new Date();
	const hora = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
	const { crearJuntada, fechaDe } = await import('@top/core');
	const id = crearJuntada(db, ada, { titulo: 'Truco', fecha: fechaDe(ahora), hora, lugar: '', detalle: '', paraTodos: true, organizadores: [], invitados: [] });
	const { frase } = abrirPuerta(db, como(ada), id);
	assert.match(await decir('901', '/llegue'), /Falta la frase/);
	assert.match(await decir('901', '/llegue cualquier cosa'), /no es la frase/);
	assert.match(await decir('901', `/llegue ${frase}`), /Memo\* entró a \*Truco\*\nLlegó en el puesto 2/);
	assert.match(await decir('901', `/llegue ${frase}`), /Ya estabas adentro/);
	assert.match(await decir('903', '/juntada ranking'), /1\. Ada: 1 · 👤 1\n1\. Memo: 1/);
	assert.equal(listarJuntadas(db, como(memo), fechaDe(ahora), fechaDe(ahora))[0]!.llegaron, 2);
});

test('/final: el propio pide la captura del Sysacad y el de otro no', async () => {
	const { asignarTopero, crearEvento, crearTopero, fechaDe, finalesDelAnio } = await import('@top/core');
	const hoy = fechaDe(new Date());
	const [anio, mes, dia] = hoy.split('-');
	crearEvento(db, ada, { tipo: 'cuatrimestre', desde: hoy, hasta: hoy, descripcion: '' });
	asignarTopero(db, ada.id, crearTopero(db, 'Adita').id);
	crearTopero(db, 'Otro');
	const final = (quien: string) => `/final ${quien} materia:Sintaxis nota:8 fecha:${dia}/${mes}/${anio}`;
	assert.match(await decir('900', final('Adita')), /Falta la captura del Sysacad[^]*respondé a la captura/);
	assert.match(await decir('900', final('Otro')), /Felicidades Otro/);

	const mandar = async (message: object) => {
		ultimo = [];
		await recibir({ key: { remoteJid: GRUPO, participant: '900@lid' }, message } as WAMessage, [], emisor);
		return ultimo[0]!.texto;
	};
	const unaVez = { imageMessage: { viewOnce: true } };
	assert.match(await mandar({ imageMessage: { ...unaVez.imageMessage, caption: final('Adita') } }), /una sola vez/);
	assert.match(await mandar({ extendedTextMessage: { text: final('Adita'), contextInfo: { quotedMessage: unaVez, participant: '901@lid' } } }), /una sola vez/);
	assert.equal(finalesDelAnio(db, Number(anio), hoy).filter((f) => f.nombre === 'Adita').length, 0);
});

test('avisos: van al grupo, una vez, y las reacciones cuentan', async () => {
	guardarGrupos(db, [{ jid: GRUPO, nombre: 'Antipala', personas: 4 }]);
	anotarEstado(db, 'conexion', { estado: 'conectada', desde: 0, motivo: null });
	const { crearJuntada } = await import('@top/core');
	const id = crearJuntada(db, ada, { titulo: 'Pileta', fecha: '2090-01-10', hora: '15:00', lugar: 'Club', detalle: '', paraTodos: true, organizadores: [], invitados: [] });
	// A cualquier hora que corra el test.
	db.prepare("INSERT INTO configuracion VALUES ('avisosDesde', '\"00:00\"'), ('avisosHasta', '\"23:59\"')").run();
	pedirAviso(db, como(ada), id, 'invitacion');
	const pedidos: unknown[] = [];
	const conexion = { mencionables: async (grupo: string, ids: string[] | null) => (pedidos.push([grupo, ids]), ['a@lid', 'b@lid']) };
	ultimo = [];
	await mandarAviso(conexion, emisor);
	await mandarAviso(conexion, emisor);
	assert.equal(ultimo.length, 1);
	assert.deepEqual([ultimo[0]!.chat, ultimo[0]!.menciones, pedidos], [GRUPO, ['a@lid', 'b@lid'], [[GRUPO, null]]]);
	recibirReaccion(ultimo[0]!.id, '903', '👎');
	assert.equal(buscarJuntada(db, como(pepe), id).respuesta, 'no');
});
