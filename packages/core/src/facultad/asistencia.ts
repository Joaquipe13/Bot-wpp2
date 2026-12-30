import { adjuntar } from '../archivos/adjuntos';
import { auditar, preparar, type Db } from '../base/db';
import { ErrorDeNegocio } from '../base/errores';
import { cicloDe, diaDeSemana, exigirFecha, fechaDe, fechaLegible, sumarDias, type Fecha } from '../base/fechas';
import type { Usuario } from '../personas/usuarios';
import { motivoSinTop } from './calendario';
import { clasesDelDia, toperosConHorario } from './horarios';

/**
 * A qué clases fue cada uno. Las clases de un día salen del horario que valía ese día, y acá se
 * guarda solo lo que se marcó. Lo que nadie marcó a tiempo cuenta como falta: no se guarda, se
 * calcula, así un paro o un feriado cargado después lo corrige solo.
 */

export const ESTADOS_CLASE = ['asistida', 'faltada', 'suspendida'] as const;
export type EstadoClase = (typeof ESTADOS_CLASE)[number];

/** De antes no se sabe a qué faltó cada uno, solo los puestos de cada top. */
export const PRIMER_DIA: Fecha = '2026-12-29';
/** La asistencia de un día se carga hasta esta hora del siguiente. */
const HORA_LIMITE = 20;

export interface ClaseRegistrada {
	materiaId: number;
	materia: string;
	inicio: string;
	/** Horas cátedra. */
	modulos: number;
	/** Null: nadie la marcó. */
	estado: EstadoClase | null;
	/** La marcó otra persona, así que ya no la puede cambiar su dueño. */
	corregida: boolean;
	/** Id de la marca, si se adjuntó una prueba de que se suspendió. */
	prueba: number | null;
}

export const asistenciaAbierta = (fecha: Fecha, ahora: Date): boolean => {
	const hoy = fechaDe(ahora);
	return fecha === hoy || (fecha === sumarDias(hoy, -1) && ahora.getHours() < HORA_LIMITE);
};

const seCursa = (db: Db, fecha: Fecha): boolean => fecha >= PRIMER_DIA && motivoSinTop(db, fecha) === null;

/** `fecha` tiene que ser un día de cursada. */
function clasesMarcadas(db: Db, toperoId: number, fecha: Fecha): ClaseRegistrada[] {
	const marcas = preparar(
		db,
		`SELECT a.inicio, a.materia_id AS materiaId, a.estado, a.cargada_por IS NOT t.usuario_id AS corregida, p.asistencia_id AS prueba
		FROM asistencias a JOIN toperos t ON t.id = a.topero_id LEFT JOIN asistencia_pruebas p ON p.asistencia_id = a.id
		WHERE a.topero_id = ? AND a.fecha = ?`
	).all(toperoId, fecha) as Array<{ inicio: string; materiaId: number; estado: EstadoClase; corregida: number; prueba: number | null }>;
	return clasesDelDia(db, toperoId, fecha).map(({ materiaId, materia, inicio, modulos }) => {
		// Si ese mismo día cambió el horario, la marca de la clase que ya no está no cuenta.
		const marca = marcas.find((m) => m.inicio === inicio && m.materiaId === materiaId);
		return { materiaId, materia, inicio, modulos, estado: marca?.estado ?? null, corregida: marca?.corregida === 1, prueba: marca?.prueba ?? null };
	});
}

/** Vacío si ese día no se cursó. */
export function asistenciaDelDia(db: Db, toperoId: number, fecha: Fecha): ClaseRegistrada[] {
	exigirFecha(fecha);
	return seCursa(db, fecha) ? clasesMarcadas(db, toperoId, fecha) : [];
}

/** Los días que esa persona todavía puede cargar y tiene alguna clase sin marcar. */
export const diasSinCargar = (db: Db, toperoId: number, ahora: Date): Fecha[] =>
	[sumarDias(fechaDe(ahora), -1), fechaDe(ahora)].filter((f) => asistenciaAbierta(f, ahora) && asistenciaDelDia(db, toperoId, f).some((c) => c.estado === null));

export interface Marca {
	inicio: string;
	estado: EstadoClase;
}

/** Con `corrige` se puede cambiar la de cualquiera y también fuera de plazo. */
export function marcarAsistencia(
	db: Db,
	actor: Usuario,
	{ toperoId, fecha, marcas, corrige }: { toperoId: number; fecha: Fecha; marcas: Marca[]; corrige: boolean },
	ahora = new Date()
): void {
	exigirFecha(fecha);
	const propia = actor.topero?.id === toperoId;
	if (!propia && !corrige) throw new ErrorDeNegocio('Solo podés cargar tu asistencia.', 403);
	if (fecha > fechaDe(ahora)) throw new ErrorDeNegocio('Ese día todavía no llegó.');
	if (!corrige && !asistenciaAbierta(fecha, ahora)) {
		throw new ErrorDeNegocio(`La asistencia del ${fechaLegible(fecha)} ya cerró: se carga hasta las ${HORA_LIMITE}:00 del día siguiente.`);
	}
	db.transaction(() => {
		const clases = asistenciaDelDia(db, toperoId, fecha);
		for (const { inicio, estado } of marcas) {
			const clase = clases.find((c) => c.inicio === inicio);
			if (!clase) throw new ErrorDeNegocio('Esa clase no está en el horario de ese día. Recargá la página.', 404);
			if (clase.corregida && !corrige) throw new ErrorDeNegocio(`${clase.materia} la corrigió un admin: ya no la podés cambiar.`, 403);
			const id = db
				.prepare(
					`INSERT INTO asistencias (topero_id, fecha, inicio, materia_id, estado, cargada_por) VALUES (?, ?, ?, ?, ?, ?)
					ON CONFLICT (topero_id, fecha, inicio) DO UPDATE SET
						materia_id = excluded.materia_id, estado = excluded.estado, cargada_por = excluded.cargada_por, cargada_en = datetime('now')
					RETURNING id`
				)
				.pluck()
				.get(toperoId, fecha, inicio, clase.materiaId, estado, actor.id);
			if (estado !== 'suspendida') db.prepare('DELETE FROM asistencia_pruebas WHERE asistencia_id = ?').run(id);
		}
		auditar(db, actor.id, propia ? 'asistencia.cargar' : 'asistencia.corregir', { toperoId, fecha, marcas });
	}).immediate();
}

/** La foto o la captura que muestra que una clase propia se suspendió. */
export function guardarPrueba(db: Db, actor: Usuario, { fecha, inicio, imagen }: { fecha: Fecha; inicio: string; imagen: Buffer }, ahora = new Date()): void {
	if (!asistenciaAbierta(fecha, ahora)) throw new ErrorDeNegocio('La asistencia de ese día ya cerró.');
	db.transaction(() => {
		const clase = db
			.prepare(
				`SELECT a.id, m.nombre AS materia FROM asistencias a JOIN materias m ON m.id = a.materia_id
				WHERE a.topero_id = ? AND a.fecha = ? AND a.inicio = ? AND a.estado = 'suspendida'`
			)
			.get(actor.topero?.id ?? 0, fecha, inicio) as { id: number; materia: string } | undefined;
		if (!clase) throw new ErrorDeNegocio('Primero marcá esa clase como suspendida.', 404);
		const adjunto = adjuntar(db, actor, { carpeta: 'clases', nombre: `${fecha} ${actor.topero!.nombre} - ${clase.materia}`, contenido: imagen });
		db.prepare('INSERT OR REPLACE INTO asistencia_pruebas (asistencia_id, adjunto_id) VALUES (?, ?)').run(clase.id, adjunto);
	}).immediate();
}

export function buscarPrueba(db: Db, id: number): { toperoId: number; adjuntoId: number } {
	const prueba = db
		.prepare('SELECT a.topero_id AS toperoId, p.adjunto_id AS adjuntoId FROM asistencia_pruebas p JOIN asistencias a ON a.id = p.asistencia_id WHERE a.id = ?')
		.get(id) as { toperoId: number; adjuntoId: number } | undefined;
	if (!prueba) throw new ErrorDeNegocio('Esa clase no tiene prueba.', 404);
	return prueba;
}

/** Una clase de una persona, ya definida. */
export interface Registro {
	toperoId: number;
	nombre: string;
	fecha: Fecha;
	materia: string;
	modulos: number;
	estado: EstadoClase;
	/** Falso: cuenta como falta porque nadie la marcó a tiempo. */
	cargada: boolean;
}

/** Todo lo que pasó entre esas fechas. Lo que todavía se puede cargar y nadie marcó no aparece. */
export function registroDeAsistencia(db: Db, desde: Fecha, hasta: Fecha, ahora = new Date()): Registro[] {
	const hoy = fechaDe(ahora);
	const ultimo = hasta < hoy ? hasta : hoy;
	const participantes = new Map<number, ReturnType<typeof toperosConHorario>>();
	const registros: Registro[] = [];
	for (let fecha = desde > PRIMER_DIA ? desde : PRIMER_DIA; fecha <= ultimo; fecha = sumarDias(fecha, 1)) {
		if (!seCursa(db, fecha)) continue;
		const ciclo = cicloDe(fecha);
		if (!participantes.has(ciclo)) participantes.set(ciclo, toperosConHorario(db, ciclo));
		const abierta = asistenciaAbierta(fecha, ahora);
		for (const { id, nombre } of participantes.get(ciclo)!) {
			for (const { materia, modulos, estado } of clasesMarcadas(db, id, fecha)) {
				if (estado || !abierta) registros.push({ toperoId: id, nombre, fecha, materia, modulos, estado: estado ?? 'faltada', cargada: estado !== null });
			}
		}
	}
	return registros;
}

export interface Suma {
	/** Las que se dieron, sin contar las suspendidas. */
	clases: number;
	horas: number;
	faltadas: number;
	horasFaltadas: number;
	/** De las faltadas, las que nadie marcó a tiempo. */
	sinCargar: number;
	suspendidas: number;
	/** De cada 100 horas, cuántas faltó. Null si no hubo clases. */
	porcentaje: number | null;
}

function sumar(registros: Registro[]): Suma {
	const horasDe = (lista: Registro[]) => lista.reduce((n, r) => n + r.modulos, 0);
	const dadas = registros.filter((r) => r.estado !== 'suspendida');
	const faltadas = dadas.filter((r) => r.estado === 'faltada');
	const [horas, horasFaltadas] = [horasDe(dadas), horasDe(faltadas)];
	return {
		clases: dadas.length,
		horas,
		faltadas: faltadas.length,
		horasFaltadas,
		sinCargar: faltadas.filter((r) => !r.cargada).length,
		suspendidas: registros.length - dadas.length,
		porcentaje: horas ? Math.round((horasFaltadas / horas) * 100) : null,
	};
}

function agrupar<C>(registros: Registro[], clave: (r: Registro) => C): Map<C, Registro[]> {
	const grupos = new Map<C, Registro[]>();
	for (const r of registros) {
		const grupo = grupos.get(clave(r));
		if (grupo) grupo.push(r);
		else grupos.set(clave(r), [r]);
	}
	return grupos;
}

/** Los más días de cursada seguidos en que no fue a nada. */
function rachaDeFaltas(registros: Registro[]): number {
	let [mejor, actual] = [0, 0];
	for (const { clases, faltadas } of [...agrupar(registros, (r) => r.fecha).values()].map(sumar)) {
		if (!clases) continue;
		actual = faltadas === clases ? actual + 1 : 0;
		mejor = Math.max(mejor, actual);
	}
	return mejor;
}

/** El que más faltó, primero. */
export function faltasPorPersona(registros: Registro[]): Array<Suma & { puesto: number; toperoId: number; nombre: string; racha: number }> {
	const filas = [...agrupar(registros, (r) => r.toperoId)]
		.map(([toperoId, suyos]) => ({ toperoId, nombre: suyos[0]!.nombre, ...sumar(suyos), racha: rachaDeFaltas(suyos) }))
		.sort((a, b) => b.horasFaltadas - a.horasFaltadas || a.nombre.localeCompare(b.nombre, 'es'));
	return filas.map((f) => ({ ...f, puesto: filas.findIndex((o) => o.horasFaltadas === f.horasFaltadas) + 1 }));
}

/** La que más se faltó, primero. */
export const faltasPorMateria = (registros: Registro[]): Array<Suma & { materia: string }> =>
	[...agrupar(registros, (r) => r.materia)]
		.map(([materia, suyos]) => ({ materia, ...sumar(suyos) }))
		.sort((a, b) => b.horasFaltadas - a.horasFaltadas || a.materia.localeCompare(b.materia, 'es'));

/** De lunes a sábado, los que tuvieron clases. */
export function faltasPorDia(registros: Registro[]): Array<Suma & { dia: number }> {
	const dias = agrupar(registros, (r) => diaDeSemana(r.fecha));
	return [...dias].sort(([a], [b]) => a - b).map(([dia, suyos]) => ({ dia, ...sumar(suyos) }));
}
