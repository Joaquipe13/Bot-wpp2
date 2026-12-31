import { archivosDelChat, completoDesde, genteDelChat, horariosDelChat, huecosDelChat, mesesDelChat, palabrasDelChat, podiosDelChat, rangoDe, resumenDelChat, vinculosDelChat } from '@top/core';
import { z } from 'zod';

const Pedido = z.object({
	seccion: z.enum(['resumen', 'podios', 'palabras', 'archivos', 'horarios', 'vinculos']).default('resumen'),
	/** "siempre", un año o un mes. */
	periodo: z.string().max(10).default('siempre'),
	/** En palabras, archivos y horarios, lo de una sola persona. */
	de: z.coerce.number().int().positive().optional(),
});

export default endpoint('web:chat.ver', (event, { db }) => {
	const { seccion, periodo, de = null } = Pedido.parse(getQuery(event));
	const rango = rangoDe(periodo);
	return recordarLento(`chat ${seccion} ${periodo} ${de}`, () => {
		const comun = { periodo, de, meses: mesesDelChat(db), gente: [...genteDelChat(db)].map(([id, nombre]) => ({ id, nombre })), completoDesde: completoDesde(db), huecos: huecosDelChat(db) };
		switch (seccion) {
			case 'resumen':
				return { ...comun, seccion, ...resumenDelChat(db, rango) };
			case 'podios':
				return { ...comun, seccion, grupos: podiosDelChat(db, rango) };
			case 'palabras':
				return { ...comun, seccion, ...palabrasDelChat(db, rango, de) };
			case 'archivos':
				return { ...comun, seccion, archivos: archivosDelChat(db, rango, de) };
			case 'horarios':
				return { ...comun, seccion, ...horariosDelChat(db, rango, de) };
			case 'vinculos':
				return { ...comun, seccion, ...vinculosDelChat(db, rango) };
		}
	});
});
