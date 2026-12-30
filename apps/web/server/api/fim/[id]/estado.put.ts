import { abrirPuntuacion, volverAArmar } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ estado: z.enum(['armado', 'puntuacion']) });

export default endpoint('web:fim.editar', async (event, { db, usuario }) => {
	const cambiar = Datos.parse(await readBody(event)).estado === 'armado' ? volverAArmar : abrirPuntuacion;
	cambiar(db, usuario, idPedido(event));
	return { ok: true };
});
