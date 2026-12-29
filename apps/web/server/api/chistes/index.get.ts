import { listarChistes } from '@top/core';

export default endpoint('web:chistes.ver', (_event, { db }) => listarChistes(db));
