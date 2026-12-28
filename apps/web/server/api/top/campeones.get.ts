import { campeones, fechaDe } from '@top/core';

export default endpoint('top.ver', (_event, { db }) => campeones(db, fechaDe(new Date())));
