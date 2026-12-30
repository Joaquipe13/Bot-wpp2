import { borrarFim } from '@top/core';

export default endpoint('web:fim.borrar', (event, { db, usuario }) => {
	borrarFim(db, usuario, idPedido(event));
	return { ok: true };
});
