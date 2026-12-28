import { listarToperos } from '@top/core';

export default endpoint('usuarios.ver', (_event, { db }) => listarToperos(db));
