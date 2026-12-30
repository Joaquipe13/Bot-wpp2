import { mezclar } from '../base/azar';
import { auditar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { exigirFecha, fechaDe, fechaLegible, type Fecha } from '../base/fechas';
import { normalizar } from '../base/texto';
import type { Usuario } from '../personas/usuarios';
import { type Persona, personasActivas, personasCon } from './personas';
import { cifrarVoto, claveNueva, contarVotos, descifrarVoto, METODO, ternar } from './votos';

/**
 * La premiación de cada año. La gente propone categorías y las vota; quien la organiza decide cuáles
 * entran, y después se vota a los ganadores en secreto. Las fases salen de las fechas. Quien llama
 * ya controló el permiso.
 */

export const TIPOS_CATEGORIA = ['persona', 'grupo', 'otra'] as const;
export type TipoCategoria = (typeof TIPOS_CATEGORIA)[number];
export const ESTADOS_CATEGORIA = ['propuesta', 'aceptada', 'rechazada'] as const;
export type EstadoCategoria = (typeof ESTADOS_CATEGORIA)[number];
/** Preparación: se cerraron las categorías y todavía no se vota a los ganadores. */
export type FaseAwards = 'propuestas' | 'categorias' | 'preparacion' | 'votacion' | 'cerrada' | 'publicada';

export interface FechasAwards {
	proponerHasta: Fecha;
	categoriasHasta: Fecha;
	votarDesde: Fecha;
	votarHasta: Fecha;
	premiacion: Fecha | null;
}
export interface Edicion extends FechasAwards {
	id: number;
	anio: number;
	clave: string;
	/** Cuántos habían votado al cerrar. */
	votaron: number | null;
	cerradaEn: Fecha | null;
	publicadaEn: Fecha | null;
}

const SELECT = `SELECT id, anio, proponer_hasta AS proponerHasta, categorias_hasta AS categoriasHasta, votar_desde AS votarDesde, votar_hasta AS votarHasta,
	premiacion, clave, votaron, cerrada_en AS cerradaEn, publicada_en AS publicadaEn FROM awards`;

export function faseDe(e: Edicion, hoy: Fecha): FaseAwards {
	if (e.publicadaEn) return 'publicada';
	if (e.cerradaEn || hoy > e.votarHasta) return 'cerrada';
	if (hoy >= e.votarDesde) return 'votacion';
	if (hoy > e.categoriasHasta) return 'preparacion';
	return hoy > e.proponerHasta ? 'categorias' : 'propuestas';
}

/** La que no se publicó. Hay una sola a la vez. */
export const edicionEnCurso = (db: Db): Edicion | null => (db.prepare(`${SELECT} WHERE publicada_en IS NULL`).get() as Edicion | undefined) ?? null;

function exigirEdicion(db: Db): Edicion {
	const edicion = edicionEnCurso(db);
	if (!edicion) throw new ErrorDeNegocio('No hay ninguna edición de los awards en curso.', 404);
	return edicion;
}

function exigirFechas({ proponerHasta, categoriasHasta, votarDesde, votarHasta, premiacion }: FechasAwards): void {
	[proponerHasta, categoriasHasta, votarDesde, votarHasta, ...(premiacion ? [premiacion] : [])].forEach(exigirFecha);
	if (categoriasHasta <= proponerHasta) throw new ErrorDeNegocio('Las categorías se votan después de que cierran las propuestas.');
	if (votarDesde <= categoriasHasta) throw new ErrorDeNegocio('Los ganadores se votan después de que cierra la votación de categorías.');
	if (votarHasta < votarDesde) throw new ErrorDeNegocio('La votación no puede cerrar antes de abrir.');
	if (premiacion && premiacion <= votarHasta) throw new ErrorDeNegocio('La premiación tiene que ser después de que cierra la votación.');
}

export function crearAwards(db: Db, actor: Usuario, { anio, ...fechas }: FechasAwards & { anio: number }): void {
	exigirFechas(fechas);
	db.transaction(() => {
		const otra = edicionEnCurso(db);
		if (otra) throw new ErrorDeNegocio(`Primero hay que publicar los resultados de ${otra.anio}.`, 409);
		if (db.prepare('SELECT 1 FROM awards WHERE anio = ?').get(anio)) throw new ErrorDeNegocio(`Los awards ${anio} ya se hicieron.`, 409);
		db.prepare(
			`INSERT INTO awards (anio, proponer_hasta, categorias_hasta, votar_desde, votar_hasta, premiacion, clave, metodo)
			VALUES (@anio, @proponerHasta, @categoriasHasta, @votarDesde, @votarHasta, @premiacion, @clave, @metodo)`
		).run({ anio, ...fechas, clave: claveNueva(), metodo: METODO });
		auditar(db, actor.id, 'awards.crear', { anio, ...fechas });
	}).immediate();
}

export function cambiarFechasAwards(db: Db, actor: Usuario, fechas: FechasAwards): void {
	exigirFechas(fechas);
	db.transaction(() => {
		const antes = exigirEdicion(db);
		// Los votos ya no dicen de quién son: no se puede volver a abrir sin que alguien vote dos veces.
		if (antes.cerradaEn && fechas.votarHasta !== antes.votarHasta) throw new ErrorDeNegocio('La votación ya cerró: solo se puede cambiar el día de la premiación.', 409);
		db.prepare(
			`UPDATE awards SET proponer_hasta = @proponerHasta, categorias_hasta = @categoriasHasta, votar_desde = @votarDesde, votar_hasta = @votarHasta,
			premiacion = @premiacion WHERE id = @id`
		).run({ id: antes.id, ...fechas });
		auditar(db, actor.id, 'awards.fechas', { anio: antes.anio, ...fechas });
	}).immediate();
}

export function borrarAwards(db: Db, actor: Usuario, id: number): void {
	db.transaction(() => {
		const anio = db.prepare('SELECT anio FROM awards WHERE id = ?').pluck().get(id);
		if (!anio) throw new ErrorDeNegocio('Esa edición ya no existe.', 404);
		db.prepare('DELETE FROM awards WHERE id = ?').run(id);
		auditar(db, actor.id, 'awards.borrar', { anio });
	}).immediate();
}

// ── Categorías ──────────────────────────────────────────────────────────────

export interface Opcion {
	id: number;
	nombre: string;
	/** Quiénes la forman, si la categoría es de grupos. */
	miembros: Persona[];
}
export interface Categoria {
	id: number;
	nombre: string;
	detalle: string;
	tipo: TipoCategoria;
	/** A cuántos vota cada uno. */
	votos: number;
	estado: EstadoCategoria;
	propuestaPor: string;
	opciones: Opcion[];
	tieneVotos: boolean;
}

function categoriasDe(db: Db, awardId: number): Categoria[] {
	const miembros = db
		.prepare(
			`SELECT m.opcion_id AS opcionId, u.id, u.nombre FROM award_opcion_miembros m JOIN usuarios u ON u.id = m.usuario_id
			JOIN award_opciones o ON o.id = m.opcion_id JOIN award_categorias c ON c.id = o.categoria_id WHERE c.award_id = ? ORDER BY u.nombre COLLATE NOCASE`
		)
		.all(awardId) as Array<Persona & { opcionId: number }>;
	const opciones = db
		.prepare('SELECT o.id, o.nombre, o.categoria_id AS categoriaId FROM award_opciones o JOIN award_categorias c ON c.id = o.categoria_id WHERE c.award_id = ? ORDER BY o.id')
		.all(awardId) as Array<{ id: number; nombre: string; categoriaId: number }>;
	const filas = db
		.prepare(
			`SELECT c.id, c.nombre, c.detalle, c.tipo, c.votos, c.estado, u.nombre AS propuestaPor, EXISTS (SELECT 1 FROM award_votos v WHERE v.categoria_id = c.id) AS tieneVotos
			FROM award_categorias c JOIN usuarios u ON u.id = c.propuesta_por WHERE c.award_id = ? ORDER BY c.id`
		)
		.all(awardId) as Array<Omit<Categoria, 'opciones' | 'tieneVotos'> & { tieneVotos: number }>;
	return filas.map((c) => ({
		...c,
		tieneVotos: c.tieneVotos === 1,
		opciones: opciones
			.filter((o) => o.categoriaId === c.id)
			.map(({ id, nombre }) => ({ id, nombre, miembros: miembros.filter((m) => m.opcionId === id).map((m) => ({ id: m.id, nombre: m.nombre })) })),
	}));
}

function buscarCategoria(db: Db, edicion: Edicion, id: number): Categoria {
	const categoria = categoriasDe(db, edicion.id).find((c) => c.id === id);
	if (!categoria) throw new ErrorDeNegocio('Esa categoría ya no existe.', 404);
	return categoria;
}

export interface DatosCategoria {
	nombre: string;
	detalle: string;
	tipo: TipoCategoria;
	votos: number;
}

function limpiar(db: Db, edicion: Edicion, { nombre, detalle, tipo, votos }: DatosCategoria, menos = 0): DatosCategoria {
	const datos = { nombre: nombre.trim().replace(/\s+/g, ' '), detalle: detalle.trim(), tipo, votos };
	if (!datos.nombre || datos.nombre.length > 80) throw new ErrorDeNegocio('El nombre de la categoría tiene que tener entre 1 y 80 letras.');
	if (datos.detalle.length > 500) throw new ErrorDeNegocio('El detalle es muy largo (máximo 500 letras).');
	if (![1, 2, 3].includes(votos)) throw new ErrorDeNegocio('Se puede votar a 1, 2 o 3.');
	if (categoriasDe(db, edicion.id).some((c) => c.id !== menos && normalizar(c.nombre) === normalizar(datos.nombre))) throw new ErrorDeNegocio(`"${datos.nombre}" ya está propuesta.`, 409);
	return datos;
}

/** Con `organiza` también se puede después de la fecha, mientras no haya cerrado la votación. */
export function proponerCategoria(db: Db, actor: Usuario, datos: DatosCategoria, { organiza, hoy }: { organiza: boolean; hoy: Fecha }): void {
	db.transaction(() => {
		const edicion = exigirEdicion(db);
		const fase = faseDe(edicion, hoy);
		if (fase === 'cerrada' || (fase !== 'propuestas' && !organiza)) throw new ErrorDeNegocio(`Las categorías se proponían hasta el ${fechaLegible(edicion.proponerHasta)}.`, 409);
		const { nombre, detalle, tipo, votos } = limpiar(db, edicion, datos);
		db.prepare('INSERT INTO award_categorias (award_id, nombre, detalle, tipo, votos, propuesta_por) VALUES (?, ?, ?, ?, ?, ?)').run(edicion.id, nombre, detalle, tipo, votos, actor.id);
		auditar(db, actor.id, 'awards.proponer', { nombre, tipo });
	}).immediate();
}

/** A favor, en contra, o null para sacar el voto. */
export function apoyarCategoria(db: Db, actor: Usuario, id: number, aFavor: boolean | null, hoy: Fecha): void {
	db.transaction(() => {
		const edicion = exigirEdicion(db);
		if (faseDe(edicion, hoy) !== 'categorias') throw new ErrorDeNegocio('Ahora no se están votando las categorías.', 409);
		buscarCategoria(db, edicion, id);
		if (aFavor === null) db.prepare('DELETE FROM award_apoyos WHERE categoria_id = ? AND usuario_id = ?').run(id, actor.id);
		else db.prepare('INSERT OR REPLACE INTO award_apoyos (categoria_id, usuario_id, a_favor) VALUES (?, ?, ?)').run(id, actor.id, aFavor ? 1 : 0);
	}).immediate();
}

export interface DatosOpcion {
	/** En las de grupos puede ir vacío: se llama como los que lo forman. */
	nombre: string;
	miembros: number[];
}
const enLista = new Intl.ListFormat('es');

function limpiarOpciones(db: Db, tipo: TipoCategoria, opciones: DatosOpcion[]): DatosOpcion[] {
	if (tipo === 'persona') return [];
	const personas = new Map(personasActivas(db).map((p) => [p.id, p.nombre]));
	const limpias = opciones.map((o) => {
		const miembros = tipo === 'grupo' ? [...new Set(o.miembros)] : [];
		if (tipo === 'grupo' && (miembros.length < 2 || miembros.length > 4)) throw new ErrorDeNegocio('Cada grupo tiene que tener entre 2 y 4 personas.');
		if (miembros.some((m) => !personas.has(m))) throw new ErrorDeNegocio('Una de esas personas ya no tiene la cuenta activa.');
		const nombre = o.nombre.trim() || enLista.format(miembros.map((m) => personas.get(m)!));
		if (!nombre || nombre.length > 120) throw new ErrorDeNegocio('Cada opción tiene que tener entre 1 y 120 letras.');
		return { nombre, miembros };
	});
	if (new Set(limpias.map((o) => normalizar(o.nombre))).size < limpias.length) throw new ErrorDeNegocio('Hay dos opciones iguales.');
	if (tipo === 'grupo' && new Set(limpias.map((o) => [...o.miembros].sort().join())).size < limpias.length) throw new ErrorDeNegocio('Hay dos grupos con las mismas personas.');
	return limpias;
}

/** Acepta, rechaza y define cómo se vota. Con votos ya no se toca: cambiarían de significado. */
export function organizarCategoria(
	db: Db,
	actor: Usuario,
	id: number,
	{ estado, opciones, ...datos }: DatosCategoria & { estado: EstadoCategoria; opciones: DatosOpcion[] },
	hoy: Fecha
): void {
	db.transaction(() => {
		const edicion = exigirEdicion(db);
		if (faseDe(edicion, hoy) === 'cerrada') throw new ErrorDeNegocio('La votación ya cerró.', 409);
		if (buscarCategoria(db, edicion, id).tieneVotos) throw new ErrorDeNegocio('Esa categoría ya tiene votos: no se puede cambiar.', 409);
		const { nombre, detalle, tipo, votos } = limpiar(db, edicion, datos, id);
		const nuevas = limpiarOpciones(db, tipo, opciones);
		db.prepare('UPDATE award_categorias SET nombre = ?, detalle = ?, tipo = ?, votos = ?, estado = ? WHERE id = ?').run(nombre, detalle, tipo, votos, estado, id);
		db.prepare('DELETE FROM award_opciones WHERE categoria_id = ?').run(id);
		for (const o of nuevas) {
			const { lastInsertRowid } = db.prepare('INSERT INTO award_opciones (categoria_id, nombre) VALUES (?, ?)').run(id, o.nombre);
			for (const m of o.miembros) db.prepare('INSERT INTO award_opcion_miembros (opcion_id, usuario_id) VALUES (?, ?)').run(lastInsertRowid, m);
		}
		auditar(db, actor.id, 'awards.organizar', { id, nombre, tipo, votos, estado, opciones: nuevas.length });
	}).immediate();
}

// ── Votación secreta ────────────────────────────────────────────────────────

/** Con uno solo no hay qué elegir. */
const seVota = (c: Categoria, personas: Persona[]): boolean => c.estado === 'aceptada' && (c.tipo === 'persona' ? personas : c.opciones).length >= 2;

/** A quién puede votar esa persona: nunca a sí misma, ni a un grupo en el que esté. */
const candidatosPara = (c: Categoria, personas: Persona[], usuarioId: number): Persona[] =>
	c.tipo === 'persona' ? personas.filter((p) => p.id !== usuarioId) : c.opciones.filter((o) => !o.miembros.some((m) => m.id === usuarioId)).map(({ id, nombre }) => ({ id, nombre }));

/** `elegidos` va del primer puesto al último. Reemplaza lo que esa persona ya había votado ahí. */
export function votarCategoria(db: Db, actor: Usuario, id: number, elegidos: number[], hoy: Fecha): void {
	db.transaction(() => {
		const edicion = exigirEdicion(db);
		if (faseDe(edicion, hoy) !== 'votacion') throw new ErrorDeNegocio('La votación no está abierta.', 409);
		const categoria = buscarCategoria(db, edicion, id);
		const personas = personasActivas(db);
		if (!seVota(categoria, personas)) throw new ErrorDeNegocio('Esa categoría no se vota.', 409);
		const candidatos = candidatosPara(categoria, personas, actor.id);
		const pide = Math.min(categoria.votos, candidatos.length);
		if (elegidos.length !== pide || new Set(elegidos).size !== pide) throw new ErrorDeNegocio(pide === 1 ? 'Elegí a uno.' : `Elegí ${pide} distintos.`);
		if (elegidos.some((e) => !candidatos.some((c) => c.id === e))) throw new ErrorDeNegocio('No podés votar a uno de los que elegiste.');
		db.prepare('INSERT OR REPLACE INTO award_votos (categoria_id, votante_id, voto) VALUES (?, ?, ?)').run(id, actor.id, cifrarVoto(edicion.clave, elegidos));
	}).immediate();
}

const votosDe = (db: Db, clave: string, categoriaId: number): number[][] =>
	(db.prepare('SELECT voto FROM award_votos WHERE categoria_id = ?').pluck().all(categoriaId) as string[]).map((v) => descifrarVoto(clave, v));

/**
 * Cuando pasa la fecha, los votos dejan de decir de quién son. Se vuelven a guardar mezclados y
 * cifrados de nuevo, para que tampoco se pueda saber por el orden.
 */
export function cerrarAwards(db: Db, hoy: Fecha = fechaDe(new Date())): void {
	const abierta = () => db.prepare(`${SELECT} WHERE cerrada_en IS NULL AND votar_hasta < ?`).get(hoy) as Edicion | undefined;
	if (!abierta()) return;
	db.transaction(() => {
		const edicion = abierta();
		if (!edicion) return;
		const votaron = db.prepare('SELECT COUNT(DISTINCT v.votante_id) FROM award_votos v JOIN award_categorias c ON c.id = v.categoria_id WHERE c.award_id = ?').pluck().get(edicion.id);
		for (const { id } of categoriasDe(db, edicion.id)) {
			const votos = mezclar(votosDe(db, edicion.clave, id));
			db.prepare('DELETE FROM award_votos WHERE categoria_id = ?').run(id);
			for (const v of votos) db.prepare('INSERT INTO award_votos (categoria_id, voto) VALUES (?, ?)').run(id, cifrarVoto(edicion.clave, v));
		}
		db.prepare('UPDATE awards SET cerrada_en = ?, votaron = ? WHERE id = ?').run(hoy, votaron, edicion.id);
	}).immediate();
}

export interface Ternado {
	id: number;
	nombre: string;
	miembros: Persona[];
	puntos: number;
	gano: boolean;
}
export interface ResultadoCategoria {
	id: number;
	categoria: string;
	detalle: string;
	tipo: TipoCategoria;
	ternados: Ternado[];
}

/** Descifra los votos y arma las ternas. Solo con la votación cerrada. */
export function resultadosDeAwards(db: Db, hoy: Fecha): { anio: number; votaron: number; categorias: ResultadoCategoria[] } {
	cerrarAwards(db, hoy);
	const edicion = exigirEdicion(db);
	if (!edicion.cerradaEn) throw new ErrorDeNegocio(`La votación cierra el ${fechaLegible(edicion.votarHasta)}.`, 409);
	const nombreDe = db.prepare('SELECT nombre FROM usuarios WHERE id = ?').pluck();
	return {
		anio: edicion.anio,
		votaron: edicion.votaron!,
		categorias: categoriasDe(db, edicion.id)
			.filter((c) => c.estado === 'aceptada')
			.map((c) => ({
				id: c.id,
				categoria: c.nombre,
				detalle: c.detalle,
				tipo: c.tipo,
				ternados: ternar(contarVotos(votosDe(db, edicion.clave, c.id), c.votos)).map((t) => {
					const opcion = c.opciones.find((o) => o.id === t.id);
					return { ...t, nombre: c.tipo === 'persona' ? (nombreDe.get(t.id) as string) : opcion!.nombre, miembros: opcion?.miembros ?? [] };
				}),
			})),
	};
}

/** Después de la premiación: los resultados pasan al histórico. */
export function publicarAwards(db: Db, actor: Usuario, hoy: Fecha): number {
	return db
		.transaction(() => {
			const { anio, categorias } = resultadosDeAwards(db, hoy);
			const guardar = db.prepare('INSERT INTO award_ternados (categoria_id, orden, usuario_id, opcion_id, puntos, gano) VALUES (?, ?, ?, ?, ?, ?)');
			for (const { id, tipo, ternados } of categorias) {
				ternados.forEach((t, i) => guardar.run(id, i, tipo === 'persona' ? t.id : null, tipo === 'persona' ? null : t.id, t.puntos, t.gano ? 1 : 0));
			}
			db.prepare('UPDATE awards SET publicada_en = ? WHERE anio = ?').run(hoy, anio);
			auditar(db, actor.id, 'awards.publicar', { anio });
			return anio;
		})
		.immediate();
}

// ── Lo que se ve ────────────────────────────────────────────────────────────

export interface CategoriaVista extends Categoria {
	aFavor: number;
	enContra: number;
	/** De los que pueden votar, cuántos no votaron esta categoría. */
	sinVotar: number;
	miApoyo: boolean | null;
	/** Para votar al ganador. Null: no se vota. */
	boleta: { candidatos: Persona[]; pide: number; elegidos: number[] } | null;
}
export interface VistaAwards {
	edicion: Omit<Edicion, 'clave'>;
	fase: FaseAwards;
	categorias: CategoriaVista[];
	votantes: number;
	/** Cuántos votaron en todas las categorías; con la votación cerrada, en alguna. */
	votaron: number;
	/** Quiénes no terminaron de votar. Solo para quien organiza. */
	faltan: string[] | null;
}

export function verAwards(db: Db, usuario: Usuario, { organiza, vota, hoy }: { organiza: boolean; vota: boolean; hoy: Fecha }): VistaAwards | null {
	cerrarAwards(db, hoy);
	const completa = edicionEnCurso(db);
	if (!completa) return null;
	const { clave, ...edicion } = completa;
	const fase = faseDe(completa, hoy);
	const personas = personasActivas(db);
	const votantes = personasCon(db, 'web:awards.votar');
	const categorias = categoriasDe(db, edicion.id);
	const apoyos = db.prepare('SELECT a.categoria_id AS id, a.usuario_id AS quien, a.a_favor AS aFavor FROM award_apoyos a JOIN award_categorias c ON c.id = a.categoria_id WHERE c.award_id = ?').all(edicion.id) as Array<{ id: number; quien: number; aFavor: number }>;
	const mios = new Map(
		(db.prepare('SELECT v.categoria_id AS id, v.voto FROM award_votos v JOIN award_categorias c ON c.id = v.categoria_id WHERE c.award_id = ? AND v.votante_id = ?').all(edicion.id, usuario.id) as Array<{ id: number; voto: string }>).map(
			(v) => [v.id, descifrarVoto(clave, v.voto)]
		)
	);
	const enJuego = categorias.filter((c) => seVota(c, personas));
	const cuantos = new Map(
		(db.prepare('SELECT v.votante_id AS id, COUNT(*) AS n FROM award_votos v JOIN award_categorias c ON c.id = v.categoria_id WHERE c.award_id = ? AND v.votante_id IS NOT NULL GROUP BY v.votante_id').all(edicion.id) as Array<{ id: number; n: number }>).map((v) => [v.id, v.n])
	);
	const incompletos = votantes.filter((v) => (cuantos.get(v.id) ?? 0) < enJuego.length);
	return {
		edicion,
		fase,
		votantes: votantes.length,
		votaron: edicion.votaron ?? votantes.length - incompletos.length,
		faltan: organiza && fase === 'votacion' ? incompletos.map((v) => v.nombre) : null,
		categorias: categorias.map((c) => {
			const suyos = apoyos.filter((a) => a.id === c.id);
			const candidatos = candidatosPara(c, personas, usuario.id);
			const mio = suyos.find((a) => a.quien === usuario.id);
			return {
				...c,
				aFavor: suyos.filter((a) => a.aFavor === 1).length,
				enContra: suyos.filter((a) => a.aFavor === 0).length,
				sinVotar: votantes.filter((v) => !suyos.some((a) => a.quien === v.id)).length,
				miApoyo: mio ? mio.aFavor === 1 : null,
				boleta: vota && fase === 'votacion' && enJuego.includes(c) ? { candidatos, pide: Math.min(c.votos, candidatos.length), elegidos: mios.get(c.id) ?? [] } : null,
			};
		}),
	};
}

export interface HistoricoAwards {
	id: number;
	anios: number[];
	anio: number;
	categorias: ResultadoCategoria[];
	/** Un grupo que gana le suma a cada uno de los que lo forman. */
	premios: Array<Persona & { esteAnio: number; total: number }>;
}

/** Sin aclarar el año, el último. */
export function historicoDeAwards(db: Db, pedido?: number): HistoricoAwards | null {
	const anios = db.prepare('SELECT anio FROM awards WHERE publicada_en IS NOT NULL ORDER BY anio').pluck().all() as number[];
	if (!anios.length) return null;
	const anio = pedido && anios.includes(pedido) ? pedido : anios.at(-1)!;
	const id = db.prepare('SELECT id FROM awards WHERE anio = ?').pluck().get(anio) as number;
	const ternados = db
		.prepare(
			`SELECT t.categoria_id AS categoriaId, COALESCE(t.usuario_id, t.opcion_id) AS id, COALESCE(u.nombre, o.nombre) AS nombre, t.puntos, t.gano FROM award_ternados t
			JOIN award_categorias c ON c.id = t.categoria_id LEFT JOIN usuarios u ON u.id = t.usuario_id LEFT JOIN award_opciones o ON o.id = t.opcion_id
			WHERE c.award_id = ? ORDER BY t.categoria_id, t.orden`
		)
		.all(id) as Array<{ categoriaId: number; id: number; nombre: string; puntos: number; gano: number }>;
	const ganados = db
		.prepare(
			`SELECT u.id, u.nombre, SUM(a.anio = ?) AS esteAnio, COUNT(*) AS total FROM award_ternados t
			JOIN award_categorias c ON c.id = t.categoria_id JOIN awards a ON a.id = c.award_id
			LEFT JOIN award_opcion_miembros m ON m.opcion_id = t.opcion_id JOIN usuarios u ON u.id = COALESCE(t.usuario_id, m.usuario_id)
			WHERE t.gano = 1 GROUP BY u.id ORDER BY total DESC, u.nombre COLLATE NOCASE`
		)
		.all(anio) as HistoricoAwards['premios'];
	return {
		id,
		anios,
		anio,
		premios: ganados,
		categorias: categoriasDe(db, id)
			.filter((c) => c.estado === 'aceptada')
			.map((c) => ({
				id: c.id,
				categoria: c.nombre,
				detalle: c.detalle,
				tipo: c.tipo,
				ternados: ternados
					.filter((t) => t.categoriaId === c.id)
					.map(({ id: quien, nombre, puntos, gano }) => ({ id: quien, nombre, puntos, gano: gano === 1, miembros: c.opciones.find((o) => o.id === quien && c.tipo !== 'persona')?.miembros ?? [] })),
			})),
	};
}
