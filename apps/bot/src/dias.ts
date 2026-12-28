import { diaDeSemana, ErrorDeNegocio, esFecha, normalizar, sumarDias, type Fecha } from '@top/core';

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

/**
 * "", "hoy", "ayer", "mañana", "viernes", "5/8" o "5/8/2027" → fecha. Un top se carga para atrás
 * y una juntada se arma para adelante: eso decide qué viernes, o de qué año es el 5/8.
 */
export function leerDia(texto: string, hoy: Fecha, hacia: 'atras' | 'adelante'): Fecha {
	const limpio = normalizar(texto);
	const sentido = hacia === 'atras' ? -1 : 1;
	if (limpio === '' || limpio === 'hoy') return hoy;
	if (limpio === 'ayer') return sumarDias(hoy, -1);
	if (limpio === 'manana') return sumarDias(hoy, 1);
	const dia = DIAS.indexOf(limpio);
	if (dia >= 0) return sumarDias(hoy, sentido * (((dia - diaDeSemana(hoy)) * sentido + 7) % 7));

	const partes = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(limpio);
	if (partes) {
		const [, d = '', m = '', anio] = partes;
		const en = (a: number) => `${a}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
		const este = Number(hoy.slice(0, 4));
		const queda = anio ? en(Number(anio)) : (en(este) > hoy) === (sentido > 0) || en(este) === hoy ? en(este) : en(este + sentido);
		if (esFecha(queda)) return queda;
		throw new ErrorDeNegocio('Esa fecha no existe. Usá dd/mm o dd/mm/aaaa.');
	}
	throw new ErrorDeNegocio(`No entendí a qué día se refiere. Usá ${hacia === 'atras' ? 'hoy, ayer' : 'hoy, mañana'}, un día de la semana (ej: viernes), o una fecha (dd/mm o dd/mm/aaaa).`);
}

/** "21", "21hs", "21:30", "9.15" → "21:00"… o null si no es una hora. */
export function leerHora(texto: string): string | null {
	const partes = /^(\d{1,2})(?:[:.](\d{2}))?(?:hs?)?$/.exec(texto.toLowerCase());
	if (!partes || Number(partes[1]) > 23 || Number(partes[2] ?? 0) > 59) return null;
	return `${partes[1]!.padStart(2, '0')}:${partes[2] ?? '00'}`;
}
