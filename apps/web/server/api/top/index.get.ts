import {
	diasDelTorneo, estadisticas, evolucion, exigir, fechaDe, finalesDelAnio, listarTorneos, puede, resultadoDeFinales, tablasAntipala, tablasPala,
	torneoActual, TORNEOS, type FinalRendido,
} from '@top/core';
import { z } from 'zod';

const Pedido = z.object({
	anio: z.coerce.number().int().min(2000).max(2100).optional(),
	seccion: z.enum(['antipala', 'pala', 'graficos', 'numeros']).default('antipala'),
	torneo: z.enum([...TORNEOS, 'Anual']).optional(),
});

/** La tabla de un año, más lo que muestre cada pestaña. Sin año, el actual. */
export default endpoint('web:top.ver', (event, { db, usuario }) => {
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
	const anios = [...new Set(torneos.map((t) => t.anio))];
	const veTodos = puede(db, usuario, 'web:finales.ver');

	const pala = () => {
		exigir(db, usuario, 'web:finales.ver', 'web:misfinales.ver');
		const puedo = (f: FinalRendido, accion: 'editar' | 'borrar') =>
			puede(db, usuario, `web:finales.${accion}`) || (f.toperoId === usuario.topero?.id && puede(db, usuario, `web:misfinales.${accion}`));
		return {
			/** Sin permiso para ver los de todos, solo la lista de los propios. */
			tablas: veTodos ? tablasPala(db, anio, hoy) : null,
			finales: finalesDelAnio(db, anio, hoy)
				.filter((f) => veTodos || f.toperoId === usuario.topero?.id)
				.map((f) => ({ ...f, verCaptura: f.tieneCaptura && veCaptura(db, usuario, f.toperoId), editable: puedo(f, 'editar'), borrable: puedo(f, 'borrar') })),
		};
	};
	const finales = () => {
		const porAnio = anios.map((a) => ({ anio: a, finales: finalesDelAnio(db, a, hoy) })).filter((a) => a.finales.length);
		return {
			delAnio: resultadoDeFinales(porAnio.find((a) => a.anio === anio)?.finales ?? []),
			/** Todos los años juntos. */
			desde: porAnio[0]?.anio ?? anio,
			historico: resultadoDeFinales(porAnio.flatMap((a) => a.finales)),
		};
	};
	return {
		seccion,
		anio,
		anios,
		jugados,
		enJuego: jugados.filter((t) => (t === 'Anual' ? delAnio.length < TORNEOS.length || delAnio.some((x) => !x.terminado) : !delAnio.find((x) => x.nombre === t)?.terminado)),
		torneo,
		antipala,
		pala: seccion === 'pala' ? pala() : null,
		evolucion: seccion === 'graficos' ? evolucion(db, torneo === 'Anual' ? delAnio : delAnio.filter((t) => t.nombre === torneo), hoy) : null,
		numeros:
			seccion === 'numeros'
				? { dias: delAnio.map((t) => ({ nombre: t.nombre, ...estadisticas(diasDelTorneo(db, t, hoy)) })), finales: veTodos ? finales() : null }
				: null,
	};
});
