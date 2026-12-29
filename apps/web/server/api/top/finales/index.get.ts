import { fechaDe, habilitados, listarMaterias, puede } from '@top/core';

/** Para cargar o cambiar un final: las materias y, si puede cargar los de otros, quiénes compiten. */
export default endpoint([...PERMISOS_FINAL.crear, ...PERMISOS_FINAL.editar], (_event, { db, usuario }) => {
	const hoy = fechaDe(new Date());
	return { hoy, toperos: puede(db, usuario, 'web:finales.crear') ? habilitados(db, hoy) : [], materias: listarMaterias(db) };
});
