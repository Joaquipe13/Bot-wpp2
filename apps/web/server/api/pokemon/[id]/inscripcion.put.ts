import { ErrorDeNegocio, inscribir } from '@top/core';
import { z } from 'zod';

const Datos = z.strictObject({ usuarioId: z.number().int().positive(), esta: z.boolean() });

/** Cada uno se anota solo; a los demás, quien organiza. */
export default endpoint(['web:pokemon.participar', 'web:pokemon.editar'], async (event, { db, usuario }) => {
	const { usuarioId, esta } = Datos.parse(await readBody(event));
	if (usuarioId !== usuario.id && !organizaPokemon(db, usuario)) throw new ErrorDeNegocio('Solo te podés anotar a vos.', 403);
	inscribir(db, usuario, idPedido(event), usuarioId, esta);
	return { ok: true };
});
