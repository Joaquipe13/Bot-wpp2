import { diasDelTorneo, fechaDe, listarEventos, listarTorneos } from '@top/core';
import { z } from 'zod';

const Anio = z.coerce.number().int().min(2000).max(2100).optional();

export default endpoint('web:calendario.ver', (event, { db }) => {
	const hoy = fechaDe(new Date());
	const anio = Anio.parse(getQuery(event).anio) ?? Number(hoy.slice(0, 4));
	return {
		anio,
		hoy,
		eventos: listarEventos(db, anio),
		torneos: listarTorneos(db, hoy)
			.filter((t) => t.anio === anio)
			.map((t) => ({ nombre: t.nombre, desde: t.desde, hasta: t.hasta, dias: diasDelTorneo(db, t, hoy) })),
	};
});
