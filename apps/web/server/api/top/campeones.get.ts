import { campeones, fechaDe } from '@top/core';

export default endpoint('web:campeones.ver', (_event, { db }) => campeones(db, fechaDe(new Date())));
