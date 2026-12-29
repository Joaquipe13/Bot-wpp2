import { listarRoles, PERMISOS } from '@top/core';

/** Todo lo de la pantalla Permisos: qué permisos existen y cuáles tiene cada rol. */
export default endpoint('owner', (_event, { db }) => ({ permisos: PERMISOS.map(({ para: _para, ...p }) => p), roles: listarRoles(db) }));
