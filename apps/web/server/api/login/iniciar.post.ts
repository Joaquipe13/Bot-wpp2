import { DURACION_CODIGO_MS, DURACION_REGISTRO_MS, iniciarLogin, leerConfig } from '@top/core';

export default endpoint('publico', (event, { db }) => {
	limitarPorIp(event);
	const { codigo, secreto } = iniciarLogin(db);
	// Dura más que el código: después de confirmarlo falta completar el formulario.
	guardarCookie(event, COOKIE_LOGIN, secreto, DURACION_CODIGO_MS + DURACION_REGISTRO_MS);
	return { codigo, telefonoBot: leerConfig(db).telefonoBot };
});
