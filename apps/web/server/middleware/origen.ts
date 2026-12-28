// Las escrituras solo se aceptan desde la propia web, para que otro sitio no pueda
// usar la sesión de alguien (CSRF).
export default defineEventHandler((event) => {
	if (['GET', 'HEAD', 'OPTIONS'].includes(event.method)) return;
	const origen = getHeader(event, 'origin');
	const host = getHeader(event, 'host');
	if (!origen || !URL.canParse(origen) || new URL(origen).host !== host) {
		throw createError({ statusCode: 403, message: 'Origen no permitido.' });
	}
});
