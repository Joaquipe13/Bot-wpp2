import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, apoyarCategoria, borrarAwards, buscarUsuario, cambiarFechasAwards, cerrarAwards, crearAwards, crearUsuario, edicionEnCurso, faseDe, guardarPermisos, historicoDeAwards,
	modificarUsuario, organizarCategoria, pendientesDeEventos, proponerCategoria, publicarAwards, resultadosDeAwards, rolBase, verAwards, votarCategoria, type DatosOpcion, type EstadoCategoria,
	type FechasAwards, type TipoCategoria, type Usuario,
} from '../src';
import { cifrarVoto, claveNueva, contarVotos, descifrarVoto, ternar } from '../src/eventos/votos';

const FECHAS: FechasAwards = { proponerHasta: '2027-10-10', categoriasHasta: '2027-10-20', votarDesde: '2027-11-01', votarHasta: '2027-11-10', premiacion: '2027-11-20' };
const [PROPONEN, APOYAN, PREPARAN, VOTAN, CERRADA] = ['2027-10-10', '2027-10-15', '2027-10-25', '2027-11-05', '2027-11-11'];

function preparar() {
	const db = abrirBase(':memory:');
	const crear = (nombre: string, rol: any = 'miembro') => crearUsuario(db, { nombre, jid: `${nombre}@x`, rol, estado: 'activo' });
	const owner = crear('Olga', 'owner');
	const [ana, beto, caro, dani] = ['Ana', 'Beto', 'Caro', 'Dani'].map((n) => crear(n)) as [Usuario, Usuario, Usuario, Usuario];
	guardarPermisos(db, owner, rolBase(db, 'miembro').id, ['web:awards.ver', 'web:awards.proponer', 'web:awards.votar']);
	crearAwards(db, owner, { anio: 2027, ...FECHAS });
	const proponer = (quien: Usuario, nombre: string, tipo: TipoCategoria = 'persona', votos = 3, hoy = PROPONEN) => {
		proponerCategoria(db, quien, { nombre, detalle: '', tipo, votos }, { organiza: quien === owner, hoy: hoy! });
		return db.prepare('SELECT MAX(id) FROM award_categorias').pluck().get() as number;
	};
	const ver = (quien: Usuario, hoy: string) => verAwards(db, quien, { organiza: quien === owner, vota: true, hoy })!;
	const una = (quien: Usuario, id: number, hoy: string) => ver(quien, hoy).categorias.find((c) => c.id === id)!;
	const organizar = (id: number, cambios: { estado?: EstadoCategoria; tipo?: TipoCategoria; votos?: number; opciones?: DatosOpcion[] } = {}, hoy = PREPARAN) => {
		const { nombre, detalle, tipo, votos } = una(owner, id, PREPARAN!);
		organizarCategoria(db, owner, id, { nombre, detalle, tipo, votos, estado: 'aceptada', opciones: [], ...cambios }, hoy!);
	};
	return { db, crear, owner, ana, beto, caro, dani, proponer, ver, una, organizar };
}

test('las fases salen de las fechas, y las fechas van en orden', () => {
	const { db, owner } = preparar();
	const fase = (hoy: string) => faseDe(edicionEnCurso(db)!, hoy);
	assert.deepEqual(['2027-10-10', '2027-10-11', '2027-10-20', '2027-10-21', '2027-11-01', '2027-11-10', '2027-11-11'].map(fase), ['propuestas', 'categorias', 'categorias', 'preparacion', 'votacion', 'votacion', 'cerrada']);
	const mal = (cambios: Partial<FechasAwards>, error: RegExp) => assert.throws(() => cambiarFechasAwards(db, owner, { ...FECHAS, ...cambios }), error);
	mal({ categoriasHasta: '2027-10-10' }, /después de que cierran las propuestas/);
	mal({ votarDesde: '2027-10-20' }, /después de que cierra la votación de categorías/);
	mal({ votarHasta: '2027-10-31' }, /antes de abrir/);
	mal({ premiacion: '2027-11-10' }, /premiación/);
	mal({ votarHasta: '2027-13-10' }, /no es válida/);
	assert.throws(() => crearAwards(db, owner, { anio: 2028, ...FECHAS }), /publicar los resultados de 2027/);
});

test('categorías: se proponen, se votan a favor o en contra y ninguna sale de la lista', () => {
	const { db, owner, ana, beto, caro, proponer, una, organizar, ver } = preparar();
	const id = proponer(ana, ' Pala   del año ');
	assert.equal(una(ana, id, PROPONEN!).nombre, 'Pala del año');
	assert.throws(() => proponer(beto, 'pala del ano'), /ya está propuesta/);
	assert.throws(() => proponer(beto, 'Tarde', 'persona', 3, APOYAN), /hasta el domingo 10 de octubre/);
	assert.throws(() => proponer(beto, 'Cuatro', 'persona', 4), /1, 2 o 3/);
	proponer(owner, 'Del que organiza', 'persona', 3, PREPARAN); // puede después de la fecha
	assert.throws(() => apoyarCategoria(db, ana, id, true, PROPONEN!), /no se están votando/);
	apoyarCategoria(db, ana, id, true, APOYAN!);
	apoyarCategoria(db, beto, id, false, APOYAN!);
	apoyarCategoria(db, caro, id, true, APOYAN!);
	apoyarCategoria(db, caro, id, false, APOYAN!); // se puede cambiar
	const { aFavor, enContra, sinVotar, miApoyo } = una(beto, id, APOYAN!);
	assert.deepEqual([aFavor, enContra, sinVotar, miApoyo], [1, 2, 2, false]);
	apoyarCategoria(db, beto, id, null, APOYAN!);
	assert.deepEqual([una(beto, id, APOYAN!).enContra, una(beto, id, APOYAN!).miApoyo], [1, null]);
	organizar(id, { estado: 'rechazada' });
	assert.equal(ver(ana, PREPARAN!).categorias.length, 2);
	assert.equal(una(ana, id, VOTAN!).boleta, null);
});

test('opciones a mano: grupos de 2 a 4 con sus personas, y otras cosas', () => {
	const { ana, beto, caro, dani, proponer, una, organizar } = preparar();
	const dupla = proponer(ana, 'Dupla del año', 'grupo');
	const grupo = (...gente: Usuario[]) => ({ nombre: '', miembros: gente.map((g) => g.id) });
	assert.throws(() => organizar(dupla, { opciones: [grupo(ana)] }), /entre 2 y 4/);
	assert.throws(() => organizar(dupla, { opciones: [grupo(ana, beto), { nombre: 'Los mismos', miembros: [beto.id, ana.id] }] }), /las mismas personas/);
	assert.throws(() => organizar(dupla, { opciones: [{ nombre: 'x', miembros: [ana.id, 999] }] }), /cuenta activa/);
	organizar(dupla, { opciones: [grupo(ana, beto), { nombre: 'Los pibes', miembros: [caro.id, dani.id, ana.id] }] });
	assert.deepEqual(una(ana, dupla, PREPARAN!).opciones.map((o) => [o.nombre, o.miembros.map((m) => m.nombre).join()]), [['Ana y Beto', 'Ana,Beto'], ['Los pibes', 'Ana,Caro,Dani']]);
	const juntada = proponer(ana, 'Juntada del año', 'otra');
	assert.throws(() => organizar(juntada, { opciones: [{ nombre: 'Asado', miembros: [] }, { nombre: ' asado ', miembros: [] }] }), /iguales/);
	organizar(juntada, { opciones: [{ nombre: 'Asado', miembros: [ana.id] }] });
	assert.deepEqual(una(ana, juntada, PREPARAN!).opciones[0]!.miembros, []);
	assert.equal(una(beto, juntada, VOTAN!).boleta, null); // con una sola opción no se vota
	organizar(juntada, { tipo: 'persona', opciones: [{ nombre: 'Asado', miembros: [] }] });
	assert.deepEqual(una(ana, juntada, PREPARAN!).opciones, []);
});

test('voto secreto: top completo, sin votarse, cifrado y sin dueño al cerrar', () => {
	const { db, owner, ana, beto, caro, dani, proponer, una, organizar, ver } = preparar();
	const id = proponer(ana, 'Pala');
	const dupla = proponer(ana, 'Dupla', 'grupo', 2);
	organizar(id);
	organizar(dupla, { opciones: [[ana, beto], [caro, dani], [beto, caro]].map((g) => ({ nombre: '', miembros: g.map((x) => x.id) })) });
	const votar = (quien: Usuario, elegidos: Usuario[], hoy = VOTAN) => votarCategoria(db, quien, id, elegidos.map((e) => e.id), hoy!);
	assert.throws(() => votar(ana, [beto, caro, dani], PREPARAN), /no está abierta/);
	assert.throws(() => votar(ana, [beto, caro]), /3 distintos/);
	assert.throws(() => votar(ana, [beto, beto, caro]), /3 distintos/);
	assert.throws(() => votar(ana, [ana, beto, caro]), /No podés votar/);
	assert.ok(!una(ana, id, VOTAN!).boleta!.candidatos.some((c) => c.id === ana.id));
	votar(ana, [beto, caro, dani]);
	votar(ana, [caro, beto, dani]); // se cambia hasta el cierre
	votar(beto, [caro, ana, dani]);
	assert.deepEqual(una(ana, id, VOTAN!).boleta!.elegidos, [caro.id, beto.id, dani.id]);
	assert.deepEqual(una(caro, id, VOTAN!).boleta!.elegidos, []);
	assert.throws(() => organizar(id, { estado: 'rechazada' }, VOTAN), /ya tiene votos/);

	// Ana está en una de las tres duplas: elige las otras dos. Beto está en dos y le queda una sola.
	const opciones = una(owner, dupla, VOTAN!).opciones;
	assert.deepEqual([una(ana, dupla, VOTAN!).boleta!.pide, una(beto, dupla, VOTAN!).boleta!.pide], [2, 1]);
	assert.throws(() => votarCategoria(db, ana, dupla, [opciones[0]!.id, opciones[1]!.id], VOTAN!), /No podés votar/);
	votarCategoria(db, ana, dupla, [opciones[1]!.id, opciones[2]!.id], VOTAN!);
	assert.deepEqual([ver(owner, VOTAN!).votaron, ver(owner, VOTAN!).faltan], [1, ['Beto', 'Caro', 'Dani', 'Olga']]);
	assert.equal(ver(ana, VOTAN!).faltan, null);
	assert.ok(!JSON.stringify(ver(owner, VOTAN!)).includes(edicionEnCurso(db)!.clave));

	const filas = () => db.prepare('SELECT * FROM award_votos ORDER BY id').all() as Array<{ id: number; votante_id: number | null; voto: string }>;
	const antes = filas();
	assert.ok(antes.every((v) => v.votante_id !== null && !v.voto.includes(String(caro.id) + ',')));
	assert.throws(() => resultadosDeAwards(db, VOTAN!), /cierra el miércoles 10 de noviembre/);
	cerrarAwards(db, VOTAN!);
	assert.deepEqual(filas(), antes);
	cerrarAwards(db, CERRADA!);
	assert.equal(filas().length, 3);
	assert.ok(filas().every((v) => v.votante_id === null && !antes.some((a) => a.voto === v.voto || a.id === v.id)));
	assert.throws(() => votar(caro, [ana, beto, dani], CERRADA), /no está abierta/);
	assert.throws(() => cambiarFechasAwards(db, owner, { ...FECHAS, votarHasta: '2027-11-15' }), /ya cerró/);
	cambiarFechasAwards(db, owner, { ...FECHAS, premiacion: '2027-12-01' });
	assert.deepEqual([ver(owner, CERRADA!).votaron, ver(owner, CERRADA!).fase, una(ana, id, CERRADA!).boleta], [2, 'cerrada', null]);
	// Nada de lo que se vota queda en la auditoría.
	assert.ok(!db.prepare("SELECT 1 FROM auditoria WHERE accion LIKE '%votar%'").get());

	const { categorias } = resultadosDeAwards(db, CERRADA!);
	assert.deepEqual(categorias[0]!.ternados.map((t) => [t.nombre, t.puntos, t.gano]), [['Caro', 6, true], ['Ana', 2, false], ['Beto', 2, false], ['Dani', 2, false]]);
	assert.deepEqual(categorias[1]!.ternados.map((t) => [t.nombre, t.puntos, t.gano, t.miembros.length]), [['Caro y Dani', 2, true, 2], ['Beto y Caro', 1, false, 2]]);
	assert.equal(historicoDeAwards(db), null); // hasta publicar no se ve
	assert.equal(publicarAwards(db, owner, CERRADA!), 2027);
	assert.equal(verAwards(db, owner, { organiza: true, vota: true, hoy: CERRADA! }), null);
	const historico = historicoDeAwards(db, 1999)!;
	assert.deepEqual(historico.categorias.map((c) => c.ternados), categorias.map((c) => c.ternados));
	assert.deepEqual(historico.premios.map((p) => [p.nombre, p.esteAnio, p.total]), [['Caro', 2, 2], ['Dani', 1, 1]]);
	assert.throws(() => crearAwards(db, owner, { anio: 2027, ...FECHAS }), /ya se hicieron/);

	crearAwards(db, owner, { anio: 2028, ...FECHAS });
	borrarAwards(db, owner, edicionEnCurso(db)!.id);
	assert.equal(edicionEnCurso(db), null);
	assert.deepEqual(historicoDeAwards(db)!.anios, [2027]);
});

test('puntos según cuántos votos pide, y ternas de 2 a 5', () => {
	const conteo = (...puntos: number[]) => puntos.map((p, id) => ({ id, puntos: p }));
	const terna = (...puntos: number[]) => ternar(conteo(...puntos)).map((t) => (t.gano ? `*${t.puntos}` : String(t.puntos))).join(' ');
	assert.equal(terna(9, 7, 5, 3), '*9 7 5');
	assert.equal(terna(9, 7, 5, 5, 3), '*9 7 5 5'); // empate en el tercero: entran
	assert.equal(terna(9, 7, 5, 5, 5), '*9 7 5 5 5');
	assert.equal(terna(9, 7, 5, 5, 5, 5), '*9 7'); // serían seis: quedan los de arriba
	assert.equal(terna(9, 5, 5, 5, 5, 5), '*9 5 5 5 5 5'); // quedaría uno solo: entran todos
	assert.equal(terna(9, 9, 5), '*9 *9 5');
	assert.equal(terna(4, 2), '*4 2');
	assert.equal(terna(), '');
	assert.deepEqual(contarVotos([[1, 2, 3], [2, 1, 3]], 3), [{ id: 1, puntos: 5 }, { id: 2, puntos: 5 }, { id: 3, puntos: 2 }]);
	assert.deepEqual(contarVotos([[1, 2]], 2), [{ id: 1, puntos: 2 }, { id: 2, puntos: 1 }]);
	assert.deepEqual(contarVotos([[1], [1]], 1), [{ id: 1, puntos: 2 }]);
});

test('el cifrado: ida y vuelta, distinto cada vez y no se puede tocar', () => {
	const clave = claveNueva();
	const voto = cifrarVoto(clave, [3, 1, 2]);
	assert.deepEqual(descifrarVoto(clave, voto), [3, 1, 2]);
	assert.notEqual(cifrarVoto(clave, [3, 1, 2]), voto);
	assert.throws(() => descifrarVoto(claveNueva(), voto));
	const tocado = Buffer.from(voto, 'base64');
	tocado[14]! ^= 1;
	assert.throws(() => descifrarVoto(clave, tocado.toString('base64')));
});

test('el inicio avisa lo que falta, y quien se va del grupo no suma', () => {
	const { db, owner, ana, beto, dani, proponer, organizar, una } = preparar();
	const textos = (quien: Usuario, hoy: string) => pendientesDeEventos(db, buscarUsuario(db, { id: quien.id })!, hoy).map((p) => p.texto).join('|');
	assert.match(textos(ana, PROPONEN!), /proponer categorías hasta el domingo 10 de octubre/);
	const id = proponer(ana, 'Pala');
	assert.match(textos(ana, APOYAN!), /hay una categoría sin tu voto/);
	apoyarCategoria(db, ana, id, true, APOYAN!);
	assert.equal(textos(ana, APOYAN!), '');
	organizar(id);
	assert.match(textos(ana, VOTAN!), /te falta votar una categoría, hasta el miércoles 10/);
	modificarUsuario(db, owner, dani.id, { estado: 'inactivo' });
	assert.deepEqual(una(beto, id, VOTAN!).boleta!.candidatos.map((c) => c.nombre), ['Ana', 'Caro', 'Olga']);
	guardarPermisos(db, owner, rolBase(db, 'miembro').id, []);
	assert.equal(textos(ana, VOTAN!), '');
});
