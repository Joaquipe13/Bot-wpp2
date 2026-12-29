import { agregarModelo } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ proveedor: z.enum(['groq', 'gemini', 'claude', 'grok']), modelo: z.string().max(200), clave: z.string().max(1000) });

export default endpoint('owner', async (event, { db, usuario }) => ({ id: agregarModelo(db, usuario, Datos.parse(await readBody(event))) }));
