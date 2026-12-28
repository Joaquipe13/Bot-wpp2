import { guardarClase } from '@top/core';

export default endpoint('web:horario.editar', async (event, { db, usuario }) => {
	guardarClase(db, usuario, idPedido(event), DatosClase.parse(await readBody(event)));
	return { ok: true };
});
