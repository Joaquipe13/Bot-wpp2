import { exigirFecha, habilitados, TAMANIOS_POSIBLES, topsEntre } from '@top/core';

/** Para cargar o corregir el top de un día: cómo está y quiénes pueden entrar. */
export default endpoint(['web:top.crear', 'web:top.editar'], (event, { db }) => {
	const fecha = String(getQuery(event).fecha ?? '');
	exigirFecha(fecha);
	const puestos = topsEntre(db, fecha, fecha)[0]?.puestos ?? [];
	const pueden = habilitados(db, fecha);
	// Los que ya están siguen apareciendo aunque ese año no hayan cargado su horario.
	const toperos = [...pueden, ...puestos.filter((p) => !pueden.some((t) => t.id === p.id))];
	return { puestos: puestos.map((p) => p.id), toperos, tamanios: TAMANIOS_POSIBLES };
});
