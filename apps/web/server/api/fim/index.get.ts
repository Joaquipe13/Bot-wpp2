import { puede, verFim } from '@top/core';

/** Null: no hay ningún concurso en curso. */
export default endpoint('web:fim.ver', (_event, { db, usuario }) => ({
	fim: verFim(db, usuario, { organiza: puede(db, usuario, 'web:fim.editar'), anota: puede(db, usuario, 'web:fim.anotar') }),
	hoy: hoy(),
}));
