import { nombrarArchivo } from '@top/core';
import { z } from 'zod';

const Nombre = z.object({ nombre: z.string().max(200) });

export default endpoint('web:chat.editar', async (event, { db, usuario }) => {
	nombrarArchivo(db, usuario, idPedido(event), Nombre.parse(await readBody(event)).nombre);
	olvidarLentos(); // que se vea ya
	return { ok: true };
});
