import { fechaDe, leerConfig, listarMaterias, miHorario, modulosDelDia } from '@top/core';

export default endpoint('asistencia.cargar', (_event, { db, usuario }) => ({
	hoy: fechaDe(new Date()),
	modulos: modulosDelDia(leerConfig(db)),
	materias: listarMaterias(db),
	clases: miHorario(db, usuario),
}));
