import { proximasJuntadas } from '@top/core';

export default endpoint('web:juntadas.ver', (_event, { db, usuario }) => proximasJuntadas(db, quienPide(db, usuario)));
