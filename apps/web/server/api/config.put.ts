import { ErrorDeNegocio, guardarConfig, OPCIONES } from '@top/core';
import { z } from 'zod';

export default endpoint('web:configuracion.editar', async (event, { db, usuario }) => {
	const cambios = z.record(z.string(), z.unknown()).parse(await readBody(event));
	if (Object.entries(OPCIONES).some(([clave, o]) => o.seccion === 'servidor' && clave in cambios)) throw new ErrorDeNegocio('Eso se cambia en la pantalla Servidor.', 403);
	return guardarConfig(db, usuario, cambios);
});
