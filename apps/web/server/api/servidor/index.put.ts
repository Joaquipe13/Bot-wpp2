import { guardarConfig } from '@top/core';
import { z } from 'zod';

const Cambios = z.object({ enDrive: z.boolean() });

/** La copia semanal a Drive. */
export default endpoint('web:servidor.copiar', async (event, { db, usuario }) => {
	const { enDrive } = Cambios.parse(await readBody(event));
	guardarConfig(db, usuario, { backupEnDrive: enDrive });
	return { enDrive };
});
