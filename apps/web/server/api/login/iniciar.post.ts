import { DURACION_CODIGO_MS, iniciarLogin, leerConfig } from '@top/core';

export default endpoint('publico', (event, { db }) => {
	const { codigo, secreto } = iniciarLogin(db);
	guardarCookie(event, COOKIE_LOGIN, secreto, DURACION_CODIGO_MS);
	return { codigo, telefonoBot: leerConfig(db).telefonoBot, venceEn: DURACION_CODIGO_MS };
});
