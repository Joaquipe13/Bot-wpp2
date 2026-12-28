import { completarLogin, DURACION_SESION_MS } from '@top/core';

export default endpoint('publico', (event, { db }) => {
	const secreto = getCookie(event, COOKIE_LOGIN);
	const resultado = secreto ? completarLogin(db, secreto) : ({ estado: 'vencido' } as const);
	if (resultado.estado !== 'listo') return resultado;
	guardarCookie(event, COOKIE_SESION, resultado.token, DURACION_SESION_MS);
	deleteCookie(event, COOKIE_LOGIN, { path: '/' });
	return { estado: resultado.estado };
});
