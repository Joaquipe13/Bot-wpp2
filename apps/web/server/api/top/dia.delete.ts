import { borrarTop } from '@top/core';

export default endpoint('web:top.borrar', (event, { db, usuario }) => {
	borrarTop(db, usuario, String(getQuery(event).fecha ?? ''));
	return { ok: true };
});
