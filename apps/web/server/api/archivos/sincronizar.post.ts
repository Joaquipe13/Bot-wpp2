import { ErrorDeNegocio, errorDeDrive } from '@top/core';

export default endpoint('web:archivos.sincronizar', async () => {
	const biblioteca = useBiblioteca();
	if (!biblioteca.usaDrive) throw new ErrorDeNegocio('Google Drive no está configurado.', 503);
	try {
		return await biblioteca.sincronizar();
	} catch (error) {
		console.error('❌ Drive: falló la sincronización pedida desde la web:', error);
		throw errorDeDrive(error);
	}
});
