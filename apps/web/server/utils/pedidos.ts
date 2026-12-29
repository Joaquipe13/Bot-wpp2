import { ErrorDeNegocio, puede, type Db, type QuienPide, type Usuario } from '@top/core';
import type { H3Event } from 'h3';
import { z } from 'zod';

const Id = z.coerce.number().int().positive();

/** El [id] de la dirección. */
export const idPedido = (event: H3Event): number => Id.parse(getRouterParam(event, 'id'));

type SobreAlgo = 'crear' | 'editar' | 'borrar';

/** Para cambiar o borrar una juntada: con el primero, las que organiza; con el segundo, todas. Eso lo termina de controlar @top/core. */
export const PERMISOS_JUNTADA = {
	editar: ['web:juntadas.editar', 'web:juntadasajenas.editar'],
	borrar: ['web:juntadas.borrar', 'web:juntadasajenas.borrar'],
} as const;

export const quienPide = (db: Db, usuario: Usuario, accion: 'ver' | 'editar' | 'borrar' = 'ver'): QuienPide => ({
	usuario,
	administra: puede(db, usuario, `web:juntadasajenas.${accion}`),
});

/** Con el primero, los finales propios; con el segundo, los de todos. */
export const PERMISOS_FINAL = {
	crear: ['web:misfinales.crear', 'web:finales.crear'],
	editar: ['web:misfinales.editar', 'web:finales.editar'],
	borrar: ['web:misfinales.borrar', 'web:finales.borrar'],
} as const;

/** El endpoint ya pidió uno de los dos permisos: si es el de los propios, el final tiene que ser suyo. */
export function exigirFinal(db: Db, usuario: Usuario, accion: SobreAlgo, toperoId: number): void {
	if (puede(db, usuario, `web:finales.${accion}`)) return;
	if (toperoId !== usuario.topero?.id) throw new ErrorDeNegocio('Solo podés cargar o cambiar tus finales.', 403);
}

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
