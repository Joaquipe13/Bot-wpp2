import { guardarConfig } from '@top/core';
import { z } from 'zod';

export default endpoint('web:configuracion.editar', async (event, { db, usuario }) =>
	guardarConfig(db, usuario, z.record(z.string(), z.unknown()).parse(await readBody(event)))
);
