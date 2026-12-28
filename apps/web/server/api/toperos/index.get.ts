import { listarToperos } from '@top/core';

export default endpoint('web:usuarios.ver', (_event, { db }) => listarToperos(db));
