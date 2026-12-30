import { verPokemon } from '@top/core';

/** Null: no hay ningún torneo en curso. */
export default endpoint('web:pokemon.ver', (_event, { db, usuario }) => ({ torneo: verPokemon(db, { organiza: organizaPokemon(db, usuario) }), hoy: hoy() }));
