import { borrarJuntada } from '@top/core';

export default endpoint('web:juntadas.crear', (event, { db, usuario }) => {
	borrarJuntada(db, quienPide(db, usuario), idPedido(event));
	return { ok: true };
});
