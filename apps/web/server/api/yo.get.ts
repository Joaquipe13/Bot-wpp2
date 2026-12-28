import { permisosDe } from '@top/core';

export default endpoint('publico', (_event, { usuario }) =>
	usuario
		? {
				id: usuario.id,
				nombre: usuario.nombre,
				rol: usuario.rol,
				estado: usuario.estado,
				topero: usuario.topero,
				permisos: usuario.estado === 'activo' ? permisosDe(usuario.rol) : [],
			}
		: null
);
