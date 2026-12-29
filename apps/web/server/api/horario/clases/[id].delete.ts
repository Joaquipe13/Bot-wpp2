import { borrarClase } from '@top/core';

export default endpoint('web:horario.borrar', (event, { db, usuario }) => {
	borrarClase(db, usuario, idPedido(event));
	return { ok: true };
});
