import type { TipoCategoria } from '@top/core';

export const TIPOS: Record<TipoCategoria, { titulo: string; detalle: string }> = {
	persona: { titulo: 'Una persona', detalle: 'Se vota a cualquiera que tenga cuenta.' },
	grupo: { titulo: 'Un grupo de 2 a 4', detalle: 'Como la dupla del año. Las opciones se cargan a mano.' },
	otra: { titulo: 'Otra cosa', detalle: 'Como la juntada del año. Las opciones se cargan a mano.' },
};

/** Lo que hay adentro de Awards, en el orden de las pestañas. */
export const COMPETENCIAS = [
	{ titulo: 'Awards', a: '/awards', ver: 'web:awards.ver' },
	{ titulo: 'Pokémon', a: '/awards/pokemon', ver: 'web:pokemon.ver' },
	{ titulo: 'FIM', a: '/awards/fim', ver: 'web:fim.ver' },
] as const;
