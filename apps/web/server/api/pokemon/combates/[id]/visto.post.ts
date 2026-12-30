import { darVisto } from '@top/core';

/** Quien juega confirma; quien no, valida. */
export default endpoint(['web:pokemon.participar', 'web:pokemon.validar'], (event, { db, usuario }) => {
	darVisto(db, usuario, idPedido(event), { valida: validaPokemon(db, usuario) });
	return { ok: true };
});
