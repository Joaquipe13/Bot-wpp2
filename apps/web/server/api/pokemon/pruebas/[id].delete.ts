import { quitarPrueba } from '@top/core';

export default endpoint(['web:pokemon.participar', 'web:pokemon.validar', 'web:pokemon.editar'], (event, { db, usuario }) => {
	quitarPrueba(db, usuario, idPedido(event), { organiza: organizaPokemon(db, usuario) });
	return { ok: true };
});
