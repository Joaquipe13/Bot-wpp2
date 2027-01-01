import { ErrorDeNegocio, guardarConfig } from '@top/core';
import { z } from 'zod';

export default endpoint('web:configuracion.editar', async (event, { db, usuario }) => {
	const cambios = z.record(z.string(), z.unknown()).parse(await readBody(event));
	if (Object.keys(cambios).some(esDelServidor)) throw new ErrorDeNegocio('Eso se cambia en la pantalla Servidor.', 403);
	guardarConfig(db, usuario, cambios);
	return configVisible(db);
});
