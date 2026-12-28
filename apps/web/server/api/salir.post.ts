import { cerrarSesion } from '@top/core';

export default endpoint('publico', (event, { db }) => {
	const token = getCookie(event, COOKIE_SESION);
	if (token) cerrarSesion(db, token);
	deleteCookie(event, COOKIE_SESION, { path: '/' });
	return { ok: true };
});
