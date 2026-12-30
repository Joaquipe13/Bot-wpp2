import { editarPokemon } from '@top/core';

export default endpoint('web:pokemon.editar', async (event, { db, usuario }) => {
	editarPokemon(db, usuario, idPedido(event), DatosTorneo.parse(await readBody(event)));
	return { ok: true };
});
