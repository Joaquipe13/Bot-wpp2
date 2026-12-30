import { ESTADOS_CLASE, marcarAsistencia, puede } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({
	toperoId: z.number().int().positive(),
	fecha: z.string().max(10),
	marcas: z.array(z.strictObject({ inicio: z.string().max(5), estado: z.enum(ESTADOS_CLASE) })).min(1).max(30),
});

/** Con el primer permiso, la propia y a tiempo; con el segundo, la de cualquiera. */
export default endpoint(['web:asistencia.editar', 'web:asistencias.editar'], async (event, { db, usuario }) => {
	marcarAsistencia(db, usuario, { ...Datos.parse(await readBody(event)), corrige: puede(db, usuario, 'web:asistencias.editar') });
	return { ok: true };
});
