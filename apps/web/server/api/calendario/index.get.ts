import { diasDelTorneo, fechaDe, listarEventos, listarTorneos } from '@top/core';
import { z } from 'zod';

const Anio = z.coerce.number().int().min(2000).max(2100);

export default endpoint('web:calendario.ver', (event, { db }) => {
	const anio = Anio.parse(getQuery(event).anio);
	const hoy = fechaDe(new Date());
	return {
		eventos: listarEventos(db, anio),
		torneos: listarTorneos(db, hoy)
			.filter((t) => t.anio === anio)
			.map((t) => ({ nombre: t.nombre, desde: t.desde, hasta: t.hasta, dias: diasDelTorneo(db, t, hoy) })),
	};
});
