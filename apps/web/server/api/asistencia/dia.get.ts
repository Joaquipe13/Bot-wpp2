import { asistenciaDelDia, cicloDe, fechaDe, motivoSinTop, PRIMER_DIA, puede, toperosConHorario } from '@top/core';
import { z } from 'zod';

const Pedido = z.object({ dia: z.iso.date().optional() });

/** A qué clases fue cada uno ese día. */
export default endpoint('web:asistencias.ver', (event, { db, usuario }) => {
	const hoy = fechaDe(new Date());
	const { dia = hoy } = Pedido.parse(getQuery(event));
	return {
		dia,
		hoy,
		primero: PRIMER_DIA,
		sinTop: motivoSinTop(db, dia),
		corrige: dia <= hoy && puede(db, usuario, 'web:asistencias.editar'),
		gente: toperosConHorario(db, cicloDe(dia))
			.map(({ id, nombre }) => ({ id, nombre, clases: asistenciaDelDia(db, id, dia) }))
			.filter((g) => g.clases.length),
	};
});
