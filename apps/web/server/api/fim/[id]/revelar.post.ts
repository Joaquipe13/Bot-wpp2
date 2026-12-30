import { terminarFim } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ desempata: z.boolean().nullable() });

export default endpoint('owner', async (event, { db, usuario }) => terminarFim(db, usuario, idPedido(event), Datos.parse(await readBody(event)).desempata));
