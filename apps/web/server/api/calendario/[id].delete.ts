import { borrarEvento } from '@top/core';

export default endpoint('web:calendario.borrar', (event, { db, usuario }) => {
	borrarEvento(db, usuario, idPedido(event));
	return { ok: true };
});
