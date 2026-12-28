import { estaBaneado, listarUsuarios } from '@top/core';

export default endpoint('usuarios.ver', (_event, { db, usuario }) =>
	listarUsuarios(db, usuario).map(({ jid: _jid, ...u }) => ({ ...u, baneado: estaBaneado({ ...u, jid: null }) }))
);
