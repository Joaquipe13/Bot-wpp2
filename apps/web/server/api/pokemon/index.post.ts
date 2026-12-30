import { crearPokemon } from '@top/core';

export default endpoint('web:pokemon.editar', async (event, { db, usuario }) => ({ id: crearPokemon(db, usuario, DatosTorneo.parse(await readBody(event))) }));
