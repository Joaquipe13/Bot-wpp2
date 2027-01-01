import assert from 'assert/strict';
import { createHash } from 'crypto';
import { test } from 'node:test';
import {
	actividadPorPersona, abrirBase, archivosDelChat, asignarTopero, borrarMensaje, buscarEnElChat, buscarUsuario, cargarExportado, completoDesde, contarPalabras, crearEvento, crearTopero, crearUsuario, desarmar, duracion, editarMensaje,
	guardarClase, guardarConfig, guardarGrupos, guardarMensaje, guardarReaccion, horariosDelChat, huecosDelChat, leerExportado, mesesDelChat, nombrarArchivo, palabrasDelChat, podiosDelChat, rangoDe, recontar, resumenDelChat,
	vinculosDelChat, type Db, type MensajeNuevo,
} from '../src';

const GRUPO = '5@g.us';
const huella = (nombre: string) => createHash('sha256').update(nombre).digest();
const seg = (cuando: string) => new Date(`${cuando}:00`).getTime() / 1000;
const terminos = (texto: string, clase: string) => desarmar(texto).filter((t) => t.clase === clase).map((t) => t.valor);

function preparar() {
	const db = abrirBase(':memory:');
	const admin = crearUsuario(db, { nombre: 'admin', jid: '1', rol: 'owner', estado: 'activo' });
	const [ana, beto] = ['Ana', 'Beto'].map((nombre, i) => {
		const { id } = crearUsuario(db, { nombre: `${nombre} Pérez`, jid: `lid${i}`, telefono: `549${i}`, estado: 'activo' });
		asignarTopero(db, id, crearTopero(db, nombre).id);
		return buscarUsuario(db, { id })!;
	});
	crearUsuario(db, { nombre: 'pendiente', jid: 'lid9', estado: 'pendiente' });
	guardarGrupos(db, [{ jid: GRUPO, nombre: 'Grupo', personas: 13 }]);
	let n = 0;
	const decir = (autor: string, cuando: string, texto: string | null, mas: Partial<MensajeNuevo> = {}) => {
		const waId = mas.waId ?? `W${++n}`;
		return guardarMensaje(db, { waId, grupo: GRUPO, autor: { jid: autor }, momento: seg(cuando), tipo: 'texto', texto, ...mas }) ? waId : null;
	};
	return { db, admin, ana: ana!, beto: beto!, decir };
}
const podio = (db: Db, titulo: string, ahora = new Date('2027-03-31T12:00:00')) =>
	podiosDelChat(db, rangoDe('siempre'), ahora).flatMap((g) => g.podios).find((p) => p.titulo === titulo)?.filas.map((f) => `${f.nombre}: ${f.detalle}`);

test('un mensaje se desarma en palabras, emojis, links y rasgos, cada cosa una vez', () => {
	assert.deepEqual(terminos('Holaaaa HOLA qué tal, mañana hay examen y mañana no', 'palabra'), ['hola', 'que', 'tal', 'manana', 'hay', 'examen', 'no']);
	assert.equal(desarmar('Mañana').find((t) => t.clase === 'palabra')!.muestra, 'mañana');
	assert.deepEqual(terminos('😂😂😂 👍🏽 ❤️ 👨‍👩‍👧 🇦🇷 1 © #', 'emoji'), ['😂', '👍', '❤', '👨‍👩‍👧', '🇦🇷']);
	assert.deepEqual(terminos('mirá https://www.youtube.com/watch?v=1 y https://youtu.be/2 y www.Clarin.com/nota', 'link'), ['youtube.com', 'clarin.com']);
	assert.deepEqual(terminos('mirá https://www.youtube.com/watch?v=hola @123456789', 'palabra'), ['mira']);
	const rasgos = (t: string) => terminos(t, 'rasgo');
	assert.deepEqual(['jajaja', 'JAJAJAJ', 'jeje', 'jsjsjs', 'xD', '🤣', 'ajajaj'].map(rasgos), Array(7).fill(['risa']));
	assert.deepEqual(['ojo', 'viejo', 'jujuy', 'hijo', 'ja'].map(rasgos), Array(5).fill([]));
	assert.deepEqual([rasgos('¿venís?'), rasgos('VAMOS CARAJO'), rasgos('OK'), rasgos('/top')], [['pregunta'], ['grito'], [], ['comando']]);
	assert.deepEqual(terminos('/audio jorge', 'palabra'), []);
	assert.deepEqual([' Buen día!! ', 'buen dia', 'Buen díaaaa ☀️'].map((t) => terminos(t, 'frase')[0]), Array(3).fill('buen dia'));
	assert.deepEqual(['jajaja', '😂', 'a'.padEnd(80, ' b'), 'miren https://a.com'].map((t) => terminos(t, 'frase')), Array(4).fill([]));
	assert.deepEqual([contarPalabras('no no y no https://a.com/b @123456 😂'), contarPalabras('/top hoy'), contarPalabras(null)], [4, 0, 0]);
	assert.deepEqual([desarmar(null), desarmar('')], [[], []]);
});

test('se guarda lo de todos los del grupo, y una sola vez', () => {
	const { db, admin, decir } = preparar();
	assert.ok(decir('lid0', '2027-03-01T10:00', 'hola', { waId: 'A' }));
	assert.equal(decir('lid0', '2027-03-01T10:00', 'hola', { waId: 'A' }), null, 'repetido');
	assert.ok(decir('', '2027-03-01T10:01', 'soy ana', { autor: { jid: '999', telefono: '5490' } }), 'por teléfono');
	assert.ok(decir('777', '2027-03-01T10:02', 'desconocido'));
	assert.equal(decir('lid0', '2027-03-01T10:02', 'otro grupo', { grupo: '6@g.us' }), null);
	assert.throws(() => decir('', '2027-03-01T10:02', 'de nadie'));
	guardarConfig(db, admin, { guardarChat: false });
	assert.equal(decir('lid0', '2027-03-01T10:03', 'apagado'), null);
	assert.deepEqual(db.prepare('SELECT texto, fecha, hora FROM chat_mensajes').all(), [{ texto: 'hola', fecha: '2027-03-01', hora: 10 }, { texto: 'soy ana', fecha: '2027-03-01', hora: 10 }, { texto: 'desconocido', fecha: '2027-03-01', hora: 10 }]);
});

test('al editar o borrar, las cuentas se corrigen y el texto borrado no queda', () => {
	const { db, ana, decir } = preparar();
	const cuentas = () => db.prepare('SELECT t.clase, t.valor, c.n FROM chat_cuentas c JOIN chat_terminos t ON t.id = c.termino_id AND t.clase = c.clase ORDER BY 1, 2').raw().all() as Array<[number, string, number]>;
	decir('lid0', '2027-03-01T10:00', 'examen difícil', { waId: 'A' });
	decir('lid0', '2027-03-02T10:00', 'examen', { waId: 'B', tipo: 'foto', archivo: { huella: huella('x'), nombre: null } });
	editarMensaje(db, 'A', 'examen fácil 😂');
	editarMensaje(db, 'no-esta', 'nada');
	assert.deepEqual(cuentas(), [
		[1, 'examen', 2], [1, 'facil', 1], [2, '😂', 1], [5, 'risa', 1],
	]);
	const antes = cuentas();
	recontar(db);
	assert.deepEqual(cuentas(), antes, 'contar todo de nuevo da lo mismo');
	guardarReaccion(db, 'B', { telefono: '5491' }, '👍');
	borrarMensaje(db, 'B');
	borrarMensaje(db, 'B');
	assert.deepEqual(db.prepare('SELECT texto, archivo_id, palabras, borrado FROM chat_mensajes WHERE wa_id = ?').get('B'), { texto: null, archivo_id: null, palabras: 0, borrado: 1 });
	assert.equal(cuentas()[0]![2], 1);
	assert.deepEqual(vinculosDelChat(db, rangoDe('siempre')).destacados, []);
	assert.deepEqual(podio(db, 'El que más borra'), ['Ana: 1 mensaje']);
	assert.deepEqual(podio(db, 'El que más edita'), ['Ana: 1 mensaje']);
	assert.ok(ana);
});

test('una frase se cuenta desde que se repite, con la primera vez incluida', () => {
	const { db, decir } = preparar();
	const frases = () => db.prepare("SELECT t.muestra, c.mes, c.numero_id, c.n FROM chat_cuentas c JOIN chat_terminos t ON t.id = c.termino_id WHERE t.clase = 3 ORDER BY 1, 2, 3").raw().all();
	const sueltas = () => db.prepare('SELECT COUNT(*) FROM chat_frases').pluck().get();
	decir('lid0', '2027-03-01T10:00', 'Quién va', { waId: 'A' });
	decir('lid0', '2027-03-01T10:01', 'yo no', { waId: 'B' });
	assert.deepEqual([frases(), sueltas()], [[], 2]);
	editarMensaje(db, 'B', 'yo sí');
	decir('lid1', '2027-04-01T10:00', 'yo no');
	assert.deepEqual([frases(), sueltas()], [[], 3], 'la que se editó ya no estaba');
	decir('lid1', '2027-04-01T10:01', 'quien va!');
	decir('lid1', '2027-04-01T10:02', 'quién va');
	assert.deepEqual([frases(), sueltas()], [[['Quién va', '2027-03', 1, 1], ['Quién va', '2027-04', 2, 2]], 2]);
	const antes = frases();
	recontar(db);
	assert.deepEqual([frases(), sueltas()], [antes, 2]);
	borrarMensaje(db, 'A');
	assert.deepEqual(frases(), [['Quién va', '2027-04', 2, 2]]);
});

test('lo sumado por hora es siempre lo mismo que contar los mensajes', () => {
	const { db, decir } = preparar();
	const contado = () => db.prepare(`SELECT fecha, numero_id, hora, COUNT(*) AS mensajes, SUM(palabras > 0) AS textos, SUM(palabras) AS palabras, MAX(palabras) AS mas_largo, SUM(tipo = 'foto') AS fotos,
		SUM(tipo = 'sticker') AS stickers, SUM(tipo IN ('video', 'gif')) AS videos, SUM(tipo = 'audio') AS audios, SUM(IIF(tipo = 'audio', COALESCE(segundos, 0), 0)) AS segundos,
		MAX(IIF(tipo = 'audio', COALESCE(segundos, 0), 0)) AS audio_mas_largo, SUM(reenviado) AS reenviados, SUM(editado) AS editados, SUM(borrado) AS borrados FROM chat_mensajes GROUP BY 1, 2, 3`).all();
	const igual = (cuando: string) => assert.deepEqual(db.prepare('SELECT * FROM chat_horas ORDER BY 1, 2, 3').all(), contado(), cuando);
	decir('lid0', '2027-03-01T10:00', 'uno dos tres cuatro', { waId: 'A' });
	decir('lid0', '2027-03-01T10:00', 'repetido', { waId: 'A' });
	decir('lid0', '2027-03-01T10:30', 'uno', { reenviado: true });
	decir('lid0', '2027-03-01T11:00', null, { tipo: 'audio', segundos: 40, waId: 'V' });
	decir('lid0', '2027-03-01T11:10', null, { tipo: 'video', segundos: 90 });
	decir('777', '2027-03-01T10:00', 'otro', { waId: 'O' });
	igual('al guardar');
	editarMensaje(db, 'A', 'dos palabras');
	borrarMensaje(db, 'V');
	igual('al editar y borrar');
	assert.equal(actividadPorPersona(db, rangoDe('siempre'))[0]!.masLargo, 2, 'el más largo baja si se editó');
	recontar(db);
	igual('al contar de nuevo');
	db.exec("DELETE FROM chat_mensajes WHERE wa_id = 'O'");
	igual('al sacar uno a mano');
});

test('palabras, emojis y frases más usadas, de todos y de cada uno', () => {
	const { db, decir } = preparar();
	for (let i = 0; i < 4; i++) decir('lid0', `2027-03-0${i + 1}T10:00`, 'el examen de ALGEBRA 😂😂');
	for (let i = 0; i < 3; i++) decir('lid1', `2027-03-0${i + 1}T11:00`, 'Buen día, mate y examen');
	for (let i = 0; i < 3; i++) decir('lid1', `2027-04-0${i + 1}T11:00`, 'buen dia');
	decir('lid1', '2027-04-05T11:00', 'álgebra https://youtu.be/x');
	const todo = palabrasDelChat(db, rangoDe('siempre'), null);
	assert.deepEqual(todo.palabras, [
		{ texto: 'examen', n: 7, personas: 2, quien: 'Ana' }, { texto: 'buen', n: 6, personas: 1, quien: 'Beto' }, { texto: 'día', n: 6, personas: 1, quien: 'Beto' },
		{ texto: 'álgebra', n: 5, personas: 2, quien: 'Ana' }, { texto: 'mate', n: 3, personas: 1, quien: 'Beto' },
	]);
	assert.deepEqual(todo.emojis, [{ texto: '😂', n: 4, personas: 1, quien: 'Ana' }]);
	assert.deepEqual(todo.frases.slice(0, 2).map((f) => [f.texto, f.n]), [['el examen de ALGEBRA', 4], ['Buen día, mate y examen', 3]]);
	assert.deepEqual(todo.links, [{ texto: 'youtube.com', n: 1, personas: 1, quien: 'Beto' }]);
	assert.deepEqual(todo.tipicas.map((t) => [t.nombre, t.palabras[0]!.texto]), [['Ana', 'álgebra'], ['Beto', 'buen']]);
	assert.equal(todo.largos[0]!.palabras, 5);
	const abril = palabrasDelChat(db, rangoDe('2027-04'), null);
	assert.deepEqual(abril.palabras.map((p) => p.n), [3, 3, 1]);
	assert.deepEqual(palabrasDelChat(db, rangoDe('2027'), buscarUsuario(db, { jid: 'lid0' })!.id).palabras.map((p) => p.texto), ['examen', 'álgebra']);
	assert.deepEqual(buscarEnElChat(db, rangoDe('siempre'), ' Exámen '), { buscado: 'Exámen', total: 7, personas: [{ nombre: 'Ana', n: 4 }, { nombre: 'Beto', n: 3 }] });
	assert.equal(buscarEnElChat(db, rangoDe('siempre'), '😂').total, 4);
	assert.equal(buscarEnElChat(db, rangoDe('siempre'), 'nunca').total, 0);
	assert.deepEqual(mesesDelChat(db), ['2027-04', '2027-03']);
	for (const malo of ['2027-13', 'x', '27', "2027' OR 1"]) assert.throws(() => rangoDe(malo));
});

test('las fotos y los stickers repetidos se reconocen por la huella, y se les puede poner nombre', () => {
	const { db, admin, ana, decir } = preparar();
	const mandar = (autor: string, cuando: string, nombre: string, tipo: 'foto' | 'sticker' | 'audio' | 'archivo', mas = {}) => decir(autor, cuando, null, { tipo, archivo: { huella: huella(nombre), nombre: tipo === 'archivo' ? nombre : null }, ...mas });
	for (const [autor, dia] of [['lid1', '01'], ['lid0', '02'], ['lid0', '03']] as const) mandar(autor, `2027-03-${dia}T10:00`, 'gato', 'sticker');
	mandar('lid0', '2027-03-03T10:01', 'unica', 'foto');
	mandar('lid0', '2027-03-03T10:02', 'apunte.pdf', 'archivo');
	mandar('lid0', '2027-03-04T10:02', 'apunte.pdf', 'archivo');
	mandar('lid1', '2027-03-04T10:03', 'voz', 'audio', { segundos: 75 });
	const { stickers, fotos, archivos } = archivosDelChat(db, rangoDe('siempre'), null);
	assert.deepEqual([stickers.mandados, stickers.distintos, fotos.mandados, fotos.repetidos.length], [3, 1, 1, 0]);
	const gato = stickers.repetidos[0]!;
	assert.deepEqual(gato, { id: gato.id, codigo: huella('gato').toString('hex').slice(0, 6), nombre: null, copia: false, n: 3, personas: 2, quien: 'Ana', primero: { nombre: 'Beto', momento: seg('2027-03-01T10:00') * 1000 } });
	assert.equal(archivos.repetidos[0]!.nombre, 'apunte.pdf');
	nombrarArchivo(db, admin, gato.id, '  El  gato ');
	assert.equal(archivosDelChat(db, rangoDe('2027-03'), ana.id).stickers.repetidos[0]!.nombre, 'El gato');
	assert.throws(() => nombrarArchivo(db, admin, 999, 'x'), /ya no está/);
	assert.throws(() => nombrarArchivo(db, admin, gato.id, 'x'.repeat(61)), /60 letras/);
	assert.deepEqual(podio(db, 'El podcast'), ['Beto: 1 min 15 s']);
	assert.deepEqual(podio(db, 'El que se repite'), ['Ana: 2 veces']);
	assert.deepEqual([59, 60, 3600, 3660].map(duracion), ['59 s', '1 min', '1 h', '1 h 1 min']);
});

test('reacciones, respuestas y menciones entre toperos', () => {
	const { db, ana, beto, decir } = preparar();
	decir('lid0', '2027-03-01T10:00', 'aprobé', { waId: 'A' });
	decir('lid1', '2027-03-01T10:01', '@lid0 bien', { waId: 'B', respondeA: { jid: 'lid0' }, menciona: ['lid0', 'lid0', '777'].map((jid) => ({ jid })) });
	decir('lid0', '2027-03-01T10:02', 'gracias', { respondeA: { jid: 'lid0' } });
	decir('lid0', '2027-03-01T10:03', 'a un desconocido', { respondeA: { jid: '777' } });
	guardarReaccion(db, 'A', { jid: 'lid1' }, '👍', new Date('2027-03-01T10:05:00'));
	guardarReaccion(db, 'A', { jid: 'lid1' }, '🎉', new Date('2027-03-01T10:06:00'));
	guardarReaccion(db, 'A', { jid: '1' }, '🎉', new Date('2027-03-01T10:06:00'));
	guardarReaccion(db, 'A', { jid: '777' }, '👎');
	guardarReaccion(db, 'B', { jid: 'lid0' }, '👍', new Date('2027-03-01T10:07:00'));
	guardarReaccion(db, 'B', { jid: 'lid0' }, null);
	const v = vinculosDelChat(db, rangoDe('2027-03'));
	assert.deepEqual(v.emojis, [{ texto: '🎉', n: 1 }], 'la de quien no tiene topero no cuenta');
	assert.deepEqual(v.destacados, [{ nombre: 'Ana', fecha: '2027-03-01', tipo: 'texto', texto: 'aprobé', n: 1, emojis: '🎉' }]);
	assert.deepEqual(v.respuestas, [{ de: ana.id, a: ana.id, n: 1 }, { de: beto.id, a: ana.id, n: 1 }]);
	assert.deepEqual(v.menciones, [{ de: beto.id, a: ana.id, n: 1 }]);
	assert.deepEqual(v.parejas[0], { nombres: ['Ana', 'Beto'], n: 3 });
	assert.deepEqual(podio(db, 'Al que más le reaccionan'), ['Ana: 1 reacción']);
	assert.deepEqual(podio(db, 'El que se contesta solo'), ['Ana: 1 vez']);
	assert.deepEqual(podio(db, 'El más mencionado'), ['Ana: 1 mención']);
});

test('horarios, rachas, silencios y mensajes en clase', () => {
	const { db, admin, ana, decir } = preparar();
	// 2027-03-15 es lunes. Ana cursa de 08:00 a 10:30.
	crearEvento(db, admin, { tipo: 'cuatrimestre', desde: '2027-03-15', hasta: '2027-06-25', descripcion: '' });
	crearEvento(db, admin, { tipo: 'feriado', desde: '2027-03-22', hasta: '2027-03-22', descripcion: '' });
	const materiaId = db.prepare("SELECT id FROM materias WHERE nombre = 'Física I'").pluck().get() as number;
	guardarClase(db, ana, null, { materiaId, dia: 1, inicio: '08:00', modulos: 3, periodo: 'anual' }, '2027-03-15');
	decir('lid1', '2027-03-15T02:00', 'no me duermo');
	decir('lid0', '2027-03-15T08:10', 'estoy en clase');
	decir('lid0', '2027-03-15T08:12', 'me aburro');
	decir('lid1', '2027-03-15T08:13', 'yo no');
	decir('lid0', '2027-03-15T11:30', 'salí');
	decir('lid0', '2027-03-16T08:10', 'martes');
	decir('lid0', '2027-03-22T08:10', 'feriado');
	assert.deepEqual(podio(db, 'El que escribe en clase'), ['Ana: 2 mensajes']);
	assert.deepEqual(podio(db, 'El madrugador'), ['Ana: 4 mensajes', 'Beto: 1 mensaje']);
	assert.deepEqual(podio(db, 'El nocturno'), ['Beto: 1 mensaje']);
	assert.deepEqual(podio(db, 'El que abre el día'), ['Ana: 3 días']);
	assert.deepEqual(podio(db, 'El monólogo más largo'), ['Ana: 3 mensajes', 'Beto: 1 mensaje']);
	assert.deepEqual(podio(db, 'El que mata la charla'), ['Ana: 2 veces', 'Beto: 2 veces']);
	assert.deepEqual(podio(db, 'Más días seguidos escribiendo'), ['Ana: 2 días', 'Beto: 1 día']);
	assert.deepEqual(podio(db, 'El fantasma'), ['Beto: 16 días', 'Ana: 9 días']);
	assert.deepEqual(podio(db, 'El más callado'), ['Beto: 2 mensajes', 'Ana: 5 mensajes']);
	const h = horariosDelChat(db, rangoDe('siempre'), null);
	assert.deepEqual([h.grilla[0]![8], h.grilla[1]![8], h.grilla[6]![8]], [4, 1, 0]);
	assert.deepEqual(h.diasTop[0], { fecha: '2027-03-15', n: 5 });
	assert.deepEqual(h.silencio, { desde: seg('2027-03-16T08:10') * 1000, hasta: seg('2027-03-22T08:10') * 1000 });
});

test('resumen: totales, todos los toperos y la evolución sin huecos', () => {
	const { db, decir } = preparar();
	const vacio = resumenDelChat(db, rangoDe('siempre'));
	assert.deepEqual([vacio.total.mensajes, vacio.personas.length, vacio.evolucion, podiosDelChat(db, rangoDe('siempre')).length], [0, 2, [], 1]);
	decir('lid0', '2027-03-01T10:00', 'uno dos');
	decir('lid0', '2027-03-03T10:00', 'tres');
	decir('lid1', '2027-05-03T10:00', null, { tipo: 'audio', segundos: 30, archivo: { huella: huella('v'), nombre: null } });
	const todo = resumenDelChat(db, rangoDe('siempre'));
	assert.deepEqual(todo.personas.map((p) => [p.nombre, p.mensajes, p.porcentaje]), [['Ana', 2, 67], ['Beto', 1, 33]]);
	assert.deepEqual([todo.total.palabras, todo.total.audios, todo.total.segundos, todo.total.dias], [3, 1, 30, 3]);
	assert.deepEqual(todo.evolucion, [{ cuando: '2027-03', n: 2 }, { cuando: '2027-04', n: 0 }, { cuando: '2027-05', n: 1 }]);
	const marzo = resumenDelChat(db, rangoDe('2027-03'), new Date('2027-03-04T12:00:00'));
	assert.deepEqual(marzo.evolucion.map((d) => d.n), [1, 0, 1, 0]);
});

test('un chat exportado se lee ordenado y se carga una sola vez', () => {
	const { db, decir } = preparar();
	db.prepare("UPDATE usuarios SET telefono = '5493410000000' WHERE jid = 'lid0'").run();
	db.prepare("UPDATE usuarios SET telefono = '5493410000001' WHERE jid = 'lid1'").run();
	const [ana, beto, otro] = ['+54 9 341 000-0000', '+54 9 341 000-0001', '+54 9 341 000-0002'];
	const hora = (h: string) => `${h}\u202fp.\u202fm.`;
	const texto = [
		`10/8/2026, ${hora('9:47')} - Se añadió al grupo`,
		`10/8/2026, ${hora('9:49')} - ${ana}: jajaja: qué`,
		'hacés',
		`1/8/2026, 12:05\u202fa.\u202fm. - ${beto}: \u200eSTK-1.webp (archivo adjunto)`,
		`10/8/2026, ${hora('9:49')} - ${beto}: \u200eIMG-1.jpg (archivo adjunto)`,
		'mirá @\u2068~ Ana Pérez\u2069 y @\u2068~Nadie\u2069',
		`10/8/2026, ${hora('9:49')} - ${ana}: bien <Se editó este mensaje.>`,
		`10/8/2026, ${hora('9:50')} - ${ana}: ok`,
		`10/8/2026, ${hora('9:50')} - ${ana}: ok`,
		`10/8/2026, ${hora('9:50')} - ${ana}: `,
		`10/8/2026, ${hora('9:51')} - ${ana}: Se eliminó este mensaje.`,
		`10/8/2026, ${hora('9:51')} - ${ana}: ENCUESTA:`,
		'¿Vamos?',
		'OPCIÓN: Sí (2 votos)',
		`10/8/2026, ${hora('9:52')} - ${ana}: <Multimedia omitido>`,
		`10/8/2026, ${hora('9:52')} - ${ana}: Apunte.pdf (archivo adjunto)`,
		`10/8/2026, ${hora('9:53')} - ${otro}: hola`,
		`10/8/2026, ${hora('9:53')} - El Bot: ❌ no`,
		`10/8/2026, ${hora('10:00')} - ${ana}: esto ya lo guardó el bot`,
		`10/8/2026, ${hora('10:00')} - ${ana}: esto no`,
		`10/8/2026, ${hora('10:05')} - ${ana}: esto tampoco se repite`,
	].join('\n');
	const { mensajes, sinNumero } = leerExportado(texto);
	assert.deepEqual([...sinNumero], [['El Bot', 1]]);
	const leidos = mensajes.map((m) => (m.archivo ? { ...m, huella: huella(m.archivo).toString('hex') } : m));
	assert.deepEqual(leidos.slice(0, 4).map((m) => [m.momento - seg('2026-08-10T21:49'), m.tipo, m.texto?.split(' ')[0]]), [
		[seg('2026-08-01T00:05') - seg('2026-08-10T21:49'), 'sticker', undefined], [0, 'texto', 'jajaja:'], [20, 'foto', 'mirá'], [40, 'texto', 'bien'],
	]);
	assert.equal(leidos[1]!.texto, 'jajaja: qué\nhacés');
	assert.deepEqual(leidos.slice(4).map((m) => m.tipo), ['texto', 'texto', 'otro', 'encuesta', 'otro', 'archivo', 'texto', 'texto', 'texto', 'texto']);
	assert.equal(new Set(leidos.map((m) => m.id)).size, leidos.length);

	assert.equal(completoDesde(db), null);
	decir('lid0', '2026-08-10T22:00', 'esto ya lo guardó el bot');
	assert.deepEqual(cargarExportado(db, leidos), { nuevos: 12, estaban: 2 });
	assert.deepEqual(cargarExportado(db, leidos), { nuevos: 0, estaban: 14 });
	assert.equal(completoDesde(db), '2026-08-10');
	const fila = (id: string) => db.prepare('SELECT tipo, texto, palabras, editado, borrado FROM chat_mensajes WHERE wa_id = ?').get(id);
	assert.deepEqual([fila(leidos[2]!.id), fila(leidos[3]!.id), fila(leidos[6]!.id)], [
		{ tipo: 'foto', texto: 'mirá @lid0 y', palabras: 3, editado: 0, borrado: 0 },
		{ tipo: 'texto', texto: 'bien', palabras: 1, editado: 1, borrado: 0 },
		{ tipo: 'otro', texto: null, palabras: 0, editado: 0, borrado: 1 },
	]);
	const mencionados = () => db.prepare('SELECT n.jid FROM chat_menciones c JOIN chat_numeros n ON n.id = c.numero_id ORDER BY n.id').pluck().all();
	assert.deepEqual(mencionados(), ['lid0']);
	assert.deepEqual(db.prepare('SELECT tipo, nombre FROM chat_archivos ORDER BY id').all(), [{ tipo: 'sticker', nombre: null }, { tipo: 'foto', nombre: null }, { tipo: 'archivo', nombre: 'Apunte.pdf' }]);

	decir('', '2026-08-10T22:06', 'yo soy Nadie', { autor: { jid: 'lid7', telefono: '5493410000007', apodo: 'Nadie' } });
	cargarExportado(db, leidos);
	assert.deepEqual(mencionados(), ['lid0', 'lid7'], 'al saberse de quién es el nombre, se completa');
});

test('el exportado de una cuenta con la gente agendada se lee con el número de cada nombre', () => {
	const { db } = preparar();
	const texto = [
		'1/2/2026, 10:00 - Ana Facu: Eliminaste este mensaje.',
		'1/2/2026, 10:01 - Beto 🏀: hola @\u2068Ana Facu\u2069, @\u2068+54 9 341 000-0002\u2069 y @\u2068Otro\u2069',
		'1/2/2026, 10:02 - +54 9 341 000-0002: <Se omitió el mensaje de voz de reproducción única.>',
		'1/2/2026, 10:03 - Otro: no sé quién soy',
		'1/2/2026, 10:04 - Beto 🏀: <Multimedia omitido>',
		'1/2/2026, 10:05 - Beto 🏀: EVENTO: Juntada',
	].join('\n');
	const { mensajes, sinNumero } = leerExportado(texto, new Map([['Ana Facu', '5490000000'], ['Beto 🏀', '5490000001']]));
	assert.deepEqual([...sinNumero], [['Otro', 1]]);
	assert.deepEqual(mensajes.map((m) => [m.autor, m.tipo, m.borrado ?? false]), [['5490000000', 'otro', true], ['5490000001', 'texto', false], ['5493410000002', 'audio', false], ['5490000001', 'otro', false], ['5490000001', 'otro', false]]);
	assert.deepEqual(cargarExportado(db, mensajes), { nuevos: 5, estaban: 0 });
	assert.equal(db.prepare("SELECT texto FROM chat_mensajes WHERE tipo = 'texto'").pluck().get(), 'hola @5490000000, @5493410000002 y');
	assert.deepEqual(db.prepare('SELECT telefono FROM chat_menciones c JOIN chat_numeros n ON n.id = c.numero_id ORDER BY 1').pluck().all(), ['5490000000', '5493410000002']);

	// En el de otra cuenta estaba el archivo que en este faltaba.
	const completo = mensajes.map((m, i) => (i === 3 ? { ...m, tipo: 'sticker' as const, huella: huella('gato').toString('hex') } : m));
	assert.deepEqual(cargarExportado(db, completo), { nuevos: 0, estaban: 5 });
	assert.deepEqual(db.prepare('SELECT m.tipo, a.huella FROM chat_mensajes m JOIN chat_archivos a ON a.id = m.archivo_id').all(), [{ tipo: 'sticker', huella: huella('gato') }]);
});

test('los días que faltan en el exportado no son un silencio ni una ausencia', () => {
	const { db, decir } = preparar();
	const viejo = (autor: string, cuando: string) => decir(autor, cuando, 'hola', { waId: `viejo-${autor}${cuando}` });
	assert.deepEqual(huecosDelChat(db), []);
	decir('lid0', '2027-03-08T10:00', 'en vivo');
	decir('lid1', '2027-03-20T10:00', 'en vivo');
	assert.deepEqual(huecosDelChat(db), [], 'lo que guardó el bot está completo');
	for (const [autor, cuando] of [['lid0', '2026-12-30T10:00'], ['lid1', '2027-01-01T10:00'], ['lid0', '2027-01-01T11:00'], ['lid0', '2027-03-02T10:00'], ['lid1', '2027-03-06T09:00']] as const) viejo(autor, cuando);
	assert.deepEqual(huecosDelChat(db), [{ desde: '2027-01-02', hasta: '2027-03-01' }, { desde: '2027-03-03', hasta: '2027-03-05' }]);

	const silencio = (periodo: string, de: number | null = null) => {
		const s = horariosDelChat(db, rangoDe(periodo), de).silencio;
		return s && [s.desde / 1000, s.hasta / 1000];
	};
	assert.deepEqual(silencio('siempre'), [seg('2027-03-08T10:00'), seg('2027-03-20T10:00')]);
	assert.deepEqual(silencio('2027-01'), [seg('2027-01-01T10:00'), seg('2027-01-01T11:00')]);
	assert.deepEqual(podio(db, 'El fantasma', new Date('2027-03-20T12:00:00')), ['Beto: 13 días', 'Ana: 12 días']);
	assert.deepEqual(resumenDelChat(db, rangoDe('siempre')).evolucion.map((m) => m.n), [1, 2, null, 4]);
	assert.deepEqual(resumenDelChat(db, rangoDe('2027-03'), new Date('2027-03-31T12:00:00')).evolucion.slice(0, 7).map((d) => d.n), [null, 1, null, null, null, 1, 0]);
});

test('de quien no tiene topero se guarda todo y no se muestra nada, hasta que se le asigna uno', () => {
	const { db, ana, beto, decir } = preparar();
	const ceci = { jid: '777', telefono: '549777' };
	const gato = { tipo: 'sticker' as const, archivo: { huella: huella('gato'), nombre: null } };
	// Primero solo por teléfono, como en un chat exportado; después WhatsApp manda los dos.
	decir('', '2027-02-01T10:00', 'mandioca mandioca 🐸', { waId: 'V', autor: { telefono: '549777' } });
	decir('lid0', '2027-03-01T10:00', 'hola', { waId: 'A', menciona: [{ jid: '777' }], respondeA: { jid: '777' } });
	for (const minuto of ['01', '02']) decir('', `2027-03-01T10:${minuto}`, null, { autor: ceci, ...gato });
	decir('lid0', '2027-03-01T10:03', 'dale', gato);
	guardarReaccion(db, 'A', { jid: '777' }, '👍', new Date('2027-03-01T10:05:00'));
	guardarReaccion(db, 'V', { jid: 'lid0' }, '👎', new Date('2027-03-01T10:05:00'));
	decir('', '2027-03-01T14:00', 'mandioca', { autor: ceci });
	decir('lid1', '2027-03-01T15:00', 'buenas');

	const todo = rangoDe('siempre');
	const pantallas = () => JSON.stringify([resumenDelChat(db, todo), podiosDelChat(db, todo), palabrasDelChat(db, todo, null), archivosDelChat(db, todo, null), horariosDelChat(db, todo, null), vinculosDelChat(db, todo), buscarEnElChat(db, todo, 'mandioca')]);
	assert.doesNotMatch(pantallas(), /mandioca"?,"n|🐸|👍|👎|Ceci|null,"mensajes/);
	assert.deepEqual([resumenDelChat(db, todo).total.mensajes, resumenDelChat(db, todo).total.reacciones, buscarEnElChat(db, todo, 'mandioca').total, archivosDelChat(db, todo, null).stickers.mandados], [3, 0, 0, 1]);
	assert.deepEqual(mesesDelChat(db), ['2027-03']);
	const v = vinculosDelChat(db, todo);
	assert.deepEqual([v.respuestas, v.reacciones, v.menciones, v.emojis, v.destacados], [[], [], [], [], []]);
	assert.deepEqual(podio(db, 'El monólogo más largo'), ['Ana: 2 mensajes', 'Beto: 1 mensaje'], 'los del medio no eran de un topero');
	assert.deepEqual([podio(db, 'El que mata la charla'), podio(db, 'El que la revive')], [['Ana: 1 vez'], ['Beto: 1 vez']]);
	assert.deepEqual(horariosDelChat(db, todo, null).silencio, { desde: seg('2027-03-01T10:03') * 1000, hasta: seg('2027-03-01T15:00') * 1000 });

	const { id } = crearUsuario(db, { nombre: 'Ceci', jid: '777', telefono: '549777' });
	db.prepare("UPDATE usuarios SET estado = 'activo' WHERE id = ?").run(id);
	assert.equal(resumenDelChat(db, todo).total.mensajes, 3, 'registrada, pero sin topero');
	asignarTopero(db, id, crearTopero(db, 'Ceci').id);
	assert.deepEqual(resumenDelChat(db, todo).personas.map((p) => [p.nombre, p.mensajes]), [['Ceci', 4], ['Ana', 2], ['Beto', 1]]);
	assert.deepEqual(buscarEnElChat(db, todo, 'mandioca'), { buscado: 'mandioca', total: 2, personas: [{ nombre: 'Ceci', n: 2 }] });
	const { repetidos } = archivosDelChat(db, todo, null).stickers;
	assert.deepEqual([repetidos[0]!.n, repetidos[0]!.quien, repetidos[0]!.primero.nombre], [3, 'Ceci', 'Ceci']);
	const ahora = vinculosDelChat(db, todo);
	assert.deepEqual([ahora.respuestas, ahora.menciones], [[{ de: ana.id, a: id, n: 1 }], [{ de: ana.id, a: id, n: 1 }]]);
	assert.equal(ahora.reacciones.length, 2);
	assert.ok(beto);

	db.prepare("UPDATE usuarios SET estado = 'inactivo' WHERE id = ?").run(id);
	assert.equal(resumenDelChat(db, todo).personas[0]!.nombre, 'Ceci', 'quien se fue sigue');
});
