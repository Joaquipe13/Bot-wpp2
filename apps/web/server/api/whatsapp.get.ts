import { calcularRiesgo, esperaDeAvisos, estaVivo, grupoDeAvisos, historialDeWhatsapp, leerConfig, leerEstado, ultimosAvisos } from '@top/core';

export default endpoint('web:whatsapp.ver', (_event, { db }) => {
	const estado = leerEstado(db);
	const { mensajesPorMinuto, mensajesPorHora, mensajesPorDia, avisosPorDia } = leerConfig(db);
	return {
		...estado,
		vivo: estaVivo(estado),
		riesgo: calcularRiesgo(db),
		historial: historialDeWhatsapp(db, 14),
		limites: { mensajesPorMinuto, mensajesPorHora, mensajesPorDia, avisosPorDia },
		grupo: grupoDeAvisos(db),
		espera: esperaDeAvisos(db),
		avisos: ultimosAvisos(db, 10),
	};
});
