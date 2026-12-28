import { crearJuntada, exigir, pedirAviso } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ juntada: DatosJuntada, avisar: z.boolean() });

export default endpoint('web:juntadas.crear', async (event, { db, usuario }) => {
	const { juntada, avisar } = Datos.parse(await readBody(event));
	if (avisar) exigir(db, usuario, 'web:juntadas.avisar');
	// Las dos cosas o ninguna: si no se puede avisar, que lo sepa antes de que quede creada.
	const id = db.transaction(() => {
		const nueva = crearJuntada(db, usuario, juntada);
		if (avisar) pedirAviso(db, { usuario, administra: true }, nueva, 'invitacion');
		return nueva;
	})();
	return { id };
});
