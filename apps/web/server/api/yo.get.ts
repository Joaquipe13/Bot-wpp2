import { permisosWeb } from '@top/core';

export default endpoint('publico', (_event, { db, usuario }) =>
	usuario
		? {
				id: usuario.id,
				nombre: usuario.nombre,
				rol: usuario.rol,
				estado: usuario.estado,
				topero: usuario.topero,
				permisos: permisosWeb(db, usuario),
			}
		: null
);
