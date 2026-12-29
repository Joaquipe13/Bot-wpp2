import assert from 'assert/strict';
import { mock, test, type TestContext } from 'node:test';
import {
	abrirBase, agregarModelo, borrarModelo, buscarModelo, cambiarModelo, consultar, consultarModelo, contestar, enOrdenDeUso, crearEvento, crearTopero, crearUsuario, ErrorDeIa,
	guardarFinal, guardarTop, listarMaterias, listarModelos, modelosConClave, moverModelo, relatarTop, respuestasDeIa, type Proveedor,
} from '../src';

const HOY = '2027-04-02';
const CLAVE = 'clave-secretisima-1234567890abcd';

function preparar() {
	const db = abrirBase(':memory:');
	const owner = crearUsuario(db, { nombre: 'owner', jid: 'o', rol: 'owner', estado: 'activo' });
	const agregar = (proveedor: Proveedor, modelo = 'modelo-x', clave = CLAVE) => agregarModelo(db, owner, { proveedor, modelo, clave });
	return { db, owner, agregar };
}

interface Pedido {
	url: string;
	cuerpo: any;
	encabezados: Headers;
}
/** Reemplaza internet: cada respuesta es un estado de error o lo que devuelve el proveedor. */
function simular(t: TestContext, ...respuestas: Array<number | object | 'sin conexión'>): Pedido[] {
	const pedidos: Pedido[] = [];
	const falso = mock.method(globalThis, 'fetch', async (url: string | URL | Request, opciones?: RequestInit) => {
		pedidos.push({ url: String(url), cuerpo: JSON.parse(String(opciones?.body)), encabezados: new Headers(opciones?.headers) });
		const r = respuestas.shift() ?? 500;
		if (r === 'sin conexión') throw new TypeError('fetch failed');
		if (typeof r === 'number') return Response.json({ error: { message: `mal la clave ${CLAVE}` } }, { status: r });
		return Response.json(r);
	});
	t.after(() => falso.mock.restore());
	return pedidos;
}
const chat = (content: string) => ({ choices: [{ message: { role: 'assistant', content } }] });
const claude = (text: string, stop_reason = 'end_turn') => ({ id: 'm', type: 'message', role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text }], stop_reason });
const grok = (text: string) => ({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }] });

test('la clave se guarda pero no se muestra ni queda en la auditoría', () => {
	const { db, owner, agregar } = preparar();
	const id = agregar('groq');
	assert.equal(buscarModelo(db, id).clave, CLAVE);
	assert.deepEqual(listarModelos(db), [{ id, proveedor: 'groq', modelo: 'modelo-x', termina: 'abcd', bien: 0, mal: 0, ultimo: null, descansaHasta: null }]);
	assert.throws(() => agregar('groq'), /ya está cargada/);
	const otra = agregar('groq', 'modelo-x', `${CLAVE}-2`); // otra clave del mismo modelo
	assert.throws(() => cambiarModelo(db, owner, otra, { modelo: 'modelo-x', clave: CLAVE }), /ya está cargada/);
	borrarModelo(db, owner, otra);
	for (const mala of ['', 'corta', 'con espacios en el medio x', 'a\nb'.repeat(10)]) assert.throws(() => agregar('groq', 'otro', mala), /no parece válida/);
	assert.throws(() => agregar('groq', '../<b>'), /nombre del modelo/);

	cambiarModelo(db, owner, id, { modelo: 'nuevo', clave: null });
	assert.deepEqual([buscarModelo(db, id).modelo, buscarModelo(db, id).clave], ['nuevo', CLAVE]);
	cambiarModelo(db, owner, id, { modelo: 'nuevo', clave: `  ${CLAVE}zz\n` });
	assert.equal(buscarModelo(db, id).clave, `${CLAVE}zz`);
	borrarModelo(db, owner, id);
	assert.throws(() => buscarModelo(db, id), /ya no está/);
	const auditoria = db.prepare("SELECT accion, detalle FROM auditoria WHERE accion LIKE 'ia.%' ORDER BY id").all() as Array<{ accion: string; detalle: string }>;
	assert.deepEqual(auditoria.map((a) => a.accion), ['ia.agregar', 'ia.agregar', 'ia.borrar', 'ia.cambiar', 'ia.cambiar', 'ia.borrar']);
	assert.ok(!JSON.stringify(auditoria).includes('secretisima'));
});

test('se ordenan', () => {
	const { db, owner, agregar } = preparar();
	const [a, b, c] = [agregar('groq'), agregar('gemini'), agregar('claude')];
	moverModelo(db, owner, c, 'arriba');
	assert.deepEqual(modelosConClave(db).map((m) => m.id), [a, c, b]);
	moverModelo(db, owner, a, 'abajo');
	assert.deepEqual(modelosConClave(db).map((m) => m.id), [c, a, b]);
	assert.throws(() => moverModelo(db, owner, b, 'abajo'), /no se puede mover/);
});

test('a cada proveedor se le habla en su formato', async (t) => {
	const { db, agregar } = preparar();
	const pedidos = simular(t, chat('<think>mmm</think>**Hola** Groq'), chat('Hola Gemini'), claude('Hola Claude'), grok('Hola Grok'));
	const consulta = { sistema: 'S', mensaje: 'M' };
	const textos: string[] = [];
	for (const [p, modelo] of [['groq', 'openai/gpt-oss-120b'], ['gemini', 'gem-1'], ['claude', 'c-1'], ['grok', 'grok-1']] as const) textos.push(await consultarModelo(db, buscarModelo(db, agregar(p, modelo)), consulta));
	assert.deepEqual(textos, ['*Hola* Groq', 'Hola Gemini', 'Hola Claude', 'Hola Grok']);
	assert.deepEqual(pedidos.map((p) => new URL(p.url).host), ['api.groq.com', 'generativelanguage.googleapis.com', 'api.anthropic.com', 'api.grok.com']);
	assert.ok(pedidos.every((p) => p.encabezados.get('authorization') === `Bearer ${CLAVE}`));
	assert.ok(pedidos.every((p) => !p.url.includes(CLAVE)));
	const turnos = [{ role: 'system', content: 'S' }, { role: 'user', content: 'M' }];
	assert.deepEqual(pedidos.map((p) => p.cuerpo.messages ?? p.cuerpo.input), [turnos, turnos, [turnos[1]], turnos]);
	assert.deepEqual([pedidos[0]!.cuerpo.reasoning_effort, pedidos[2]!.cuerpo.system, pedidos[3]!.cuerpo.store], ['low', 'S', false]);
});

test('si una falla sigue con la próxima, y queda anotado por qué', async (t) => {
	const { db, agregar } = preparar();
	const ids = [agregar('groq'), agregar('gemini'), agregar('claude'), agregar('grok')];
	assert.equal(simular(t, 429, 'sin conexión', claude('', 'refusal'), grok('Acá estoy')).length, 0);
	assert.equal(await consultar(db, { sistema: 's', mensaje: 'm' }, 'ana'), 'Acá estoy');
	assert.deepEqual(listarModelos(db).map((m) => [m.id, m.bien, m.mal, m.ultimo?.error]), [
		[ids[0], 0, 1, 'Llegó a su límite de uso.'],
		[ids[1], 0, 1, 'No contestó a tiempo o no se pudo conectar.'],
		[ids[2], 0, 1, 'No quiso contestar.'],
		[ids[3], 1, 0, null],
	]);
	assert.equal(respuestasDeIa(db, 'ana'), 1); // los intentos fallidos no le cuentan
});

test('la que falló descansa un rato, y no se le hace esperar a nadie', async (t) => {
	const { db, owner, agregar } = preparar();
	const [a, b] = [agregar('groq'), agregar('groq', 'modelo-x', `${CLAVE}-2`)];
	const pedidos = simular(t, 429, chat('uno'), chat('dos'), 429, chat('tres'));
	const preguntar = () => consultar(db, { sistema: 's', mensaje: 'm' });
	const orden = (ahora?: number) => enOrdenDeUso(db, ahora).map((m) => m.id);
	assert.equal(await preguntar(), 'uno');
	assert.deepEqual(orden(), [b, a]);
	assert.ok(listarModelos(db)[0]!.descansaHasta! > Date.now() && listarModelos(db)[1]!.descansaHasta === null);
	assert.equal(await preguntar(), 'dos'); // va directo a la que anda
	assert.equal(pedidos.length, 3);
	assert.equal(await preguntar(), 'tres'); // si no queda otra, prueba igual con la que descansaba
	assert.deepEqual(orden(), [a, b]);
	assert.deepEqual(orden(Date.now() + 11 * 60_000), [a, b]);
	cambiarModelo(db, owner, b, { modelo: 'otro', clave: null }); // al cambiarla empieza de cero
	assert.deepEqual([listarModelos(db)[1]!.descansaHasta, listarModelos(db)[1]!.mal], [null, 0]);
});

test('los errores no repiten lo que dijo el proveedor', async (t) => {
	const { db, agregar } = preparar();
	const [groq, claudeId] = [agregar('groq'), agregar('claude')];
	simular(t, 401, 401, 404, 503, chat('  '), {}, 400);
	const falla = async (id: number, que: RegExp) =>
		assert.rejects(consultarModelo(db, buscarModelo(db, id), { sistema: 's', mensaje: 'm' }), (e: Error) => e instanceof ErrorDeIa && que.test(e.message) && !e.message.includes('secretisima'));
	await falla(groq, /clave no es válida/);
	await falla(claudeId, /clave no es válida/);
	await falla(claudeId, /modelo no existe/);
	await falla(groq, /problema \(503\)/);
	await falla(groq, /vacío/);
	await falla(groq, /vacío/);
	await falla(groq, /Revisá la clave/);
	simular(t);
	assert.equal(await consultar(db, { sistema: 's', mensaje: 'm' }), null);
	assert.equal(await consultar(abrirBase(':memory:'), { sistema: 's', mensaje: 'm' }), null);
});

// 2027-03-15 es lunes. Ana gana siempre; Dani entra el primer día y vuelve el último.
function jugar() {
	const { db, owner, agregar } = preparar();
	crearEvento(db, owner, { tipo: 'cuatrimestre', desde: '2027-03-15', hasta: '2027-04-09', descripcion: '' });
	const [ana, beto, caro, dani, eva] = ['Ana', 'Beto', 'Caro', 'Dani', 'Eva'].map((n) => crearTopero(db, n).id) as [number, number, number, number, number];
	const dias = ['15', '16', '17', '18', '19', '22', '23', '24', '25', '26'].map((d) => `2027-03-${d}`);
	dias.forEach((fecha, i) => guardarTop(db, owner, { fecha, toperoIds: i === 0 ? [dani, caro, beto] : i < 5 ? [ana, beto, caro] : [ana, caro, eva] }, HOY));
	guardarFinal(db, owner, { toperoId: beto, materiaId: listarMaterias(db)[0]!.id, nota: 8, fecha: '2027-03-20' }, HOY);
	guardarTop(db, owner, { fecha: '2027-03-29', toperoIds: [ana, dani, caro] }, HOY);
	return { db, agregar };
}

test('el relato lleva las rachas y la tendencia ya calculadas', async (t) => {
	const { db, agregar } = jugar();
	agregar('groq');
	const pedidos = simular(t, chat('¡Golazo!'));
	assert.equal(await relatarTop(db, '2027-03-29', HOY), '¡Golazo!');
	const datos: string = pedidos[0]!.cuerpo.messages[1].content;
	for (const linea of [
		'Torneo: Apertura 2027. Quedan 6 días de cursada.',
		'Top del lunes 29 de marzo, del primero al último, con los puntos que suma cada uno:\nAna +3, Dani +2, Caro +1',
		'Ana sale primero por 10.ª vez seguida.',
		'Ana lleva 10 tops seguidos adentro.',
		'Caro lleva 11 tops seguidos adentro.',
		'Dani vuelve después de 9 tops afuera.',
		'Dani sube del puesto 5 al 3 en la tabla.',
		'1. Ana: 30 puntos (10 veces en el top, 10 primero)',
		'3. Beto: 5 puntos (5 veces en el top, 0 primero, los finales le restaron 4)',
		'Beto: 0 puntos en los últimos 5 tops y 8 en los 5 anteriores (baja)',
	]) assert.ok(datos.includes(linea), `${linea}\n---\n${datos}`);
	assert.equal(await relatarTop(db, '2027-03-30', HOY), null); // sin top no se gasta un pedido
	assert.equal(pedidos.length, 1);
});

test('las preguntas llevan los datos que esa persona puede ver, y nunca su número', async (t) => {
	const { db, agregar } = jugar();
	agregar('groq');
	const pedidos = simular(t, chat('Viene ganando Ana'), chat('NO_ENTIENDO'), chat('Hola'));
	const base = { texto: '¿quién gana?', nombre: 'Beto', quien: '5491100000000', citado: '', comandos: '/top — el ranking', ve: { top: true, finales: true } };
	assert.equal(await contestar(db, base, HOY), 'Viene ganando Ana');
	assert.equal(await contestar(db, { ...base, ve: { top: true, finales: false } }, HOY), 'no-entiende');
	await contestar(db, { ...base, citado: 'x'.repeat(900), ve: { top: false, finales: false } }, HOY);
	const [todo, sinFinales, nada] = pedidos.map((p) => p.cuerpo.messages[1].content as string) as [string, string, string];
	assert.ok(/1\. Ana: 30 puntos/.test(todo) && /Beto: rindió 1 y aprobó 1/.test(todo) && /\/top — el ranking/.test(todo) && /<pregunta de="Beto">\n¿quién gana\?/.test(todo) && !/responde>/.test(todo));
	assert.ok(/1\. Ana/.test(sinFinales) && !/rindió/.test(sinFinales));
	assert.ok(!/Ana/.test(nada) && /no tiene permiso/.test(nada) && /x{500}\n/.test(nada) && !/x{501}/.test(nada));
	assert.ok(pedidos.every((p) => !JSON.stringify(p.cuerpo).includes('5491100000000')));
});
