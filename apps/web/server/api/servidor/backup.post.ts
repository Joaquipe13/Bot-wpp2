import { auditar, ErrorDeNegocio, hacerBackup } from '@top/core';

let haciendo = false;

/** Una copia ahora. Reemplaza a la del día. */
export default endpoint('web:servidor.copiar', async (_event, { db, usuario }) => {
	if (haciendo) throw new ErrorDeNegocio('Ya se está haciendo una copia.', 409);
	haciendo = true;
	try {
		const backup = await hacerBackup(db, carpetaDeDatos());
		auditar(db, usuario.id, 'servidor.backup', { nombre: backup.nombre });
		return backup;
	} finally {
		haciendo = false;
	}
});
