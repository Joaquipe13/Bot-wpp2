import { grupoDeAvisos, listarGrupos } from '@top/core';

export default endpoint('web:configuracion.ver', (_event, { db }) => ({
	secciones: SECCIONES_VISIBLES,
	opciones: OPCIONES_VISIBLES,
	valores: configVisible(db),
	grupos: listarGrupos(db),
	/** El que se usa si no eligen ninguno. */
	grupoActual: grupoDeAvisos(db)?.nombre ?? null,
}));
