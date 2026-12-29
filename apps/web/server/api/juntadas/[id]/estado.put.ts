import { cambiarEstadoJuntada, ESTADOS_JUNTADA, pedirAviso, puede } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ estado: z.enum(ESTADOS_JUNTADA), motivo: z.string().max(500).default('') });

/** Si se había avisado en el grupo, suspenderla también se avisa. */
export default endpoint(PERMISOS_JUNTADA.editar, async (event, { db, usuario }) => {
	const { estado, motivo } = Datos.parse(await readBody(event));
	const quien = quienPide(db, usuario, 'editar');
	return db.transaction(() => {
		cambiarEstadoJuntada(db, quien, idPedido(event), estado, motivo);
		const avisa = estado === 'suspendida' && puede(db, usuario, 'web:juntadas.avisar');
		return { avisada: avisa && pedirAviso(db, quien, idPedido(event), 'suspension') };
	})();
});
