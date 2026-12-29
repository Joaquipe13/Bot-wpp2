import { abrirPuerta, buscarJuntada } from '@top/core';
import QRCode from 'qrcode';

/** Lo que se ve ahora en la puerta. Es POST porque quien la abre queda como que llegó. */
export default endpoint(PERMISOS_JUNTADA.editar, async (event, { db, usuario }) => {
	const quien = quienPide(db, usuario, 'editar');
	const id = idPedido(event);
	const { codigo, frase, cambiaEn } = abrirPuerta(db, quien, id);
	const { titulo, invitados } = buscarJuntada(db, quien, id);
	return {
		titulo,
		frase,
		cambiaEn,
		qr: await QRCode.toDataURL(`${origenDe(event)}/juntadas/${id}/llegue?c=${codigo}`, { width: 640, margin: 2 }),
		llegaron: invitados.filter((i) => i.llegoEn !== null).map((i) => i.nombre),
	};
});
