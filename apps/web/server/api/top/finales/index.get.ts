import { fechaDe, habilitados, listarMaterias } from '@top/core';

/** Para cargar un final: quiénes compiten y las materias. */
export default endpoint('web:top.finales', (_event, { db }) => {
	const hoy = fechaDe(new Date());
	return { hoy, toperos: habilitados(db, hoy), materias: listarMaterias(db) };
});
