import { avisosDeJuntada, buscarJuntada, carnet, cuandoEs, describirJuntada, esOrganizador, esperaDeAvisos, grupoDeAvisos, puede, puertaAbierta } from '@top/core';

export default endpoint('web:juntadas.ver', (event, { db, usuario }) => {
	const quien = quienPide(db, usuario);
	const juntada = buscarJuntada(db, quien, idPedido(event));
	const organizo = esOrganizador(juntada, usuario);
	const administra = (accion: 'editar' | 'borrar') => quienPide(db, usuario, accion).administra;
	return {
		...juntada,
		cuando: cuandoEs(juntada),
		invitados: juntada.invitados.map((i) => ({ ...i, carnet: carnet(juntada, i.id) })),
		puerta: puertaAbierta(juntada),
		puedeEditar: administra('editar') || (organizo && puede(db, usuario, 'web:juntadas.editar')),
		puedeBorrar: administra('borrar') || (organizo && juntada.llegaron === 0 && puede(db, usuario, 'web:juntadas.borrar')),
		/** Los que se mandaron al grupo, si esta persona puede mandar otro. */
		avisos:
			(organizo || administra('editar')) && puede(db, usuario, 'web:juntadas.avisar')
				? { grupo: grupoDeAvisos(db)?.nombre ?? null, lista: avisosDeJuntada(db, juntada.id), espera: esperaDeAvisos(db) }
				: null,
		/** Para mandarla cada uno desde su WhatsApp. */
		texto: `${describirJuntada(juntada)}\n🔗 ${origenDe(event)}/juntadas/${juntada.id}`,
	};
});
