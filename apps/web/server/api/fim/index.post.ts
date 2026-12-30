import { crearFim } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ nombre: z.string().max(300), fecha: z.string().max(10) });

export default endpoint('web:fim.editar', async (event, { db, usuario }) => ({ id: crearFim(db, usuario, Datos.parse(await readBody(event))) }));
