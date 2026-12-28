import type { TipoEvento } from '@top/core';

export const TIPOS_EVENTO: Record<TipoEvento, string> = {
	cuatrimestre: 'Cuatrimestre',
	feriado: 'Feriado',
	paro: 'Paro',
	mesa: 'Mesas de examen',
	receso: 'Receso',
};

/** Por qué no hay top, para seguir una frase. */
export const SIN_TOP: Record<string, string> = {
	'fuera-de-cursada': 'está fuera del cuatrimestre',
	feriado: 'es feriado',
	paro: 'hay paro',
	mesa: 'hay mesas de examen',
	receso: 'hay receso',
};
