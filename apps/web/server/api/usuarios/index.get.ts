import { estaBaneado, listarUsuarios } from '@top/core';

export default endpoint('web:usuarios.ver', (_event, { db }) =>
	listarUsuarios(db).map(({ jid: _jid, ...u }) => ({ ...u, baneado: estaBaneado({ ...u, jid: null }) }))
);
