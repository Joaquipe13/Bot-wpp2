import { ErrorDeNegocio, MAXIMO_CAPTURA, puede, type Db, type QuienPide, type Usuario } from '@top/core';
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

/** Los datos de un pedido que puede traer una imagen, en base64 adentro del JSON. */
export async function leerConCaptura<T extends z.ZodRawShape>(event: H3Event, datos: T) {
	// En base64 ocupa un tercio más. Se mira antes de leer el cuerpo.
	const maximo = MAXIMO_CAPTURA * 1.4;
	if (Number(getHeader(event, 'content-length') ?? Infinity) > maximo) throw new ErrorDeNegocio('La captura es muy pesada (máximo 5 MB).', 413);
	const captura = z.string().transform((texto) => Buffer.from(texto, 'base64')).nullable().default(null);
	return z.strictObject({ ...datos, captura }).parse(await readBody(event));
}

/** Las capturas de los demás tienen su permiso: se ve más que el final. */
export const veCaptura = (db: Db, usuario: Usuario, toperoId: number): boolean =>
	toperoId === usuario.topero?.id || puede(db, usuario, 'web:finales.capturas');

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
