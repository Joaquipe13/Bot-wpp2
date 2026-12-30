import { borrarPokemon } from '@top/core';

export default endpoint('web:pokemon.borrar', (event, { db, usuario }) => {
	borrarPokemon(db, usuario, idPedido(event));
	return { ok: true };
});
