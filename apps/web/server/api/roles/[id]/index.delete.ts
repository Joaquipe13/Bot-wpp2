import { borrarRol } from '@top/core';

export default endpoint('owner', (event, { db, usuario }) => {
	borrarRol(db, usuario, idPedido(event));
	return { ok: true };
});
