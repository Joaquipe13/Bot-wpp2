import { borrarChiste } from '@top/core';

export default endpoint('web:archivos.chistes', (event, { db, usuario }) => {
	borrarChiste(db, usuario, idPedido(event));
	return { ok: true };
});
