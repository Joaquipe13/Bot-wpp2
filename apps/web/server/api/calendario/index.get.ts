import { listarEventos } from '@top/core';
import { z } from 'zod';

const Anio = z.coerce.number().int().min(2000).max(2100);

export default endpoint('asistencia.cargar', (event, { db }) => listarEventos(db, Anio.parse(getQuery(event).anio)));
