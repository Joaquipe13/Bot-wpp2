import { adjuntar } from '../archivos/adjuntos';
import { mezclar } from '../base/azar';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { exigirFecha, type Fecha } from '../base/fechas';
import type { Usuario } from '../personas/usuarios';
import { type Persona, personasCon } from './personas';

/**
 * El torneo de Pokémon, por eliminación directa. Un resultado vale cuando lo confirmaron los dos
 * jugadores y lo validó alguien que no jugó. Quien llama ya controló el permiso.
 */

export const MEJOR_DE = [1, 3, 5, 7] as const;
/** La ronda del partido por el tercer puesto. Las del torneo van de la 1 en adelante. */
export const TERCER_PUESTO = 0;
const MAXIMO_INSCRIPTOS = 64;
const MAXIMO_PRUEBAS = 14;

export interface DatosTorneo {
	nombre: string;
	fecha: Fecha;
	reglas: string;
	tercerPuesto: boolean;
}
export interface TorneoPokemon extends DatosTorneo {
	id: number;
	estado: 'inscripcion' | 'armado' | 'jugando' | 'terminado';
}

const SELECT = 'SELECT id, nombre, fecha, reglas, estado, tercer_puesto AS tercerPuesto FROM pokemon_torneos';
const desdeFila = (fila: any): TorneoPokemon => ({ ...fila, tercerPuesto: fila.tercerPuesto === 1 });

/** El que no terminó. Hay uno solo a la vez. */
export function pokemonEnCurso(db: Db): TorneoPokemon | null {
	const fila = db.prepare(`${SELECT} WHERE estado <> 'terminado'`).get();
	return fila ? desdeFila(fila) : null;
}

const NO_SE_PUEDE = {
	inscripcion: 'Todavía no se sorteó.',
	armado: 'El torneo todavía no empezó.',
	jugando: 'El torneo ya empezó.',
	terminado: 'Ese torneo ya terminó.',
};
function buscarTorneo(db: Db, id: number, ...estados: Array<TorneoPokemon['estado']>): TorneoPokemon {
	const fila = db.prepare(`${SELECT} WHERE id = ?`).get(id);
	if (!fila) throw new ErrorDeNegocio('Ese torneo ya no existe.', 404);
	const torneo = desdeFila(fila);
	if (estados.length && !estados.includes(torneo.estado)) throw new ErrorDeNegocio(NO_SE_PUEDE[torneo.estado], 409);
	return torneo;
}

function limpiar({ nombre, fecha, reglas, tercerPuesto }: DatosTorneo): DatosTorneo {
	const datos = { nombre: nombre.trim().replace(/\s+/g, ' '), fecha, reglas: reglas.trim(), tercerPuesto };
	if (!datos.nombre || datos.nombre.length > 80) throw new ErrorDeNegocio('El nombre tiene que tener entre 1 y 80 letras.');
	if (datos.reglas.length > 2000) throw new ErrorDeNegocio('Las reglas son muy largas (máximo 2000 letras).');
	exigirFecha(fecha);
	return datos;
}

export function crearPokemon(db: Db, actor: Usuario, datos: DatosTorneo): number {
	const { nombre, fecha, reglas, tercerPuesto } = limpiar(datos);
	return db
		.transaction(() => {
			if (pokemonEnCurso(db)) throw new ErrorDeNegocio('Ya hay un torneo en curso.', 409);
			const id = Number(
				db.prepare('INSERT INTO pokemon_torneos (nombre, fecha, reglas, tercer_puesto) VALUES (?, ?, ?, ?)').run(nombre, fecha, reglas, tercerPuesto ? 1 : 0).lastInsertRowid
			);
			auditar(db, actor.id, 'pokemon.crear', { id, nombre, fecha });
			return id;
		})
		.immediate();
}

export function editarPokemon(db: Db, actor: Usuario, id: number, datos: DatosTorneo): void {
	const { nombre, fecha, reglas, tercerPuesto } = limpiar(datos);
	db.transaction(() => {
		const antes = buscarTorneo(db, id, 'inscripcion', 'armado', 'jugando');
		if (tercerPuesto !== antes.tercerPuesto && antes.estado === 'jugando') throw new ErrorDeNegocio('El torneo ya empezó: no se puede cambiar el partido por el tercer puesto.', 409);
		db.prepare('UPDATE pokemon_torneos SET nombre = ?, fecha = ?, reglas = ?, tercer_puesto = ? WHERE id = ?').run(nombre, fecha, reglas, tercerPuesto ? 1 : 0, id);
		if (antes.estado === 'armado') ponerTercerPuesto(db, id, tercerPuesto);
		auditar(db, actor.id, 'pokemon.editar', { id, nombre, fecha, tercerPuesto });
	}).immediate();
}

export function borrarPokemon(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const torneo = buscarTorneo(db, id);
		db.prepare('DELETE FROM pokemon_torneos WHERE id = ?').run(id);
		auditar(db, actor.id, 'pokemon.borrar', torneo);
	}).immediate();
}

const inscriptosDe = (db: Db, id: number): Persona[] =>
	db.prepare('SELECT u.id, u.nombre FROM pokemon_inscriptos i JOIN usuarios u ON u.id = i.usuario_id WHERE i.torneo_id = ? ORDER BY u.nombre COLLATE NOCASE').all(id) as Persona[];

/** Con las llaves ya sorteadas entra solo si alguien pasaba directo: le toca jugar contra esa persona. */
export function inscribir(db: Db, actor: Usuario, id: number, usuarioId: number, esta: boolean): void {
	db.transaction(() => {
		const { estado } = buscarTorneo(db, id, 'inscripcion', 'armado');
		if (!esta) {
			if (estado === 'armado') throw new ErrorDeNegocio('Las llaves ya se sortearon: para sacar a alguien hay que volver a abrir la inscripción.', 409);
			db.prepare('DELETE FROM pokemon_inscriptos WHERE torneo_id = ? AND usuario_id = ?').run(id, usuarioId);
		} else {
			if (!personasCon(db, 'web:pokemon.participar').some((p) => p.id === usuarioId)) throw new ErrorDeNegocio('Esa persona no tiene permiso para participar.', 403);
			if (inscriptosDe(db, id).length >= MAXIMO_INSCRIPTOS) throw new ErrorDeNegocio(`El torneo es para ${MAXIMO_INSCRIPTOS} como mucho.`);
			const { changes } = db.prepare('INSERT OR IGNORE INTO pokemon_inscriptos (torneo_id, usuario_id) VALUES (?, ?)').run(id, usuarioId);
			if (estado === 'armado' && changes) {
				const libre = db.prepare('SELECT id FROM pokemon_combates WHERE torneo_id = ? AND ronda = 1 AND jugador2 IS NULL ORDER BY RANDOM() LIMIT 1').pluck().get(id);
				if (!libre) throw new ErrorDeNegocio('No queda ningún lugar libre en las llaves: volvé a abrir la inscripción, sumalo y sorteá de nuevo.', 409);
				db.prepare('UPDATE pokemon_combates SET jugador2 = ? WHERE id = ?').run(usuarioId, libre);
			}
		}
		auditar(db, actor.id, 'pokemon.inscribir', { id, usuarioId, esta });
	}).immediate();
}

// ── Llaves ──────────────────────────────────────────────────────────────────

/** Los índices de 0 a n-1 (n potencia de 2) en un orden que los reparte parejo entre las dos mitades. */
function repartidos(n: number): number[] {
	let orden = [0];
	while (orden.length < n) orden = [...orden.map((i) => i * 2), ...orden.map((i) => i * 2 + 1)];
	return orden;
}

/** Los cruces de la primera ronda. Si la cantidad no es justa, los que sobran pasan directo, repartidos por todo el cuadro. */
export function armarCruces(jugadores: number[]): Array<[number, number | null]> {
	const combates = 2 ** (Math.ceil(Math.log2(jugadores.length)) - 1);
	const cruces = jugadores.slice(0, combates).map((j): [number, number | null] => [j, null]);
	const orden = repartidos(combates);
	jugadores.slice(combates).forEach((j, i) => (cruces[orden[i]!]![1] = j));
	return cruces;
}

const cantidadDeRondas = (db: Db, id: number) => (db.prepare('SELECT MAX(ronda) FROM pokemon_combates WHERE torneo_id = ?').pluck().get(id) as number | null) ?? 0;

/** Con menos de cuatro no hay dos que pierdan la semifinal. */
function ponerTercerPuesto(db: Db, id: number, si: boolean): void {
	if (si && inscriptosDe(db, id).length >= 4) db.prepare('INSERT OR IGNORE INTO pokemon_combates (torneo_id, ronda, lugar) VALUES (?, ?, 0)').run(id, TERCER_PUESTO);
	else db.prepare('DELETE FROM pokemon_combates WHERE torneo_id = ? AND ronda = ?').run(id, TERCER_PUESTO);
}

/** Se puede repetir hasta que empiece. Lo que se eligió de cada ronda se conserva, contando desde la final. */
export function sortear(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const torneo = buscarTorneo(db, id, 'inscripcion', 'armado');
		const jugadores = mezclar(inscriptosDe(db, id).map((p) => p.id));
		if (jugadores.length < 2) throw new ErrorDeNegocio('Hacen falta al menos dos anotados.');
		const antes = cantidadDeRondas(db, id);
		const elegidas = new Map((db.prepare('SELECT DISTINCT ronda, mejor_de AS mejorDe FROM pokemon_combates WHERE torneo_id = ?').all(id) as Array<{ ronda: number; mejorDe: number }>).map((r) => [r.ronda === TERCER_PUESTO ? 'tercero' : antes - r.ronda, r.mejorDe]));
		db.prepare('DELETE FROM pokemon_combates WHERE torneo_id = ?').run(id);

		const cruces = armarCruces(jugadores);
		const rondas = Math.log2(cruces.length) + 1;
		const agregar = db.prepare('INSERT INTO pokemon_combates (torneo_id, ronda, lugar, mejor_de, jugador1, jugador2) VALUES (?, ?, ?, ?, ?, ?)');
		for (let ronda = 1; ronda <= rondas; ronda++) {
			for (let lugar = 0; lugar < 2 ** (rondas - ronda); lugar++) agregar.run(id, ronda, lugar, elegidas.get(rondas - ronda) ?? 3, ...(ronda === 1 ? cruces[lugar]! : [null, null]));
		}
		ponerTercerPuesto(db, id, torneo.tercerPuesto);
		db.prepare('UPDATE pokemon_combates SET mejor_de = ? WHERE torneo_id = ? AND ronda = ?').run(elegidas.get('tercero') ?? 3, id, TERCER_PUESTO);
		db.prepare("UPDATE pokemon_torneos SET estado = 'armado' WHERE id = ?").run(id);
		auditar(db, actor.id, 'pokemon.sortear', { id, cruces });
	}).immediate();
}

export function reabrirInscripcion(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		buscarTorneo(db, id, 'armado');
		db.prepare('DELETE FROM pokemon_combates WHERE torneo_id = ?').run(id);
		db.prepare("UPDATE pokemon_torneos SET estado = 'inscripcion' WHERE id = ?").run(id);
		auditar(db, actor.id, 'pokemon.reabrir-inscripcion', { id });
	}).immediate();
}

/** Cambia de lugar a dos personas de la primera ronda. */
export function cambiarCruce(db: Db, actor: Usuario, id: number, uno: number, otro: number): void {
	db.transaction(() => {
		buscarTorneo(db, id, 'armado');
		const lugar = (quien: number) => {
			const fila = db.prepare('SELECT id, jugador1 = ? AS es1 FROM pokemon_combates WHERE torneo_id = ? AND ronda = 1 AND ? IN (jugador1, jugador2)').get(quien, id, quien) as { id: number; es1: number } | undefined;
			if (!fila) throw new ErrorDeNegocio('Esa persona no está en las llaves.', 404);
			return { id: fila.id, columna: fila.es1 ? 'jugador1' : 'jugador2' };
		};
		const [a, b] = [lugar(uno), lugar(otro)];
		db.prepare(`UPDATE pokemon_combates SET ${a.columna} = ? WHERE id = ?`).run(otro, a.id);
		db.prepare(`UPDATE pokemon_combates SET ${b.columna} = ? WHERE id = ?`).run(uno, b.id);
		auditar(db, actor.id, 'pokemon.cruce', { id, uno, otro });
	}).immediate();
}

export function empezarPokemon(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		buscarTorneo(db, id, 'armado');
		db.prepare("UPDATE pokemon_torneos SET estado = 'jugando' WHERE id = ?").run(id);
		for (const c of combatesDe(db, id)) if (c.ronda === 1 && !c.jugador2) ganar(db, c, c.jugador1!.id);
		auditar(db, actor.id, 'pokemon.empezar', { id });
	}).immediate();
}

/** Cuántas partidas se juegan en esa ronda, mientras no haya ningún resultado. */
export function cambiarMejorDe(db: Db, actor: Usuario, id: number, ronda: number, mejorDe: number): void {
	if (!(MEJOR_DE as readonly number[]).includes(mejorDe)) throw new ErrorDeNegocio('Puede ser al mejor de 1, 3, 5 o 7.');
	db.transaction(() => {
		buscarTorneo(db, id, 'armado', 'jugando');
		if (db.prepare('SELECT 1 FROM pokemon_combates WHERE torneo_id = ? AND ronda = ? AND ganados1 IS NOT NULL').get(id, ronda)) throw new ErrorDeNegocio('Esa ronda ya tiene resultados.', 409);
		if (!db.prepare('UPDATE pokemon_combates SET mejor_de = ? WHERE torneo_id = ? AND ronda = ?').run(mejorDe, id, ronda).changes) throw new ErrorDeNegocio('Esa ronda no existe.', 404);
		auditar(db, actor.id, 'pokemon.mejor-de', { id, ronda, mejorDe });
	}).immediate();
}

// ── Combates ────────────────────────────────────────────────────────────────

export interface PruebaPokemon {
	id: number;
	/** La repetición en Showdown. Null: es un archivo. */
	link: string | null;
	esImagen: boolean;
	subidaPor: Persona;
}
export interface Combate {
	id: number;
	torneoId: number;
	ronda: number;
	lugar: number;
	mejorDe: number;
	jugador1: Persona | null;
	jugador2: Persona | null;
	/** Null: no se cargó el resultado, o no se jugó. */
	ganados: [number, number] | null;
	/** Qué jugadores confirmaron el resultado. */
	confirmaron: [boolean, boolean];
	validador: string | null;
	ganador: number | null;
	/** Pasa sin rival a la segunda ronda. */
	directo: boolean;
	pruebas: PruebaPokemon[];
}

const COMBATE = `SELECT c.*, a.nombre AS nombre1, b.nombre AS nombre2, v.nombre AS valido FROM pokemon_combates c
	LEFT JOIN usuarios a ON a.id = c.jugador1 LEFT JOIN usuarios b ON b.id = c.jugador2 LEFT JOIN usuarios v ON v.id = c.validador`;
const combateDe = (f: any, pruebas: Array<PruebaPokemon & { combateId: number }>): Combate => ({
	id: f.id,
	torneoId: f.torneo_id,
	ronda: f.ronda,
	lugar: f.lugar,
	mejorDe: f.mejor_de,
	jugador1: f.jugador1 ? { id: f.jugador1, nombre: f.nombre1 } : null,
	jugador2: f.jugador2 ? { id: f.jugador2, nombre: f.nombre2 } : null,
	ganados: f.ganados1 === null ? null : [f.ganados1, f.ganados2],
	confirmaron: [f.ok1 === 1, f.ok2 === 1],
	validador: f.valido,
	ganador: f.ganador,
	directo: f.ronda === 1 && !f.jugador2,
	pruebas: pruebas.filter((p) => p.combateId === f.id).map(({ combateId: _, ...p }) => p),
});

function pruebasDe(db: Db, torneoId: number): Array<PruebaPokemon & { combateId: number }> {
	const filas = db
		.prepare(
			`SELECT p.id, p.combate_id AS combateId, p.link, p.subida_por AS quien, u.nombre, a.mimetype FROM pokemon_pruebas p JOIN pokemon_combates c ON c.id = p.combate_id
			JOIN usuarios u ON u.id = p.subida_por LEFT JOIN adjuntos a ON a.id = p.adjunto_id WHERE c.torneo_id = ? ORDER BY p.id`
		)
		.all(torneoId) as Array<{ id: number; combateId: number; link: string | null; quien: number; nombre: string; mimetype: string | null }>;
	return filas.map(({ quien, nombre, mimetype, ...p }) => ({ ...p, esImagen: mimetype?.startsWith('image/') ?? false, subidaPor: { id: quien, nombre } }));
}

function combatesDe(db: Db, torneoId: number): Combate[] {
	const pruebas = pruebasDe(db, torneoId);
	return db.prepare(`${COMBATE} WHERE c.torneo_id = ? ORDER BY c.ronda, c.lugar`).all(torneoId).map((f) => combateDe(f, pruebas));
}

function buscarCombate(db: Db, id: number): Combate {
	const fila: any = db.prepare(`${COMBATE} WHERE c.id = ?`).get(id);
	if (!fila) throw new ErrorDeNegocio('Ese combate ya no existe.', 404);
	return combateDe(fila, pruebasDe(db, fila.torneo_id));
}

/** Uno que se está por jugar: con los dos jugadores y sin ganador. */
function porJugar(db: Db, id: number): Combate & { jugador1: Persona; jugador2: Persona } {
	const combate = buscarCombate(db, id);
	buscarTorneo(db, combate.torneoId, 'jugando');
	if (combate.ganador) throw new ErrorDeNegocio('Ese combate ya terminó.', 409);
	if (!combate.jugador1 || !combate.jugador2) throw new ErrorDeNegocio('Todavía no se sabe quiénes juegan ese combate.', 409);
	return combate as Combate & { jugador1: Persona; jugador2: Persona };
}

/** Adónde va el que gana y, en la semifinal, el que pierde. */
function siguientes(db: Db, c: Combate): Array<{ ronda: number; lugar: number; columna: 'jugador1' | 'jugador2'; gana: boolean }> {
	const rondas = cantidadDeRondas(db, c.torneoId);
	if (c.ronda === TERCER_PUESTO || c.ronda === rondas) return [];
	const columna = c.lugar % 2 ? 'jugador2' : 'jugador1';
	return [
		{ ronda: c.ronda + 1, lugar: Math.floor(c.lugar / 2), columna, gana: true },
		...(c.ronda === rondas - 1 ? [{ ronda: TERCER_PUESTO, lugar: 0, columna, gana: false } as const] : []),
	];
}

function ganar(db: Db, c: Combate, ganador: number): void {
	db.prepare('UPDATE pokemon_combates SET ganador = ? WHERE id = ?').run(ganador, c.id);
	const perdedor = [c.jugador1, c.jugador2].find((j) => j && j.id !== ganador)?.id ?? null;
	for (const s of siguientes(db, c)) {
		db.prepare(`UPDATE pokemon_combates SET ${s.columna} = ? WHERE torneo_id = ? AND ronda = ? AND lugar = ?`).run(s.gana ? ganador : perdedor, c.torneoId, s.ronda, s.lugar);
	}
	if (!db.prepare('SELECT 1 FROM pokemon_combates WHERE torneo_id = ? AND ganador IS NULL').get(c.torneoId)) db.prepare("UPDATE pokemon_torneos SET estado = 'terminado' WHERE id = ?").run(c.torneoId);
}

const ganadorPorResultado = (c: Combate): number => (c.ganados![0] > c.ganados![1] ? c.jugador1! : c.jugador2!).id;

function terminarSiEstanTodos(db: Db, id: number): void {
	const c = buscarCombate(db, id);
	if (c.confirmaron.every(Boolean) && c.validador) ganar(db, c, ganadorPorResultado(c));
}

/** Lo carga un jugador, y queda confirmado de su lado. Cambiarlo borra lo que habían confirmado los demás. */
export function cargarResultado(db: Db, actor: Usuario, id: number, [uno, otro]: [number, number], { organiza }: { organiza: boolean }): void {
	db.transaction(() => {
		const c = porJugar(db, id);
		const lado = [c.jugador1.id, c.jugador2.id].indexOf(actor.id);
		if (lado < 0 && !organiza) throw new ErrorDeNegocio('El resultado lo carga uno de los dos jugadores.', 403);
		const hacenFalta = (c.mejorDe + 1) / 2;
		const [mas, menos] = [Math.max(uno, otro), Math.min(uno, otro)];
		if (![uno, otro].every(Number.isInteger) || mas !== hacenFalta || menos < 0 || menos >= hacenFalta) {
			throw new ErrorDeNegocio(c.mejorDe === 1 ? 'Es a una sola partida: el resultado es 1 a 0.' : `Es al mejor de ${c.mejorDe}: gana el que llega a ${hacenFalta}.`);
		}
		if (c.ganados?.[0] === uno && c.ganados[1] === otro) {
			if (lado >= 0) db.prepare(`UPDATE pokemon_combates SET ok${lado + 1} = 1 WHERE id = ?`).run(id);
		} else {
			db.prepare('UPDATE pokemon_combates SET ganados1 = ?, ganados2 = ?, ok1 = ?, ok2 = ?, validador = NULL WHERE id = ?').run(uno, otro, lado === 0 ? 1 : 0, lado === 1 ? 1 : 0, id);
			auditar(db, actor.id, 'pokemon.resultado', { id, ganados: [uno, otro] });
		}
		terminarSiEstanTodos(db, id);
	}).immediate();
}

/** El visto de un jugador o, si no juega ese combate y puede `valida`, el del validador. */
export function darVisto(db: Db, actor: Usuario, id: number, { valida }: { valida: boolean }): void {
	db.transaction(() => {
		const c = porJugar(db, id);
		if (!c.ganados) throw new ErrorDeNegocio('Todavía no se cargó el resultado.', 409);
		const lado = [c.jugador1.id, c.jugador2.id].indexOf(actor.id);
		if (lado >= 0) db.prepare(`UPDATE pokemon_combates SET ok${lado + 1} = 1 WHERE id = ?`).run(id);
		else if (valida) db.prepare('UPDATE pokemon_combates SET validador = ? WHERE id = ?').run(actor.id, id);
		else throw new ErrorDeNegocio('No tenés permiso para validar combates.', 403);
		auditar(db, actor.id, lado >= 0 ? 'pokemon.confirmar' : 'pokemon.validar', { id, ganados: c.ganados });
		terminarSiEstanTodos(db, id);
	}).immediate();
}

/** Para el que se suspende, o si alguien no confirma. Si el resultado cargado dice lo mismo, queda. */
export function definirGanador(db: Db, actor: Usuario, id: number, ganador: number): void {
	db.transaction(() => {
		const c = porJugar(db, id);
		if (![c.jugador1.id, c.jugador2.id].includes(ganador)) throw new ErrorDeNegocio('El ganador tiene que ser uno de los dos.');
		if (!c.ganados || ganadorPorResultado(c) !== ganador) db.prepare('UPDATE pokemon_combates SET ganados1 = NULL, ganados2 = NULL, ok1 = 0, ok2 = 0, validador = NULL WHERE id = ?').run(id);
		ganar(db, c, ganador);
		auditar(db, actor.id, 'pokemon.definir', { id, ganador });
	}).immediate();
}

/** Para corregir uno que ya terminó, mientras no se haya jugado el que sigue. */
export function reabrirCombate(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const c = buscarCombate(db, id);
		buscarTorneo(db, c.torneoId, 'jugando', 'terminado');
		if (!c.ganador || c.directo) throw new ErrorDeNegocio('Ese combate no terminó.', 409);
		const otro = pokemonEnCurso(db);
		if (otro && otro.id !== c.torneoId) throw new ErrorDeNegocio(`Ya está en curso ${otro.nombre}.`, 409);
		for (const s of siguientes(db, c)) {
			const sigue = db.prepare('SELECT id, ganador, ganados1 FROM pokemon_combates WHERE torneo_id = ? AND ronda = ? AND lugar = ?').get(c.torneoId, s.ronda, s.lugar) as { id: number; ganador: number | null; ganados1: number | null } | undefined;
			if (!sigue) continue;
			if (sigue.ganador || sigue.ganados1 !== null) throw new ErrorDeNegocio('Ya se jugó el combate que sigue: primero hay que corregir ese.', 409);
			db.prepare(`UPDATE pokemon_combates SET ${s.columna} = NULL WHERE id = ?`).run(sigue.id);
		}
		db.prepare('UPDATE pokemon_combates SET ganados1 = NULL, ganados2 = NULL, ok1 = 0, ok2 = 0, validador = NULL, ganador = NULL WHERE id = ?').run(id);
		db.prepare("UPDATE pokemon_torneos SET estado = 'jugando' WHERE id = ?").run(c.torneoId);
		auditar(db, actor.id, 'pokemon.reabrir', { id, antes: { ganados: c.ganados, ganador: c.ganador } });
	}).immediate();
}

/** Solo de Showdown: el link lo abren los demás. */
function linkDeRepeticion(texto: string): string {
	const limpio = texto.trim();
	const url = URL.canParse(limpio) ? new URL(limpio) : null;
	if (url?.protocol !== 'https:' || url.hostname !== 'replay.pokemonshowdown.com' || url.pathname.length < 2 || limpio.length > 300) {
		throw new ErrorDeNegocio('Pegá el link de la repetición, que empieza con https://replay.pokemonshowdown.com/');
	}
	return url.href;
}

/** Una foto, el archivo que se descarga de Showdown o el link a la repetición. */
export function agregarPrueba(db: Db, actor: Usuario, id: number, prueba: { link: string } | { archivo: Buffer }, { puede }: { puede: boolean }): void {
	db.transaction(() => {
		const c = buscarCombate(db, id);
		const { nombre } = buscarTorneo(db, c.torneoId, 'jugando', 'terminado');
		if (!c.jugador1 || !c.jugador2) throw new ErrorDeNegocio('Ese combate todavía no tiene a los dos jugadores.', 409);
		if (!puede && ![c.jugador1.id, c.jugador2.id].includes(actor.id)) throw new ErrorDeNegocio('Las pruebas las suben los que jugaron o quien valida.', 403);
		if (c.pruebas.length >= MAXIMO_PRUEBAS) throw new ErrorDeNegocio(`Se pueden subir hasta ${MAXIMO_PRUEBAS} pruebas por combate.`);
		const link = 'link' in prueba ? linkDeRepeticion(prueba.link) : null;
		const adjunto = 'archivo' in prueba ? adjuntar(db, actor, { carpeta: 'pokemon', nombre: `${nombre} - ${c.jugador1.nombre} vs ${c.jugador2.nombre}`, contenido: prueba.archivo }) : null;
		db.prepare('INSERT INTO pokemon_pruebas (combate_id, subida_por, link, adjunto_id) VALUES (?, ?, ?, ?)').run(id, actor.id, link, adjunto);
	}).immediate();
}

export function quitarPrueba(db: Db, actor: Usuario, id: number, { organiza }: { organiza: boolean }): void {
	const suya = db.prepare('SELECT subida_por FROM pokemon_pruebas WHERE id = ?').pluck().get(id);
	if (!suya) throw new ErrorDeNegocio('Esa prueba ya no existe.', 404);
	if (suya !== actor.id && !organiza) throw new ErrorDeNegocio('Solo podés sacar las pruebas que subiste.', 403);
	db.prepare('DELETE FROM pokemon_pruebas WHERE id = ?').run(id);
	auditar(db, actor.id, 'pokemon.quitar-prueba', { id });
}

export function archivoDePrueba(db: Db, id: number): number {
	const adjunto = db.prepare('SELECT adjunto_id FROM pokemon_pruebas WHERE id = ?').pluck().get(id) as number | null | undefined;
	if (!adjunto) throw new ErrorDeNegocio('Ese archivo ya no existe.', 404);
	return adjunto;
}

// ── Lo que se ve ────────────────────────────────────────────────────────────

const RONDAS = ['Final', 'Semifinal', 'Cuartos de final', 'Octavos de final', '16avos de final', '32avos de final'];

export interface CuadroPokemon extends TorneoPokemon {
	inscriptos: Persona[];
	/** De la primera a la final. Vacío: no se sorteó. */
	rondas: Array<{ ronda: number; titulo: string; mejorDe: number; combates: Combate[] }>;
	tercero: Combate | null;
	campeon: string | null;
}

function cuadroDe(db: Db, torneo: TorneoPokemon): CuadroPokemon {
	const combates = combatesDe(db, torneo.id);
	const cuantas = Math.max(0, ...combates.map((c) => c.ronda));
	const final = combates.find((c) => c.ronda === cuantas);
	return {
		...torneo,
		inscriptos: inscriptosDe(db, torneo.id),
		rondas: Array.from({ length: cuantas }, (_, i) => {
			const suyos = combates.filter((c) => c.ronda === i + 1);
			return { ronda: i + 1, titulo: RONDAS[cuantas - i - 1]!, mejorDe: suyos[0]!.mejorDe, combates: suyos };
		}),
		tercero: combates.find((c) => c.ronda === TERCER_PUESTO) ?? null,
		campeon: [final?.jugador1, final?.jugador2].find((j) => j && j.id === final?.ganador)?.nombre ?? null,
	};
}

/** `gente`: a quiénes puede anotar quien organiza. */
export function verPokemon(db: Db, { organiza }: { organiza: boolean }): (CuadroPokemon & { gente: Persona[] | null }) | null {
	const torneo = pokemonEnCurso(db);
	return torneo && { ...cuadroDe(db, torneo), gente: organiza ? personasCon(db, 'web:pokemon.participar').map(({ id, nombre }) => ({ id, nombre })) : null };
}

/** Los terminados, del más viejo al más nuevo. Sin aclarar cuál, el último. */
export function historicoDePokemon(db: Db, pedido?: number): { torneos: Array<Pick<TorneoPokemon, 'id' | 'nombre' | 'fecha'>>; cuadro: CuadroPokemon } | null {
	const torneos = db.prepare(`${SELECT} WHERE estado = 'terminado' ORDER BY fecha, id`).all().map(desdeFila);
	if (!torneos.length) return null;
	return { torneos: torneos.map(({ id, nombre, fecha }) => ({ id, nombre, fecha })), cuadro: cuadroDe(db, torneos.find((t) => t.id === pedido) ?? torneos.at(-1)!) };
}
