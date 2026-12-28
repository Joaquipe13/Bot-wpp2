import { pideClaveActual } from '@top/core';

export default endpoint('sesion', (event, { db, usuario }) => ({
	pideActual: pideClaveActual(db, usuario, getCookie(event, COOKIE_SESION)!),
}));
