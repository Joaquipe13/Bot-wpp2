import { aniosConJuntadas, listarJuntadas, recuentoJuntadas } from '@top/core';
import { z } from 'zod';

const Pedido = z.object({ anio: z.coerce.number().int().min(2000).max(2100).optional() });

/** Las que ya pasaron y cuántas fue cada uno. Sin año, desde siempre. */
export default endpoint('web:juntadas.ver', (event, { db, usuario }) => {
	const { anio = null } = Pedido.parse(getQuery(event));
	const [desde, hasta] = anio ? [`${anio}-01-01`, `${anio}-12-31`] : ['0000-01-01', '9999-12-31'];
	return {
		anio,
		anios: aniosConJuntadas(db),
		recuento: recuentoJuntadas(db, anio),
		juntadas: listarJuntadas(db, quienPide(db, usuario), desde, hasta).filter((j) => j.pasada).reverse(),
	};
});
