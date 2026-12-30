import { personasActivas, puede, verAwards } from '@top/core';

/** Null: no hay ninguna edición en curso. */
export default endpoint('web:awards.ver', (_event, { db, usuario }) => ({
	awards: verAwards(db, usuario, { organiza: puede(db, usuario, 'web:awards.editar'), vota: puede(db, usuario, 'web:awards.votar'), hoy: hoy() }),
	hoy: hoy(),
	/** Para armar los grupos. */
	gente: puede(db, usuario, 'web:awards.editar') ? personasActivas(db) : [],
}));
