import {
	diasDelTorneo, estadisticas, evolucion, fechaDe, finalesDelAnio, listarTorneos, tablasAntipala, tablasPala, torneoActual, TORNEOS,
} from '@top/core';
import { z } from 'zod';

const Pedido = z.object({
	anio: z.coerce.number().int().min(2000).max(2100).optional(),
	seccion: z.enum(['antipala', 'pala', 'graficos', 'numeros']).default('antipala'),
	torneo: z.enum([...TORNEOS, 'Anual']).optional(),
});

/** La tabla de un año, más lo que muestre cada pestaña. Sin año, el actual. */
export default endpoint('web:top.ver', (event, { db }) => {
	const pedido = Pedido.parse(getQuery(event));
	const { seccion } = pedido;
	const hoy = fechaDe(new Date());
	const torneos = listarTorneos(db, hoy).filter((t) => t.desde <= hoy);
	const anio = pedido.anio ?? torneoActual(db, hoy)?.anio ?? Number(hoy.slice(0, 4));
	const delAnio = torneos.filter((t) => t.anio === anio);
	const antipala = tablasAntipala(db, anio, hoy);
	const jugados = ([...TORNEOS, 'Anual'] as const).filter((t) => antipala[t].length);
	/** El que se está mirando en los gráficos. */
	const torneo = jugados.find((t) => t === pedido.torneo) ?? jugados.at(-1) ?? 'Anual';
	return {
		seccion,
		anio,
		anios: [...new Set(torneos.map((t) => t.anio))],
		jugados,
		enJuego: jugados.filter((t) => (t === 'Anual' ? delAnio.length < TORNEOS.length || delAnio.some((x) => !x.terminado) : !delAnio.find((x) => x.nombre === t)?.terminado)),
		torneo,
		antipala,
		pala: seccion === 'pala' ? { tablas: tablasPala(db, anio, hoy), finales: finalesDelAnio(db, anio, hoy) } : null,
		evolucion: seccion === 'graficos' ? evolucion(db, torneo === 'Anual' ? delAnio : delAnio.filter((t) => t.nombre === torneo), hoy) : null,
		numeros: seccion === 'numeros' ? delAnio.map((t) => ({ nombre: t.nombre, ...estadisticas(diasDelTorneo(db, t, hoy)) })) : null,
	};
});
