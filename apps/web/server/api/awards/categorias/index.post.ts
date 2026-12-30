import { proponerCategoria, puede } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject(DATOS_CATEGORIA);

export default endpoint(['web:awards.proponer', 'web:awards.editar'], async (event, { db, usuario }) => {
	proponerCategoria(db, usuario, Datos.parse(await readBody(event)), { organiza: puede(db, usuario, 'web:awards.editar'), hoy: hoy() });
	return { ok: true };
});
