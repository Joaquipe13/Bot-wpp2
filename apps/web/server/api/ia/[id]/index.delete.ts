import { borrarModelo } from '@top/core';

export default endpoint('owner', (event, { db, usuario }) => {
	borrarModelo(db, usuario, idPedido(event));
	return { ok: true };
});
