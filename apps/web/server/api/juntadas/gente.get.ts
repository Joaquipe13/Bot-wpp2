import { genteParaJuntadas, grupoDeAvisos } from '@top/core';

/** Para armar o cambiar una: a quiénes se puede poner y en qué grupo se avisaría. */
export default endpoint(['web:juntadas.crear', ...PERMISOS_JUNTADA.editar], (_event, { db }) => ({ ...genteParaJuntadas(db), grupo: grupoDeAvisos(db)?.nombre ?? null }));
