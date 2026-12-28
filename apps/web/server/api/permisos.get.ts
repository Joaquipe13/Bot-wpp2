import { CATALOGO, listarRoles } from '@top/core';

/** Todo lo de la pantalla Permisos: qué permisos existen y cuáles tiene cada rol. */
export default endpoint('owner', (_event, { db }) => ({ catalogo: CATALOGO, roles: listarRoles(db) }));
