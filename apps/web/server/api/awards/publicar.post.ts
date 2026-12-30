import { publicarAwards } from '@top/core';

export default endpoint('owner', (_event, { db, usuario }) => ({ anio: publicarAwards(db, usuario, hoy()) }));
