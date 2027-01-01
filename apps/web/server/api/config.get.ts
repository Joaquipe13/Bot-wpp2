import { grupoDeAvisos, leerConfig, listarGrupos, OPCIONES, SECCIONES } from '@top/core';

const { servidor: _, ...secciones } = SECCIONES;

export default endpoint('web:configuracion.ver', (_event, { db }) => ({
	secciones,
	opciones: OPCIONES,
	valores: leerConfig(db),
	grupos: listarGrupos(db),
	/** El que se usa si no eligen ninguno. */
	grupoActual: grupoDeAvisos(db)?.nombre ?? null,
}));
