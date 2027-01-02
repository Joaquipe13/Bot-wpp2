import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, abrirPuerta, anotarEstado, armarAviso, buscarJuntada, borrarJuntada, cambiarEstadoJuntada, crearJuntada, crearRol, crearUsuario, DURACION_PUERTA_MS,
	editarJuntada, esperaDeAvisos, genteParaJuntadas, guardarGrupos, guardarPermisos, juntadaDelMensaje, leerReaccion, listarJuntadas, llegarConFrase, llegarConQr, marcarAviso, marcarLlegada,
	pedirAviso, proximasJuntadas, proximoAviso, recuentoJuntadas, registrarWhatsapp, responderJuntada, type DatosJuntada, type Permiso, type Usuario,
} from '../src';

const MINUTO = 60_000;
const EMPIEZA = new Date('2027-01-08T21:00:00').getTime();
const UN_DIA_ANTES = EMPIEZA - 24 * 60 * MINUTO;

function preparar() {
	const db = abrirBase(':memory:');
	const crear = (nombre: string) => crearUsuario(db, { nombre, jid: `jid-${nombre}`, rol: 'miembro', estado: 'activo' });
	const [ana, beto, caro, admin] = ['Ana', 'Beto', 'Caro', 'Admin'].map(crear) as [Usuario, Usuario, Usuario, Usuario];
	const como = (usuario: Usuario) => ({ usuario, administra: usuario === admin });
	const datos = (cambios: Partial<DatosJuntada> = {}): DatosJuntada => ({
		titulo: ' Asado  de fin de año ', fecha: '2027-01-08', hora: '21:00', lugar: 'Lo de Ana', detalle: '', paraTodos: true, organizadores: [], invitados: [], ...cambios,
	});
	const nueva = (cambios: Partial<DatosJuntada> = {}) => crearJuntada(db, ana, datos(cambios));
	return { db, ana, beto, caro, admin, como, datos, nueva };
}

test('la organiza quien la crea, y solo la cambian los organizadores y quien administra', () => {
	const { db, ana, beto, admin, como, datos, nueva } = preparar();
	const id = nueva();
	const j = buscarJuntada(db, como(ana), id, UN_DIA_ANTES);
	assert.deepEqual([j.titulo, j.organizadores.map((o) => o.nombre), j.van, j.respuesta, j.invitados.length], ['Asado de fin de año', ['Ana'], 1, 'va', 4]);
	assert.throws(() => editarJuntada(db, como(beto), id, datos({ organizadores: [beto.id] })), /quien la organiza/);
	editarJuntada(db, como(admin), id, datos({ organizadores: [ana.id, beto.id], lugar: 'Lo de Beto' }));
	cambiarEstadoJuntada(db, como(beto), id, 'confirmada');
	assert.equal(buscarJuntada(db, como(ana), id).estado, 'confirmada');
	assert.throws(() => cambiarEstadoJuntada(db, como(beto), id, 'confirmada'), /ya está confirmada/);
	cambiarEstadoJuntada(db, como(admin), id, 'suspendida', ' llueve ');
	assert.equal(buscarJuntada(db, como(ana), id).motivo, 'llueve');
	assert.throws(() => responderJuntada(db, como(beto), id, 'va', UN_DIA_ANTES), /suspendida/);
	borrarJuntada(db, como(beto), id);
	assert.throws(() => buscarJuntada(db, como(ana), id), /no existe/);
});

test('datos inválidos', () => {
	const { nueva } = preparar();
	for (const mal of [{ titulo: ' ' }, { hora: '25:00' }, { fecha: '2027-02-30' }, { titulo: 'x'.repeat(81) }, { organizadores: [999] }, { paraTodos: false, invitados: [999] }]) {
		assert.throws(() => nueva(mal), `${JSON.stringify(mal)} tendría que fallar`);
	}
});

test('privada: solo la ven los invitados, los organizadores y quien administra', () => {
	const { db, ana, beto, caro, admin, como, datos, nueva } = preparar();
	const id = nueva({ paraTodos: false, invitados: [beto.id] });
	const ven = (u: Usuario) => proximasJuntadas(db, como(u), UN_DIA_ANTES).length;
	assert.deepEqual([ana, beto, caro, admin].map(ven), [1, 1, 0, 1]);
	assert.throws(() => responderJuntada(db, como(caro), id, 'va', UN_DIA_ANTES), /no existe/);
	responderJuntada(db, como(beto), id, 'va', UN_DIA_ANTES);
	// Sacar a alguien se lleva su respuesta; los que quedan conservan la suya.
	editarJuntada(db, como(ana), id, datos({ paraTodos: false, organizadores: [ana.id], invitados: [caro.id] }));
	assert.deepEqual(buscarJuntada(db, como(ana), id).invitados.map((i) => [i.nombre, i.respuesta]), [['Ana', 'va'], ['Caro', null]]);
});

test('para organizar se elige a quien puede crear juntadas, y para invitar a quien las puede ver', () => {
	const { db, ana, beto, caro, admin, como, datos, nueva } = preparar();
	const permisos = (...suyos: Permiso[]) => {
		const { id } = crearRol(db, admin, { nombre: `Rol ${suyos.length}` });
		guardarPermisos(db, admin, id, suyos);
		return id;
	};
	const poner = (usuario: Usuario, rol: number) => db.prepare('UPDATE usuario_roles SET rol_id = ? WHERE usuario_id = ?').run(rol, usuario.id);
	poner(beto, permisos('web:juntadas.ver'));
	// Por el chat puede todo, pero en la web nada: no aparece en ninguna de las dos listas.
	poner(caro, permisos('chat:juntada.ver', 'chat:juntada.crear'));
	const nombres = (lista: Array<{ nombre: string }>) => lista.map((p) => p.nombre);
	const { organizan, invitables } = genteParaJuntadas(db);
	assert.deepEqual([nombres(organizan), nombres(invitables)], [['Admin', 'Ana'], ['Admin', 'Ana', 'Beto']]);

	assert.throws(() => nueva({ organizadores: [ana.id, beto.id] }), /permiso para crear/);
	assert.throws(() => nueva({ paraTodos: false, invitados: [caro.id] }), /permiso para ver/);
	// La que arma desde el chat la organiza igual, y editarla desde la web no la deja afuera.
	const id = crearJuntada(db, caro, datos());
	editarJuntada(db, como(admin), id, datos({ organizadores: [caro.id, ana.id], hora: '22:00' }));
	assert.deepEqual(nombres(buscarJuntada(db, como(ana), id).organizadores).sort(), ['Ana', 'Caro']);
	assert.throws(() => editarJuntada(db, como(admin), id, datos({ organizadores: [caro.id, beto.id] })), /permiso para crear/);

	// A quien ya estaba invitado no se lo echa por perder el permiso, pero si se lo saca no vuelve.
	const privada = nueva({ paraTodos: false, invitados: [beto.id] });
	poner(beto, permisos());
	assert.deepEqual(nombres(genteParaJuntadas(db).invitables), ['Admin', 'Ana']);
	editarJuntada(db, como(ana), privada, datos({ paraTodos: false, organizadores: [ana.id], invitados: [beto.id], hora: '22:00' }));
	assert.deepEqual(nombres(buscarJuntada(db, como(ana), privada).invitados), ['Ana', 'Beto']);
	editarJuntada(db, como(ana), privada, datos({ paraTodos: false, organizadores: [ana.id] }));
	assert.throws(() => editarJuntada(db, como(ana), privada, datos({ paraTodos: false, organizadores: [ana.id], invitados: [beto.id] })), /permiso para ver/);
});

test('respuestas: se cambian y se sacan hasta que termina', () => {
	const { db, beto, como, nueva } = preparar();
	const id = nueva();
	assert.equal(responderJuntada(db, como(beto), id, 'va', UN_DIA_ANTES).van, 2);
	assert.equal(responderJuntada(db, como(beto), id, 'no', UN_DIA_ANTES).van, 1);
	assert.equal(responderJuntada(db, como(beto), id, null, UN_DIA_ANTES).respuesta, null);
	assert.throws(() => responderJuntada(db, como(beto), id, 'va', EMPIEZA + 13 * 60 * MINUTO), /ya pasó/);
	assert.equal(proximasJuntadas(db, como(beto), EMPIEZA + 13 * 60 * MINUTO).length, 0);
});

test('puerta: el QR y la frase valen un rato, y la primera llegada es la que queda', () => {
	const { db, ana, beto, caro, como, nueva } = preparar();
	const id = nueva();
	assert.throws(() => abrirPuerta(db, como(ana), id, UN_DIA_ANTES), /temprano/);
	assert.throws(() => abrirPuerta(db, como(beto), id, EMPIEZA), /quien la organiza/);
	const puerta = abrirPuerta(db, como(ana), id, EMPIEZA);
	assert.notEqual(abrirPuerta(db, como(ana), id, EMPIEZA + DURACION_PUERTA_MS).codigo, puerta.codigo);

	assert.throws(() => llegarConQr(db, como(beto), id, 'cualquiera', EMPIEZA), /ya cambió/);
	assert.throws(() => llegarConQr(db, como(beto), id, puerta.codigo, EMPIEZA + 2 * DURACION_PUERTA_MS), /ya cambió/);
	const llegada = llegarConQr(db, como(beto), id, puerta.codigo, EMPIEZA + DURACION_PUERTA_MS);
	assert.deepEqual([llegada.carnet.numero, llegada.carnet.sorpresa, llegada.repetida], [2, true, false]);
	assert.equal(llegarConQr(db, como(beto), id, puerta.codigo, EMPIEZA + DURACION_PUERTA_MS + 1).repetida, true);

	const abiertas = proximasJuntadas(db, como(caro), EMPIEZA);
	assert.throws(() => llegarConFrase(db, como(caro), abiertas, 'cualquier cosa', EMPIEZA), /no es la frase/);
	assert.equal(llegarConFrase(db, como(caro), abiertas, ` ${puerta.frase.toUpperCase()}! `, EMPIEZA + MINUTO).carnet.nombre, 'Caro');
	assert.throws(() => cambiarEstadoJuntada(db, como(ana), id, 'suspendida'), /Ya llegó gente/);
	assert.throws(() => borrarJuntada(db, como(ana), id), /admin/);
});

test('recuento: cuentan las que se hicieron, con faltazos y sorpresas', () => {
	const { db, ana, beto, caro, admin, como, nueva } = preparar();
	const uno = nueva();
	const dos = nueva({ titulo: 'Otra', fecha: '2027-01-15' });
	const suspendida = nueva({ titulo: 'No va', fecha: '2027-01-16' });
	nueva({ titulo: 'Nadie registró nada', fecha: '2027-01-17' });
	cambiarEstadoJuntada(db, como(ana), suspendida, 'suspendida');
	responderJuntada(db, como(beto), uno, 'va', UN_DIA_ANTES);
	const despues = new Date('2027-02-01T12:00:00').getTime();
	for (const [id, u] of [[uno, ana], [uno, caro], [dos, ana], [dos, beto]] as const) marcarLlegada(db, como(admin), id, u.id, true, despues);
	assert.throws(() => marcarLlegada(db, como(beto), uno, beto.id, true, despues), /quien la organiza/);
	const { juntadas, filas } = recuentoJuntadas(db, 2027, despues);
	assert.equal(juntadas, 2);
	assert.deepEqual(filas.map((f) => [f.puesto, f.nombre, f.fue, f.organizo, f.falto, f.sorpresas, f.palabra]), [
		[1, 'Ana', 2, 2, 0, 0, 100], [2, 'Beto', 1, 0, 1, 1, 0], [2, 'Caro', 1, 0, 0, 1, null],
	]);
	assert.equal(recuentoJuntadas(db, 2026, despues).filas.length, 0);
	marcarLlegada(db, como(ana), dos, beto.id, false, despues);
	assert.equal(listarJuntadas(db, como(ana), '2027-01-15', '2027-01-15')[0]!.llegaron, 1);
});

test('avisos: salen de a uno, de día, en verde y con tope', () => {
	const { db, ana, beto, como, nueva } = preparar();
	const id = nueva();
	assert.throws(() => pedirAviso(db, como(ana), id, 'invitacion', UN_DIA_ANTES), /qué grupo/);
	guardarGrupos(db, [{ jid: '1@g.us', nombre: 'Otro', personas: 3 }, { jid: '2@g.us', nombre: 'Antipala', personas: 15 }]);
	db.prepare("INSERT INTO comando_usos VALUES ('x', '2@g.us', 'top', 9)").run();
	pedirAviso(db, como(ana), id, 'invitacion', UN_DIA_ANTES);
	assert.throws(() => pedirAviso(db, como(ana), id, 'invitacion', UN_DIA_ANTES), /Ya se avisó/);

	assert.match(esperaDeAvisos(db, UN_DIA_ANTES)!, /no está conectado/);
	anotarEstado(db, 'conexion', { estado: 'conectada', desde: 0, motivo: null });
	const noche = new Date('2027-01-07T23:30:00').getTime();
	assert.equal(proximoAviso(db, noche), null);
	const aviso = proximoAviso(db, UN_DIA_ANTES)!;
	assert.deepEqual([aviso.grupo, aviso.tipo], ['2@g.us', 'invitacion']);
	const { texto, mencionar } = armarAviso(db, aviso, 'https://web');
	assert.ok(texto.includes('viernes 8 de enero, 21:00') && texto.includes(`https://web/juntadas/${id}`) && texto.endsWith('@todos'));
	assert.equal(mencionar, null);
	marcarAviso(db, aviso.id, 'enviado', { mensajeId: 'ABC', ahora: UN_DIA_ANTES });
	registrarWhatsapp(db, 'aviso', { momento: UN_DIA_ANTES });
	assert.equal(juntadaDelMensaje(db, 'ABC'), id);
	assert.equal(juntadaDelMensaje(db, 'otro'), null);

	responderJuntada(db, como(beto), id, 'no', UN_DIA_ANTES);
	pedirAviso(db, como(ana), id, 'recordatorio', UN_DIA_ANTES);
	assert.match(esperaDeAvisos(db, UN_DIA_ANTES + MINUTO)!, /diez minutos/);
	const recordatorio = proximoAviso(db, UN_DIA_ANTES + 11 * MINUTO)!;
	assert.deepEqual(armarAviso(db, recordatorio, null).mencionar, ['jid-Admin', 'jid-Caro']);
	assert.equal(proximoAviso(db, EMPIEZA + MINUTO), null);
	assert.equal(db.prepare('SELECT estado FROM avisos WHERE id = ?').pluck().get(recordatorio.id), 'vencido');
});

test('avisos: suspender antes de que salga la invitación no avisa nada', () => {
	const { db, ana, como, nueva } = preparar();
	guardarGrupos(db, [{ jid: '1@g.us', nombre: 'Antipala', personas: 3 }]);
	const id = nueva();
	pedirAviso(db, como(ana), id, 'invitacion', UN_DIA_ANTES);
	cambiarEstadoJuntada(db, como(ana), id, 'suspendida');
	assert.equal(pedirAviso(db, como(ana), id, 'suspension', UN_DIA_ANTES), false);
	assert.deepEqual(db.prepare('SELECT estado FROM avisos').pluck().all(), ['cancelado']);
});

test('reacciones', () => {
	assert.deepEqual(['👍', '👍🏽', '❤️', '👎', '😂', ''].map(leerReaccion), ['va', 'va', 'va', 'no', undefined, null]);
});
