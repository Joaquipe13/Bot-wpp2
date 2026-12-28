import { diaDeSemana, eventosEntre, fechaDe, listarJuntadas, puede, sumarDias, topsEntre } from '@top/core';
import { z } from 'zod';

const Mes = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);

/** Un mes en semanas de lunes a domingo, con los días de los meses vecinos que las completan. */
export default endpoint('web:calendario.ver', (event, { db, usuario }) => {
	const hoy = fechaDe(new Date());
	const mes = Mes.parse(getQuery(event).mes ?? hoy.slice(0, 7));
	const primero = `${mes}-01`;
	const siguiente = `${sumarDias(primero, 32).slice(0, 7)}-01`;
	const desde = sumarDias(primero, -((diaDeSemana(primero) + 6) % 7));
	const hasta = sumarDias(siguiente, (7 - ((diaDeSemana(siguiente) + 6) % 7)) % 7 - 1);

	const eventos = eventosEntre(db, desde, hasta);
	const tops = new Map(topsEntre(db, desde, hasta).map((t) => [t.fecha, t]));
	const juntadas = puede(db, usuario, 'web:juntadas.ver') ? listarJuntadas(db, quienPide(db, usuario), desde, hasta) : [];
	const dias = [];
	for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
		const delDia = eventos.filter((e) => e.desde <= fecha && e.hasta >= fecha);
		const motivos = delDia.filter((e) => e.tipo !== 'cuatrimestre');
		dias.push({
			fecha,
			otroMes: !fecha.startsWith(mes),
			/** Día de cursada, en el que puede haber top. */
			seCursa: motivos.length === 0 && delDia.length > 0 && ![0, 6].includes(diaDeSemana(fecha)),
			motivos,
			top: tops.get(fecha)?.puestos.map((p) => p.nombre) ?? [],
			nota: tops.get(fecha)?.nota ?? null,
			juntadas: juntadas.filter((j) => j.fecha === fecha),
		});
	}
	return { hoy, mes, anterior: sumarDias(primero, -1).slice(0, 7), siguiente: siguiente.slice(0, 7), dias };
});
