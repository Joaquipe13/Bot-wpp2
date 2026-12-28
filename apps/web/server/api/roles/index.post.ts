import { crearRol } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ nombre: z.string().max(200), copiarDe: z.number().int().positive().nullable() });

export default endpoint('owner', async (event, { db, usuario }) => crearRol(db, usuario, Datos.parse(await readBody(event))));
