import { borrarTop } from '@top/core';

export default endpoint('web:top.cargar', (event, { db, usuario }) => {
	borrarTop(db, usuario, String(getQuery(event).fecha ?? ''));
	return { ok: true };
});
