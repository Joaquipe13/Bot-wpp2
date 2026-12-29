import { borrarFinal, buscarFinal } from '@top/core';

export default endpoint(PERMISOS_FINAL.borrar, (event, { db, usuario }) => {
	const id = idPedido(event);
	exigirFinal(db, usuario, 'borrar', buscarFinal(db, id).toperoId);
	borrarFinal(db, usuario, id);
	return { ok: true };
});
