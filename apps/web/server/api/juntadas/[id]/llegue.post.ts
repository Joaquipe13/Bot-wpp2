import { ErrorDeNegocio, LimiteIntentos, llegarConFrase, llegarConQr } from '@top/core';
import { z } from 'zod';

const Datos = z.union([z.strictObject({ codigo: z.string().max(100) }), z.strictObject({ frase: z.string().max(100) })]);
const intentos = new LimiteIntentos(15, 10 * 60_000);

export default endpoint('web:juntadas.responder', async (event, { db, usuario }) => {
	if (!intentos.permitir(String(usuario.id))) throw new ErrorDeNegocio('Demasiados intentos. Pedile a quien organiza que te anote.', 429);
	const datos = Datos.parse(await readBody(event));
	const quien = quienPide(db, usuario);
	const id = idPedido(event);
	const { carnet, juntada, repetida } = 'codigo' in datos ? llegarConQr(db, quien, id, datos.codigo) : llegarConFrase(db, quien, [{ id }], datos.frase);
	return { carnet, titulo: juntada.titulo, repetida };
});
