import { avisosDeJuntada, buscarJuntada, carnet, cuandoEs, describirJuntada, esOrganizador, esperaDeAvisos, grupoDeAvisos, puede, puertaAbierta } from '@top/core';

export default endpoint('web:juntadas.ver', (event, { db, usuario }) => {
	const quien = quienPide(db, usuario);
	const juntada = buscarJuntada(db, quien, idPedido(event));
	const organizo = quien.administra || esOrganizador(juntada, usuario);
	return {
		...juntada,
		cuando: cuandoEs(juntada),
		invitados: juntada.invitados.map((i) => ({ ...i, carnet: carnet(juntada, i.id) })),
		puerta: puertaAbierta(juntada),
		/** Lo que solo le sirve a quien la puede cambiar. */
		organizo: organizo
			? {
					puedeAvisar: puede(db, usuario, 'web:juntadas.avisar'),
					grupo: grupoDeAvisos(db)?.nombre ?? null,
					avisos: avisosDeJuntada(db, juntada.id),
					espera: esperaDeAvisos(db),
				}
			: null,
		/** Para mandarla cada uno desde su WhatsApp. */
		texto: `${describirJuntada(juntada)}\n🔗 ${origenDe(event)}/juntadas/${juntada.id}`,
	};
});
