import { listarChistes } from '@top/core';

export default endpoint('web:archivos.chistes', (_event, { db }) => listarChistes(db));
