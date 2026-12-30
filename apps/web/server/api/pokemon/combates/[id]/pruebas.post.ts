import { agregarPrueba, ErrorDeNegocio } from '@top/core';
import { z } from 'zod';

export default endpoint(['web:pokemon.participar', 'web:pokemon.validar', 'web:pokemon.editar'], async (event, { db, usuario }) => {
	const { link, captura } = await leerConCaptura(event, { link: z.string().max(500).nullable().default(null) });
	if (!link && !captura) throw new ErrorDeNegocio('Falta el archivo o el link.');
	agregarPrueba(db, usuario, idPedido(event), captura ? { archivo: captura } : { link: link! }, { puede: validaPokemon(db, usuario) || organizaPokemon(db, usuario) });
	return { ok: true };
});
