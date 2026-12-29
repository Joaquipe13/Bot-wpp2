import { borrarJuntada } from '@top/core';

export default endpoint(PERMISOS_JUNTADA.borrar, (event, { db, usuario }) => {
	borrarJuntada(db, quienPide(db, usuario, 'borrar'), idPedido(event));
	return { ok: true };
});
