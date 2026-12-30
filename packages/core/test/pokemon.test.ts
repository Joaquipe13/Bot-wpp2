import assert from 'assert/strict';
import { test } from 'node:test';
import {
	abrirBase, agregarPrueba, archivoDePrueba, armarCruces, borrarPokemon, cambiarCruce, cambiarMejorDe, cargarResultado, crearPokemon, crearUsuario, darVisto, definirGanador, editarPokemon,
	empezarPokemon, guardarPermisos, historicoDePokemon, inscribir, pendientesDeEventos, quitarPrueba, reabrirCombate, reabrirInscripcion, rolBase, sortear, TERCER_PUESTO, verPokemon,
	type Combate, type Usuario,
} from '../src';

const DATOS = { nombre: 'Copa Kanto', fecha: '2027-10-01', reglas: 'Gen 9 OU', tercerPuesto: true };
const PNG = Buffer.from('\x89PNG\r\n\x1a\n', 'latin1');

function preparar(cuantos: number) {
	const db = abrirBase(':memory:');
	const crear = (nombre: string, rol: any = 'miembro') => crearUsuario(db, { nombre, jid: `${nombre}@x`, rol, estado: 'activo' });
	const owner = crear('Olga', 'owner');
	guardarPermisos(db, owner, rolBase(db, 'miembro').id, ['web:pokemon.ver', 'web:pokemon.participar', 'web:pokemon.validar']);
	const gente = Array.from({ length: cuantos }, (_, i) => crear(`J${String(i + 1).padStart(2, '0')}`));
	const id = crearPokemon(db, owner, DATOS);
	for (const g of gente) inscribir(db, g, id, g.id, true);
	const ver = () => verPokemon(db, { organiza: true })!;
	const combate = (ronda: number, lugar: number) => (ronda === TERCER_PUESTO ? ver().tercero! : ver().rondas[ronda - 1]!.combates[lugar]!);
	const quien = (c: Combate, lado: 1 | 2) => gente.find((g) => g.id === c[`jugador${lado}`]!.id)!;
	const resultado = (c: Combate, a: number, b: number, actor = quien(c, 1)) => cargarResultado(db, actor, c.id, [a, b], { organiza: actor === owner });
	const visto = (c: Combate, actor: Usuario, valida = true) => darVisto(db, actor, c.id, { valida });
	/** Lo juega entero y gana el primero. */
	const jugar = (c: Combate) => {
		resultado(c, (c.mejorDe + 1) / 2, 0);
		visto(c, quien(c, 2));
		visto(c, owner);
	};
	return { db, crear, owner, gente, id, ver, combate, quien, resultado, visto, jugar };
}

test('los cruces: para cualquier cantidad, y los que pasan directo quedan repartidos', () => {
	for (let n = 2; n <= 33; n++) {
		const jugadores = Array.from({ length: n }, (_, i) => i + 1);
		const cruces = armarCruces(jugadores);
		assert.ok(Number.isInteger(Math.log2(cruces.length)), String(n));
		assert.deepEqual(cruces.flat().filter((j) => j !== null).sort((a, b) => a! - b!), jugadores);
		const directos = (mitad: typeof cruces) => mitad.filter((c) => c[1] === null).length;
		const medio = cruces.length / 2;
		if (n > 2) assert.ok(Math.abs(directos(cruces.slice(0, medio)) - directos(cruces.slice(medio))) <= 1, String(n));
	}
	assert.deepEqual(armarCruces([1, 2, 3, 4, 5, 6]), [[1, 5], [2, null], [3, 6], [4, null]]);
});

test('inscripción y sorteo: se resortea, se cambian cruces y se suma gente si hay lugar', () => {
	const { db, crear, owner, gente, id, ver, combate } = preparar(7);
	assert.throws(() => crearPokemon(db, owner, DATOS), /en curso/);
	const invitado = crear('Inés', 'invitado');
	assert.throws(() => inscribir(db, owner, id, invitado.id, true), /no tiene permiso/);
	assert.throws(() => empezarPokemon(db, owner, id), /Todavía no se sorteó/);
	sortear(db, owner, id);
	assert.deepEqual(ver().rondas.map((r) => [r.titulo, r.mejorDe, r.combates.length]), [['Cuartos de final', 3, 4], ['Semifinal', 3, 2], ['Final', 3, 1]]);
	assert.equal(ver().rondas[0]!.combates.filter((c) => c.directo).length, 1);
	cambiarMejorDe(db, owner, id, 3, 7);
	cambiarMejorDe(db, owner, id, TERCER_PUESTO, 1);
	assert.throws(() => cambiarMejorDe(db, owner, id, 1, 4), /1, 3, 5 o 7/);

	const nuevo = crear('Nuevo');
	inscribir(db, owner, id, nuevo.id, true); // entra en el lugar libre
	assert.ok(ver().rondas[0]!.combates.every((c) => !c.directo));
	const tarde = crear('Tarde');
	assert.throws(() => inscribir(db, owner, id, tarde.id, true), /ningún lugar libre/);
	assert.equal(ver().inscriptos.length, 8); // no quedó anotado a medias
	assert.throws(() => inscribir(db, owner, id, nuevo.id, false), /volver a abrir la inscripción/);

	const [a, b] = [combate(1, 0).jugador1!, combate(1, 3).jugador2!];
	cambiarCruce(db, owner, id, a.id, b.id);
	assert.deepEqual([combate(1, 0).jugador1, combate(1, 3).jugador2], [b, a]);
	const mismo = combate(1, 1);
	cambiarCruce(db, owner, id, mismo.jugador1!.id, mismo.jugador2!.id);
	assert.deepEqual([combate(1, 1).jugador1, combate(1, 1).jugador2], [mismo.jugador2, mismo.jugador1]);

	reabrirInscripcion(db, owner, id);
	assert.deepEqual(ver().rondas, []);
	inscribir(db, owner, id, tarde.id, true);
	sortear(db, owner, id);
	assert.equal(ver().rondas.length, 4);
	cambiarMejorDe(db, owner, id, 4, 5);
	sortear(db, owner, id); // lo elegido para la final sigue
	assert.deepEqual(ver().rondas.map((r) => r.mejorDe), [3, 3, 3, 5]);
	editarPokemon(db, owner, id, { ...DATOS, tercerPuesto: false });
	assert.equal(ver().tercero, null);
	empezarPokemon(db, owner, id);
	assert.throws(() => sortear(db, owner, id), /ya empezó/);
	assert.throws(() => inscribir(db, gente[0]!, id, gente[0]!.id, false), /ya empezó/);
	assert.throws(() => cambiarCruce(db, owner, id, a.id, b.id), /ya empezó/);
	assert.equal(ver().rondas[1]!.combates.flatMap((c) => [c.jugador1, c.jugador2]).filter(Boolean).length, 7); // los que pasaron directo
});

test('un resultado vale con los dos jugadores y un validador', () => {
	const { db, crear, owner, gente, id, combate, quien, resultado, visto, ver } = preparar(4);
	sortear(db, owner, id);
	assert.throws(() => resultado(combate(1, 0), 2, 0), /todavía no empezó/);
	empezarPokemon(db, owner, id);
	const c = combate(1, 0);
	const [uno, dos] = [quien(c, 1), quien(c, 2)];
	const deAfuera = gente.find((g) => g !== uno && g !== dos)!;
	const falta = (u: Usuario) => pendientesDeEventos(db, u, '2027-10-01').map((p) => p.boton).join();
	assert.equal(falta(uno), 'Ver');
	assert.throws(() => resultado(combate(2, 0), 2, 0, uno), /Todavía no se sabe/);
	for (const [a, b] of [[2, 2], [3, 0], [1, 0], [2, -1], [1.5, 2]] as const) assert.throws(() => resultado(c, a, b), /al mejor de 3: gana el que llega a 2/, `${a}-${b}`);
	assert.throws(() => resultado(c, 2, 0, deAfuera), /uno de los dos jugadores/);
	assert.throws(() => visto(c, dos), /Todavía no se cargó/);
	resultado(c, 2, 1, uno);
	assert.deepEqual([falta(uno), falta(dos)], ['', 'Confirmar']);
	visto(c, deAfuera);
	assert.equal(combate(1, 0).ganador, null); // falta el otro jugador
	resultado(c, 1, 2, dos); // no está de acuerdo: se vuelve a confirmar todo
	assert.deepEqual([combate(1, 0).confirmaron, combate(1, 0).validador], [[false, true], null]);
	resultado(c, 1, 2, uno); // cargar lo mismo es confirmarlo
	assert.deepEqual([combate(1, 0).confirmaron, combate(1, 0).ganador], [[true, true], null]);
	assert.throws(() => visto(c, crear('Mirón'), false), /permiso para validar/);
	visto(c, deAfuera);
	assert.deepEqual([combate(1, 0).ganador, combate(1, 0).validador], [dos.id, deAfuera.nombre]);
	assert.equal(combate(2, 0).jugador1!.id, dos.id);
	assert.equal(combate(TERCER_PUESTO, 0).jugador1!.id, uno.id); // el que perdió la semifinal
	assert.throws(() => resultado(c, 2, 0), /ya terminó/);
	assert.throws(() => cambiarMejorDe(db, owner, id, 1, 5), /ya tiene resultados/);
	assert.equal(ver().campeon, null);
});

test('sin jugar lo define quien organiza, y lo terminado se puede corregir si no se jugó el que sigue', () => {
	const { db, owner, id, combate, quien, resultado, jugar, ver } = preparar(4);
	sortear(db, owner, id);
	empezarPokemon(db, owner, id);
	const [a, b] = [combate(1, 0), combate(1, 1)];
	assert.throws(() => definirGanador(db, owner, a.id, b.jugador1!.id), /uno de los dos/);
	definirGanador(db, owner, a.id, a.jugador2!.id);
	assert.deepEqual([combate(1, 0).ganados, combate(1, 0).ganador], [null, a.jugador2!.id]);
	reabrirCombate(db, owner, a.id);
	assert.deepEqual([combate(1, 0).ganador, combate(2, 0).jugador1, combate(TERCER_PUESTO, 0).jugador1], [null, null, null]);
	resultado(a, 2, 1);
	definirGanador(db, owner, a.id, a.jugador1!.id); // el otro nunca confirmó: el resultado queda
	assert.deepEqual(combate(1, 0).ganados, [2, 1]);
	jugar(b);
	const final = combate(2, 0);
	resultado(final, 2, 0);
	assert.throws(() => reabrirCombate(db, owner, a.id), /Ya se jugó el combate que sigue/);
	jugar(final);
	assert.equal(ver().estado, 'jugando'); // falta el tercer puesto
	jugar(combate(TERCER_PUESTO, 0));
	assert.equal(verPokemon(db, { organiza: false }), null);
	const { torneos, cuadro } = historicoDePokemon(db)!;
	assert.deepEqual([torneos.length, cuadro.campeon, cuadro.tercero!.ganador], [1, quien(a, 1).nombre, a.jugador2!.id]);

	const otro = crearPokemon(db, owner, { ...DATOS, nombre: 'Copa Johto' });
	assert.throws(() => reabrirCombate(db, owner, final.id), /en curso Copa Johto/);
	borrarPokemon(db, owner, otro);
	reabrirCombate(db, owner, final.id);
	assert.deepEqual([ver().id, ver().campeon, historicoDePokemon(db)], [id, null, null]);
});

test('torneos chicos: de dos, y de tres sin partido por el tercero', () => {
	for (const n of [2, 3]) {
		const { db, owner, id, combate, jugar, ver } = preparar(n);
		sortear(db, owner, id);
		assert.equal(ver().tercero, null);
		empezarPokemon(db, owner, id);
		if (n === 3) jugar(ver().rondas[0]!.combates.find((c) => !c.directo)!);
		jugar(combate(n - 1, 0));
		assert.ok(historicoDePokemon(db)!.cuadro.campeon);
	}
	const { db, owner, id } = preparar(1);
	assert.throws(() => sortear(db, owner, id), /al menos dos/);
});

test('pruebas: foto, repetición o link de Showdown', () => {
	const { db, owner, gente, id, combate, quien } = preparar(4);
	sortear(db, owner, id);
	empezarPokemon(db, owner, id);
	const c = combate(1, 0);
	const uno = quien(c, 1);
	const ajeno = gente.find((g) => ![c.jugador1!.id, c.jugador2!.id].includes(g.id))!;
	const link = (texto: string) => agregarPrueba(db, uno, c.id, { link: texto }, { puede: false });
	for (const malo of ['javascript:alert(1)', 'http://replay.pokemonshowdown.com/gen9ou-1', 'https://replay.pokemonshowdown.com.malo.com/x', 'https://replay.pokemonshowdown.com', 'hola']) assert.throws(() => link(malo), /Pegá el link/, malo);
	link(' https://replay.pokemonshowdown.com/gen9ou-123 ');
	agregarPrueba(db, uno, c.id, { archivo: PNG }, { puede: false });
	assert.throws(() => agregarPrueba(db, uno, c.id, { archivo: Buffer.from('<script>') }, { puede: false }), /no es una imagen/);
	assert.throws(() => agregarPrueba(db, ajeno, c.id, { archivo: PNG }, { puede: false }), /los que jugaron/);
	agregarPrueba(db, ajeno, c.id, { archivo: Buffer.from('<input name="replayid"><script class="battle-log-data">') }, { puede: true });
	const pruebas = combate(1, 0).pruebas;
	assert.deepEqual(pruebas.map((p) => [p.link, p.esImagen, p.subidaPor.nombre]), [['https://replay.pokemonshowdown.com/gen9ou-123', false, uno.nombre], [null, true, uno.nombre], [null, false, ajeno.nombre]]);
	assert.match(String(db.prepare('SELECT nombre FROM adjuntos WHERE id = ?').pluck().get(archivoDePrueba(db, pruebas[1]!.id))), /^Copa Kanto - J\d\d vs J\d\d$/);
	assert.throws(() => archivoDePrueba(db, pruebas[0]!.id), /ya no existe/);
	assert.throws(() => quitarPrueba(db, uno, pruebas[2]!.id, { organiza: false }), /las pruebas que subiste/);
	quitarPrueba(db, owner, pruebas[2]!.id, { organiza: true });
	quitarPrueba(db, uno, pruebas[1]!.id, { organiza: false });
	assert.equal(combate(1, 0).pruebas.length, 1);
	assert.throws(() => agregarPrueba(db, uno, combate(2, 0).id, { archivo: PNG }, { puede: true }), /los dos jugadores/);
});
