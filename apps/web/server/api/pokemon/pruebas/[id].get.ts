import { archivoDePrueba } from '@top/core';

export default endpoint(['web:pokemon.ver', 'web:historico.ver'], (event, { db }) => enviarAdjunto(event, db, archivoDePrueba(db, idPedido(event))));
