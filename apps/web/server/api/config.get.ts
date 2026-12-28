import { grupoDeAvisos, leerConfig, listarGrupos, OPCIONES, SECCIONES } from '@top/core';

export default endpoint('web:configuracion.ver', (_event, { db }) => ({
	secciones: SECCIONES,
	opciones: OPCIONES,
	valores: leerConfig(db),
	grupos: listarGrupos(db),
	/** El que se usa si no eligen ninguno. */
	grupoActual: grupoDeAvisos(db)?.nombre ?? null,
}));
