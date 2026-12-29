import { editarJuntada, exigir, pedirAviso } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ juntada: DatosJuntada, avisar: z.boolean() });

export default endpoint(PERMISOS_JUNTADA.editar, async (event, { db, usuario }) => {
	const { juntada, avisar } = Datos.parse(await readBody(event));
	if (avisar) exigir(db, usuario, 'web:juntadas.avisar');
	const quien = quienPide(db, usuario, 'editar');
	db.transaction(() => {
		editarJuntada(db, quien, idPedido(event), juntada);
		// Aunque se haya sacado de los organizadores, el cambio lo hizo.
		if (avisar) pedirAviso(db, { usuario, administra: true }, idPedido(event), 'cambio');
	})();
	return { ok: true };
});
