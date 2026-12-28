import { borrarFinal } from '@top/core';

export default endpoint('web:top.finales', (event, { db, usuario }) => {
	borrarFinal(db, usuario, idPedido(event));
	return { ok: true };
});
