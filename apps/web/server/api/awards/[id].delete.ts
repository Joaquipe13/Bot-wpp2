import { borrarAwards } from '@top/core';

export default endpoint('web:awards.borrar', (event, { db, usuario }) => {
	borrarAwards(db, usuario, idPedido(event));
	return { ok: true };
});
