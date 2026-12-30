import { cambiarFechasAwards } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject(FECHAS_AWARDS);

export default endpoint('web:awards.editar', async (event, { db, usuario }) => {
	cambiarFechasAwards(db, usuario, Datos.parse(await readBody(event)));
	return { ok: true };
});
