import { permisosWeb } from '@top/core';

export default endpoint('publico', (_event, { db, usuario }) =>
	usuario
		? {
				id: usuario.id,
				nombre: usuario.nombre,
				roles: usuario.roles,
				estado: usuario.estado,
				topero: usuario.topero,
				permisos: permisosWeb(db, usuario),
			}
		: null
);
