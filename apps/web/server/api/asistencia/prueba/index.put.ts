import { ErrorDeNegocio, guardarPrueba } from '@top/core';
import { z } from 'zod';

export default endpoint('web:asistencia.editar', async (event, { db, usuario }) => {
	const { fecha, inicio, captura } = await leerConCaptura(event, { fecha: z.string().max(10), inicio: z.string().max(5) });
	if (!captura) throw new ErrorDeNegocio('Falta la imagen.');
	guardarPrueba(db, usuario, { fecha, inicio, imagen: captura });
	return { ok: true };
});
