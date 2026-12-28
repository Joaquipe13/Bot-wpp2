import { puede, type Db, type QuienPide, type Usuario } from '@top/core';
import type { H3Event } from 'h3';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();

/** El [id] de la dirección. */
export const idPedido = (event: H3Event): number => Id.parse(getRouterParam(event, 'id'));

export const quienPide = (db: Db, usuario: Usuario): QuienPide => ({ usuario, administra: puede(db, usuario, 'web:juntadas.administrar') });

/** "https://…" como la ve quien hizo el pedido, detrás del proxy. */
export const origenDe = (event: H3Event): string => getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin;

export const DatosJuntada = z.strictObject({
	titulo: z.string().max(200),
	fecha: z.string().max(10),
	hora: z.string().max(5),
	lugar: z.string().max(300),
	detalle: z.string().max(3000),
	paraTodos: z.boolean(),
	organizadores: z.array(z.number().int().positive()).max(100),
	invitados: z.array(z.number().int().positive()).max(300),
});
