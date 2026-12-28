import { cancelarAviso } from '@top/core';

export default endpoint('web:juntadas.avisar', (event, { db, usuario }) => {
	cancelarAviso(db, quienPide(db, usuario), idPedido(event));
	return { ok: true };
});
