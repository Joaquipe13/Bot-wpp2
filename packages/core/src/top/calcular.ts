/**
 * Reglas del top antipala diario. Son funciones puras: no leen la base ni mandan
 * mensajes, solo reciben la asistencia del día y devuelven los puestos.
 */

export type EstadoClase = 'asistida' | 'faltada' | 'suspendida';

export interface ClaseDelDia {
	horas: number;
	/** Sin estado = nadie la cargó: al cerrar el día cuenta como faltada. */
	estado?: EstadoClase;
}

export interface Participante {
	id: number;
	/** Vacío si ese día no tenía clases: igual participa si hay top. */
	clases: ClaseDelDia[];
	/** Hoy es la primera clase que falta de una materia que dejó. */
	dejoMateriaHoy?: boolean;
}

/**
 * Uno o más participantes para `lugares` puestos a partir de `desde`. Con más de un
 * candidato hay empate y hace falta una encuesta: si hay lugar para todos define el
 * orden; si no, también quiénes entran.
 */
export interface Bloque {
	desde: number;
	lugares: number;
	candidatos: number[];
}

export type ResultadoTop =
	| { hayTop: false; motivo: 'dia-sin-top' | 'sin-faltas' | 'pocos-participantes' }
	| { hayTop: true; tamanio: number; bloques: Bloque[] };

export interface Puesto {
	id: number;
	posicion: number;
	puntos: number;
}

const TAMANIOS = [3, 5, 7, 10];
// El 9 solo se usa cuando correspondería un top 10 y hay exactamente 9 personas.
export const TAMANIOS_POSIBLES = [3, 5, 7, 9, 10];

/** 1 a 3 faltas: top 3; 4 o 5: top 5; 6 o 7: top 7; 8 o más: top 10. */
export function tamanioDelTop(cantidadFaltaron: number, cantidadParticipantes: number): number | null {
	if (cantidadFaltaron === 0) return null;
	const buscado = TAMANIOS.find((t) => cantidadFaltaron <= t) ?? 10;
	// Si no alcanza la gente se usa el tamaño más grande que se pueda llenar.
	return TAMANIOS_POSIBLES.filter((t) => t <= buscado && t <= cantidadParticipantes).pop() ?? null;
}

function sumarHoras(clases: ClaseDelDia[], estado: EstadoClase): number {
	return clases.filter((c) => (c.estado ?? 'faltada') === estado).reduce((total, c) => total + c.horas, 0);
}

/** Agrupa una lista ya ordenada en bloques de empatados y descarta lo que queda fuera del top. */
function armarBloques<T extends { id: number }>(
	ordenados: T[],
	comparar: (a: T, b: T) => number,
	desde: number,
	lugares: number
): Bloque[] {
	const bloques: Bloque[] = [];
	let i = 0;
	while (i < ordenados.length && i < lugares) {
		let fin = i + 1;
		while (fin < ordenados.length && comparar(ordenados[i]!, ordenados[fin]!) === 0) fin++;
		bloques.push({
			desde: desde + i,
			lugares: Math.min(fin, lugares) - i,
			candidatos: ordenados.slice(i, fin).map((p) => p.id),
		});
		i = fin;
	}
	return bloques;
}

/** `diaSinTop`: paro, feriado o día de mesa. */
export function calcularTop(participantes: Participante[], diaSinTop = false): ResultadoTop {
	if (diaSinTop) return { hayTop: false, motivo: 'dia-sin-top' };

	const filas = participantes.map((p) => {
		const cursadas = sumarHoras(p.clases, 'asistida');
		const faltadas = sumarHoras(p.clases, 'faltada');
		// 0: dejó una materia, 1: faltó a algo, 2: no faltó (solo completa el top).
		const prioridad = faltadas === 0 ? 2 : p.dejoMateriaHoy ? 0 : 1;
		return { id: p.id, cursadas, faltadas, prioridad };
	});

	const faltaron = filas.filter((f) => f.faltadas > 0).length;
	if (faltaron === 0) return { hayTop: false, motivo: 'sin-faltas' };
	const tamanio = tamanioDelTop(faltaron, filas.length);
	if (tamanio === null) return { hayTop: false, motivo: 'pocos-participantes' };

	const comparar = (a: (typeof filas)[number], b: (typeof filas)[number]) =>
		a.prioridad - b.prioridad || a.cursadas - b.cursadas || b.faltadas - a.faltadas;
	return { hayTop: true, tamanio, bloques: armarBloques([...filas].sort(comparar), comparar, 1, tamanio) };
}

/** Los empates que necesitan encuesta (puede haber más de una por día). */
export function encuestasPendientes(bloques: Bloque[]): Bloque[] {
	return bloques.filter((b) => b.candidatos.length > 1);
}

/**
 * Reemplaza un empate por el orden que salió de los votos. Si la votación también
 * empata, el bloque que devuelve sigue pendiente y se define a mano en la página.
 */
export function aplicarVotos(bloque: Bloque, votos: Map<number, number>): Bloque[] {
	const filas = bloque.candidatos.map((id) => ({ id, votos: votos.get(id) ?? 0 }));
	const comparar = (a: (typeof filas)[number], b: (typeof filas)[number]) => b.votos - a.votos;
	return armarBloques(filas.sort(comparar), comparar, bloque.desde, bloque.lugares);
}

/** Puestos y puntos finales: el primero suma `tamanio` y el último 1. */
export function puestosFinales(tamanio: number, bloques: Bloque[]): Puesto[] {
	if (encuestasPendientes(bloques).length > 0) {
		throw new Error('Todavía hay empates sin definir');
	}
	return bloques.flatMap((b) =>
		b.candidatos.map((id) => ({ id, posicion: b.desde, puntos: tamanio - b.desde + 1 }))
	);
}
