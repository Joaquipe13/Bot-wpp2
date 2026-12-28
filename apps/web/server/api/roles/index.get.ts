import { rolesAsignables } from '@top/core';

export default endpoint('web:usuarios.roles', (_event, { db, usuario }) => rolesAsignables(db, usuario));
