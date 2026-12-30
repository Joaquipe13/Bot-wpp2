import { fechaDe, puede, TIPOS_CATEGORIA } from '@top/core';
import type { Db, Usuario } from '@top/core';
import { z } from 'zod';

export const hoy = () => fechaDe(new Date());

const Fecha = z.string().max(10);
export const FECHAS_AWARDS = { proponerHasta: Fecha, categoriasHasta: Fecha, votarDesde: Fecha, votarHasta: Fecha, premiacion: Fecha.nullable() };
export const DATOS_CATEGORIA = { nombre: z.string().max(300), detalle: z.string().max(2000), tipo: z.enum(TIPOS_CATEGORIA), votos: z.number().int() };

export const DatosTorneo = z.strictObject({ nombre: z.string().max(300), fecha: Fecha, reglas: z.string().max(5000), tercerPuesto: z.boolean() });

export const organizaPokemon = (db: Db, usuario: Usuario) => puede(db, usuario, 'web:pokemon.editar');
export const validaPokemon = (db: Db, usuario: Usuario) => puede(db, usuario, 'web:pokemon.validar');

/** Cuál del histórico, si se pidió uno. */
export const Pedido = z.object({ cual: z.coerce.number().int().positive().optional() });
