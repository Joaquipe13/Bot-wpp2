import { listarModelos, PROVEEDORES } from '@top/core';

export default endpoint('owner', (_event, { db }) => ({ proveedores: PROVEEDORES, modelos: listarModelos(db) }));
