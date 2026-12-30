import type { TipoCategoria } from '@top/core';

export const TIPOS: Record<TipoCategoria, { titulo: string; detalle: string }> = {
	persona: { titulo: 'Una persona', detalle: 'Se vota a cualquiera que tenga cuenta.' },
	grupo: { titulo: 'Un grupo de 2 a 4', detalle: 'Como la dupla del año. Las opciones se cargan a mano.' },
	otra: { titulo: 'Otra cosa', detalle: 'Como la juntada del año. Las opciones se cargan a mano.' },
};
