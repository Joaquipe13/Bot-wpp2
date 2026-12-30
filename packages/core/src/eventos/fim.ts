import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { exigirFecha, type Fecha } from '../base/fechas';
import type { Usuario } from '../personas/usuarios';
import { type Persona, personasActivas, personasCon } from './personas';

/**
 * El concurso de fisicoculturismo. Cada jurado puntúa a cada competidor en cada criterio, y nadie ve
 * un resultado hasta que el owner lo revela. Quien llama ya controló el permiso.
 */

export interface Criterio {
	id: number;
	nombre: string;
	/** Por ciento de su grupo. */
	peso: number;
	minimo: number;
	maximo: number;
}
export interface GrupoCriterios {
	id: number;
	nombre: string;
	/** Por ciento del total. */
	peso: number;
	criterios: Criterio[];
}
type SinId<T> = Omit<T, 'id'>;
export interface DatosFim {
	nombre: string;
	fecha: Fecha;
	/** Con cuántos jurados se sacan la nota más alta y la más baja de cada criterio. Null: nunca. */
	recorteDesde: number | null;
	grupos: Array<SinId<Omit<GrupoCriterios, 'criterios'>> & { criterios: Array<SinId<Criterio>> }>;
}
export interface Fim {
	id: number;
	nombre: string;
	fecha: Fecha;
	estado: 'armado' | 'puntuacion' | 'revelado';
	recorteDesde: number | null;
	/** Si hubo empate y se pudo resolver, qué se eligió. */
	desempata: boolean | null;
}

const SELECT = 'SELECT id, nombre, fecha, estado, recorte_desde AS recorteDesde, desempata FROM fims';
const desdeFila = (fila: any): Fim => ({ ...fila, desempata: fila.desempata === null ? null : fila.desempata === 1 });

/** El que todavía no se reveló. Hay uno solo a la vez. */
export function fimEnCurso(db: Db): Fim | null {
	const fila = db.prepare(`${SELECT} WHERE estado <> 'revelado'`).get();
	return fila ? desdeFila(fila) : null;
}

function buscarFim(db: Db, id: number, estado?: Fim['estado']): Fim {
	const fila = db.prepare(`${SELECT} WHERE id = ?`).get(id);
	if (!fila) throw new ErrorDeNegocio('Ese concurso ya no existe.', 404);
	const fim = desdeFila(fila);
	if (estado && fim.estado !== estado) {
		throw new ErrorDeNegocio(fim.estado === 'armado' ? 'Todavía no se abrió la puntuación.' : fim.estado === 'puntuacion' ? 'La puntuación ya está abierta.' : 'Ese concurso ya terminó.', 409);
	}
	return fim;
}

function gruposDe(db: Db, fimId: number): GrupoCriterios[] {
	const criterios = db
		.prepare('SELECT c.id, c.grupo_id AS grupoId, c.nombre, c.peso, c.minimo, c.maximo FROM fim_criterios c JOIN fim_grupos g ON g.id = c.grupo_id WHERE g.fim_id = ? ORDER BY c.id')
		.all(fimId) as Array<Criterio & { grupoId: number }>;
	return (db.prepare('SELECT id, nombre, peso FROM fim_grupos WHERE fim_id = ? ORDER BY id').all(fimId) as Array<Omit<GrupoCriterios, 'criterios'>>).map((g) => ({
		...g,
		criterios: criterios.filter((c) => c.grupoId === g.id).map(({ grupoId: _, ...c }) => c),
	}));
}

type Papel = 'compite' | 'jurado';
const genteDe = (db: Db, fimId: number, papel: Papel): Persona[] =>
	db
		.prepare('SELECT u.id, u.nombre FROM fim_gente g JOIN usuarios u ON u.id = g.usuario_id WHERE g.fim_id = ? AND g.papel = ? ORDER BY u.nombre COLLATE NOCASE')
		.all(fimId, papel) as Persona[];

const entero = (n: number, desde: number, hasta: number) => Number.isInteger(n) && n >= desde && n <= hasta;

/** Los pesos pueden no sumar 100 mientras se arma: se controlan al abrir la puntuación. */
function limpiar({ nombre, fecha, recorteDesde, grupos }: DatosFim): DatosFim {
	const titulo = (texto: string, que: string) => {
		const limpio = texto.trim().replace(/\s+/g, ' ');
		if (!limpio || limpio.length > 80) throw new ErrorDeNegocio(`${que} tiene que tener entre 1 y 80 letras.`);
		return limpio;
	};
	exigirFecha(fecha);
	if (recorteDesde !== null && !entero(recorteDesde, 3, 50)) throw new ErrorDeNegocio('Para sacar la nota más alta y la más baja hacen falta al menos 3 jurados.');
	return {
		nombre: titulo(nombre, 'El nombre'),
		fecha,
		recorteDesde,
		grupos: grupos.map((g) => ({
			nombre: titulo(g.nombre, 'El nombre de cada grupo'),
			peso: exigirPeso(g.peso),
			criterios: g.criterios.map((c) => {
				const criterio = titulo(c.nombre, 'El nombre de cada criterio');
				if (!entero(c.minimo, 0, 1000) || !entero(c.maximo, 1, 1000) || c.minimo >= c.maximo) throw new ErrorDeNegocio(`${criterio}: el puntaje más bajo tiene que ser menor que el más alto.`);
				return { nombre: criterio, peso: exigirPeso(c.peso), minimo: c.minimo, maximo: c.maximo };
			}),
		})),
	};
}
function exigirPeso(peso: number): number {
	if (!entero(peso, 1, 100)) throw new ErrorDeNegocio('Los pesos van de 1 a 100.');
	return peso;
}

function guardarGrupos(db: Db, fimId: number, grupos: DatosFim['grupos']): void {
	db.prepare('DELETE FROM fim_grupos WHERE fim_id = ?').run(fimId);
	for (const g of grupos) {
		const { lastInsertRowid } = db.prepare('INSERT INTO fim_grupos (fim_id, nombre, peso) VALUES (?, ?, ?)').run(fimId, g.nombre, g.peso);
		for (const c of g.criterios) db.prepare('INSERT INTO fim_criterios (grupo_id, nombre, peso, minimo, maximo) VALUES (?, ?, ?, ?, ?)').run(lastInsertRowid, c.nombre, c.peso, c.minimo, c.maximo);
	}
}

/** Arranca con los criterios del último y con todos los que tienen permiso de jurado, menos el owner. */
export function crearFim(db: Db, actor: Usuario, { nombre, fecha }: Pick<DatosFim, 'nombre' | 'fecha'>): number {
	return db
		.transaction(() => {
			if (fimEnCurso(db)) throw new ErrorDeNegocio('Ya hay un concurso en curso.', 409);
			const ultimo = db.prepare('SELECT id, recorte_desde AS recorteDesde FROM fims ORDER BY id DESC LIMIT 1').get() as Pick<Fim, 'id' | 'recorteDesde'> | undefined;
			const datos = limpiar({ nombre, fecha, recorteDesde: ultimo ? ultimo.recorteDesde : 4, grupos: ultimo ? gruposDe(db, ultimo.id) : [] });
			const id = Number(db.prepare('INSERT INTO fims (nombre, fecha, recorte_desde) VALUES (?, ?, ?)').run(datos.nombre, datos.fecha, datos.recorteDesde).lastInsertRowid);
			guardarGrupos(db, id, datos.grupos);
			for (const j of personasCon(db, 'web:fim.puntuar').filter((p) => !p.owner)) db.prepare("INSERT INTO fim_gente (fim_id, usuario_id, papel) VALUES (?, ?, 'jurado')").run(id, j.id);
			auditar(db, actor.id, 'fim.crear', { id, nombre: datos.nombre, fecha });
			return id;
		})
		.immediate();
}

export function editarFim(db: Db, actor: Usuario, id: number, datos: DatosFim): void {
	const { nombre, fecha, recorteDesde, grupos } = limpiar(datos);
	db.transaction(() => {
		buscarFim(db, id, 'armado');
		db.prepare('UPDATE fims SET nombre = ?, fecha = ?, recorte_desde = ? WHERE id = ?').run(nombre, fecha, recorteDesde, id);
		guardarGrupos(db, id, grupos);
		auditar(db, actor.id, 'fim.editar', { id, nombre, fecha, recorteDesde, grupos });
	}).immediate();
}

export function borrarFim(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const fim = buscarFim(db, id);
		db.prepare('DELETE FROM fims WHERE id = ?').run(id);
		auditar(db, actor.id, 'fim.borrar', fim);
	}).immediate();
}

/** Lo que hace falta para abrir la puntuación, o null si está todo. */
function queFalta(db: Db, fimId: number): string | null {
	const suma = (lista: Array<{ peso: number }>) => lista.reduce((n, x) => n + x.peso, 0);
	const grupos = gruposDe(db, fimId);
	if (!grupos.length) return 'Faltan los criterios.';
	if (suma(grupos) !== 100) return `Los pesos de los grupos suman ${suma(grupos)}: tienen que sumar 100.`;
	for (const g of grupos) if (suma(g.criterios) !== 100) return `Los pesos de los criterios de ${g.nombre} suman ${suma(g.criterios)}: tienen que sumar 100.`;
	if (genteDe(db, fimId, 'compite').length < 2) return 'Tienen que competir al menos dos personas.';
	return genteDe(db, fimId, 'jurado').length ? null : 'Falta elegir al jurado.';
}

const borrarPuntajes = (db: Db, fimId: number) =>
	db.prepare('DELETE FROM fim_puntajes WHERE criterio_id IN (SELECT c.id FROM fim_criterios c JOIN fim_grupos g ON g.id = c.grupo_id WHERE g.fim_id = ?)').run(fimId);

export function abrirPuntuacion(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		buscarFim(db, id, 'armado');
		const falta = queFalta(db, id);
		if (falta) throw new ErrorDeNegocio(falta, 409);
		db.prepare("UPDATE fims SET estado = 'puntuacion' WHERE id = ?").run(id);
		auditar(db, actor.id, 'fim.abrir', { id });
	}).immediate();
}

/** Para corregir los criterios. Se pierde lo que se haya puntuado. */
export function volverAArmar(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		buscarFim(db, id, 'puntuacion');
		const { changes } = borrarPuntajes(db, id);
		db.prepare("UPDATE fims SET estado = 'armado' WHERE id = ?").run(id);
		auditar(db, actor.id, 'fim.rearmar', { id, puntajes: changes });
	}).immediate();
}

/** Lo pone a competir o de jurado, o con null lo saca. Al sacarlo se van sus puntajes. */
export function ponerEnFim(db: Db, actor: Usuario, id: number, usuarioId: number, papel: Papel, esta: boolean): void {
	db.transaction(() => {
		const fim = buscarFim(db, id);
		if (fim.estado === 'revelado') throw new ErrorDeNegocio('Ese concurso ya terminó.', 409);
		const otro: Papel = papel === 'compite' ? 'jurado' : 'compite';
		if (!esta) {
			if (!db.prepare('DELETE FROM fim_gente WHERE fim_id = ? AND usuario_id = ? AND papel = ?').run(id, usuarioId, papel).changes) return;
			const columna = papel === 'compite' ? 'competidor_id' : 'jurado_id';
			db.prepare(`DELETE FROM fim_puntajes WHERE ${columna} = ? AND criterio_id IN (SELECT c.id FROM fim_criterios c JOIN fim_grupos g ON g.id = c.grupo_id WHERE g.fim_id = ?)`).run(usuarioId, id);
		} else {
			const persona = (papel === 'jurado' ? personasCon(db, 'web:fim.puntuar') : personasActivas(db)).find((p) => p.id === usuarioId);
			if (!persona) throw new ErrorDeNegocio(papel === 'jurado' ? 'Esa persona no tiene permiso para ser jurado.' : 'Esa persona no tiene la cuenta activa.');
			if (genteDe(db, id, otro).some((p) => p.id === usuarioId)) throw new ErrorDeNegocio(papel === 'compite' ? `${persona.nombre} es jurado: no puede competir.` : `${persona.nombre} compite: no puede ser jurado.`, 409);
			db.prepare('INSERT OR IGNORE INTO fim_gente (fim_id, usuario_id, papel) VALUES (?, ?, ?)').run(id, usuarioId, papel);
		}
		auditar(db, actor.id, 'fim.gente', { id, usuarioId, papel, esta });
	}).immediate();
}

/** Las notas de un jurado a un competidor, todas juntas: una por criterio. */
export function puntuar(db: Db, actor: Usuario, id: number, competidorId: number, notas: Record<string, number>): void {
	db.transaction(() => {
		buscarFim(db, id, 'puntuacion');
		if (!genteDe(db, id, 'jurado').some((j) => j.id === actor.id)) throw new ErrorDeNegocio('No sos jurado de este concurso.', 403);
		if (!genteDe(db, id, 'compite').some((c) => c.id === competidorId)) throw new ErrorDeNegocio('Esa persona no compite.', 404);
		for (const c of gruposDe(db, id).flatMap((g) => g.criterios)) {
			const nota = notas[c.id];
			if (nota === undefined || !entero(nota, c.minimo, c.maximo)) throw new ErrorDeNegocio(`${c.nombre}: va un número entero del ${c.minimo} al ${c.maximo}.`);
			db.prepare('INSERT OR REPLACE INTO fim_puntajes (criterio_id, competidor_id, jurado_id, puntaje) VALUES (?, ?, ?, ?)').run(c.id, competidorId, actor.id, nota);
		}
	}).immediate();
}

// ── Resultados ──────────────────────────────────────────────────────────────

interface Puntaje {
	criterioId: number;
	competidorId: number;
	juradoId: number;
	puntaje: number;
}
const puntajesDe = (db: Db, fimId: number): Puntaje[] =>
	db
		.prepare(
			`SELECT p.criterio_id AS criterioId, p.competidor_id AS competidorId, p.jurado_id AS juradoId, p.puntaje
			FROM fim_puntajes p JOIN fim_criterios c ON c.id = p.criterio_id JOIN fim_grupos g ON g.id = c.grupo_id WHERE g.fim_id = ?`
		)
		.all(fimId) as Puntaje[];

export interface FilaFim extends Persona {
	puesto: number;
	total: number;
	/** Con las notas que se habían sacado. Solo para los que empataron el primer puesto. */
	completo: number | null;
	/** Los puntos de cada grupo y de cada criterio, por id. */
	grupos: Record<number, number>;
	criterios: Record<number, number>;
}
/** Qué pasó con el primer puesto si dos o más sacaron lo mismo. */
export type EmpateFim = 'se-puede-resolver' | 'doble-criterio' | 'sin-recorte' | null;

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Cada jurado reparte hasta 100 puntos según los pesos, y se suman los de todos. */
export function calcularFim(
	grupos: GrupoCriterios[],
	competidores: Persona[],
	puntajes: Puntaje[],
	{ recorta, desempata }: { recorta: boolean; desempata: boolean }
): { filas: FilaFim[]; empate: EmpateFim } {
	const puntosDe = (competidor: number, g: GrupoCriterios, c: Criterio, saca: boolean) => {
		const notas = puntajes.filter((p) => p.competidorId === competidor && p.criterioId === c.id).map((p) => p.puntaje).sort((a, b) => a - b);
		return (saca ? notas.slice(1, -1) : notas).reduce((n, nota) => n + (nota / c.maximo) * (g.peso * c.peso) / 100, 0);
	};
	const totalDe = (competidor: number, saca: boolean) => redondear(grupos.reduce((n, g) => n + g.criterios.reduce((m, c) => m + puntosDe(competidor, g, c, saca), 0), 0));

	const totales = competidores.map((p) => ({ ...p, total: totalDe(p.id, recorta) }));
	const mejor = Math.max(...totales.map((t) => t.total));
	const primeros = totales.filter((t) => t.total === mejor);
	const completos = new Map(recorta && primeros.length > 1 ? primeros.map((p) => [p.id, totalDe(p.id, false)]) : []);
	const empate: EmpateFim = primeros.length < 2 ? null : !recorta ? 'sin-recorte' : new Set(completos.values()).size === 1 ? 'doble-criterio' : 'se-puede-resolver';

	const segundo = (id: number) => (desempata ? (completos.get(id) ?? 0) : 0);
	const orden = totales.sort((a, b) => b.total - a.total || segundo(b.id) - segundo(a.id) || a.nombre.localeCompare(b.nombre, 'es'));
	const filas = orden.map((t) => ({
		...t,
		puesto: orden.findIndex((o) => o.total === t.total && segundo(o.id) === segundo(t.id)) + 1,
		completo: completos.get(t.id) ?? null,
		grupos: Object.fromEntries(grupos.map((g) => [g.id, redondear(g.criterios.reduce((n, c) => n + puntosDe(t.id, g, c, recorta), 0))])),
		criterios: Object.fromEntries(grupos.flatMap((g) => g.criterios.map((c) => [c.id, redondear(puntosDe(t.id, g, c, recorta))]))),
	}));
	return { filas, empate };
}

const recorta = (fim: Fim, jurados: number) => fim.recorteDesde !== null && jurados >= fim.recorteDesde;

function resultadoDe(db: Db, fim: Fim) {
	const jurados = genteDe(db, fim.id, 'jurado').length;
	const saca = recorta(fim, jurados);
	const grupos = gruposDe(db, fim.id);
	return {
		jurados,
		recorta: saca,
		/** Lo más que se podía sacar. */
		maximo: 100 * (saca ? jurados - 2 : jurados),
		grupos,
		...calcularFim(grupos, genteDe(db, fim.id, 'compite'), puntajesDe(db, fim.id), { recorta: saca, desempata: fim.desempata === true }),
	};
}

/** Cuántos competidores le falta puntuar a cada jurado. */
function faltantes(db: Db, fimId: number): Array<Persona & { faltan: number }> {
	const criterios = gruposDe(db, fimId).reduce((n, g) => n + g.criterios.length, 0);
	const competidores = genteDe(db, fimId, 'compite');
	const puntajes = puntajesDe(db, fimId);
	return genteDe(db, fimId, 'jurado').map((j) => ({
		...j,
		faltan: competidores.filter((c) => puntajes.filter((p) => p.juradoId === j.id && p.competidorId === c.id).length < criterios).length,
	}));
}

/** Ya puntuaron todos y el owner puede revelar al ganador. */
export const fimPorRevelar = (db: Db): Fim | null => {
	const fim = fimEnCurso(db);
	return fim?.estado === 'puntuacion' && !queFalta(db, fim.id) && faltantes(db, fim.id).every((j) => j.faltan === 0) ? fim : null;
};

const PUESTOS_REVELADOS = 5;

export interface Revelacion {
	nombre: string;
	/** Cuántas veces hay que tocar el botón: una por puesto. */
	pasos: number;
	/** Los que ya se mostraron, del quinto para arriba. */
	puestos: Array<{ puesto: number; personas: string[]; total: number }>;
	/** Se sabe recién al llegar al primero. */
	empate: EmpateFim;
}

/** De a un puesto por vez, para que ni la página sepa lo que falta mostrar. */
export function revelarFim(db: Db, id: number, paso: number): Revelacion {
	const fim = buscarFim(db, id, 'puntuacion');
	if (fimPorRevelar(db)?.id !== id) throw new ErrorDeNegocio('Todavía faltan puntajes.', 409);
	const { filas, empate } = resultadoDe(db, fim);
	const lugares = [...new Set(filas.map((f) => f.puesto))].filter((p) => p <= PUESTOS_REVELADOS).sort((a, b) => b - a);
	const puestos = lugares.slice(0, paso).map((puesto) => {
		const suyos = filas.filter((f) => f.puesto === puesto);
		return { puesto, personas: suyos.map((f) => f.nombre), total: suyos[0]!.total };
	});
	return { nombre: fim.nombre, pasos: lugares.length, puestos, empate: paso >= lugares.length ? empate : null };
}

/** Termina el concurso: desde acá todos ven la tabla. `desempata` hace falta solo si el empate se puede resolver. */
export function terminarFim(db: Db, actor: Usuario, id: number, desempata: boolean | null): ResultadoFim {
	return db
		.transaction(() => {
			const { empate } = revelarFim(db, id, Infinity);
			if (empate === 'se-puede-resolver' && desempata === null) throw new ErrorDeNegocio('Hay empate: elegí si se deja o se desempata.', 409);
			db.prepare("UPDATE fims SET estado = 'revelado', desempata = ? WHERE id = ?").run(empate === 'se-puede-resolver' ? Number(desempata) : null, id);
			auditar(db, actor.id, 'fim.revelar', { id, desempata });
			return resultadoDeFim(db, id);
		})
		.immediate();
}

export type ResultadoFim = Pick<Fim, 'id' | 'nombre' | 'fecha' | 'desempata'> & ReturnType<typeof resultadoDe>;

function resultadoDeFim(db: Db, id: number): ResultadoFim {
	const fim = buscarFim(db, id, 'revelado');
	return { id, nombre: fim.nombre, fecha: fim.fecha, desempata: fim.desempata, ...resultadoDe(db, fim) };
}

/** Los terminados, del más viejo al más nuevo. Sin aclarar cuál, el último. */
export function historicoDeFim(db: Db, pedido?: number): { concursos: Array<Pick<Fim, 'id' | 'nombre' | 'fecha'>>; resultado: ResultadoFim } | null {
	const concursos = db.prepare("SELECT id, nombre, fecha FROM fims WHERE estado = 'revelado' ORDER BY fecha, id").all() as Array<Pick<Fim, 'id' | 'nombre' | 'fecha'>>;
	if (!concursos.length) return null;
	return { concursos, resultado: resultadoDeFim(db, (concursos.find((c) => c.id === pedido) ?? concursos.at(-1)!).id) };
}

// ── Lo que se ve ────────────────────────────────────────────────────────────

export interface VistaFim extends Fim {
	grupos: GrupoCriterios[];
	competidores: Persona[];
	jurados: number;
	/** Cuántos terminaron de puntuar. */
	terminaron: number;
	recorta: boolean;
	/** Mis notas por competidor y criterio. Null: no soy jurado. */
	misNotas: Record<number, Record<number, number>> | null;
	/** Para anotar gente. */
	gente: Persona[] | null;
	/** Para quien organiza: quiénes pueden ser jurado, cuáles lo son y cuánto les falta. */
	jurado: Array<Persona & { esta: boolean; faltan: number }> | null;
	falta: string | null;
}

export function verFim(db: Db, usuario: Usuario, { organiza, anota }: { organiza: boolean; anota: boolean }): VistaFim | null {
	const fim = fimEnCurso(db);
	if (!fim) return null;
	const jurados = faltantes(db, fim.id);
	const misNotas: Record<number, Record<number, number>> = {};
	for (const p of puntajesDe(db, fim.id)) if (p.juradoId === usuario.id) (misNotas[p.competidorId] ??= {})[p.criterioId] = p.puntaje;
	const posibles = new Map<number, Persona>([...personasCon(db, 'web:fim.puntuar'), ...jurados].map((p) => [p.id, { id: p.id, nombre: p.nombre }]));
	return {
		...fim,
		grupos: gruposDe(db, fim.id),
		competidores: genteDe(db, fim.id, 'compite'),
		jurados: jurados.length,
		terminaron: jurados.filter((j) => j.faltan === 0).length,
		recorta: recorta(fim, jurados.length),
		misNotas: jurados.some((j) => j.id === usuario.id) ? misNotas : null,
		gente: anota ? personasActivas(db) : null,
		jurado: organiza ? [...posibles.values()].map((p) => ({ ...p, esta: jurados.some((j) => j.id === p.id), faltan: jurados.find((j) => j.id === p.id)?.faltan ?? 0 })) : null,
		falta: organiza && fim.estado === 'armado' ? queFalta(db, fim.id) : null,
	};
}
