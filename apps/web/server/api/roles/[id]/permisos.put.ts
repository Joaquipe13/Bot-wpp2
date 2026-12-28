import { guardarPermisos } from '@top/core';
import { z } from 'zod';

const Permisos = z.array(z.string().max(100)).max(500);

export default endpoint('owner', async (event, { db, usuario }) => {
	guardarPermisos(db, usuario, idPedido(event), Permisos.parse(await readBody(event)));
	return { ok: true };
});
