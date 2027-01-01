import {
	actividadPorPersona, buscarUsuario, ErrorDeNegocio, faltasPorPersona, fechaDe, finalesDeTopero, inicioDelCiclo, cicloDe, listarToperos, manoAMano, perfilDeTopero, puede, rangoDe, recuentoJuntadas, registroDeAsistencia,
	type PermisoWeb, type Topero,
} from '@top/core';
import { z } from 'zod';

const Pedido = z.object({
	de: z.coerce.number().int().positive().optional(),
	/** Con quién se compara. */
	con: z.coerce.number().int().positive().optional(),
});

/** El perfil de un topero, o el de dos para compararlos. Lo que no se puede ver en su pantalla, acá tampoco. */
export default endpoint('web:perfiles.ver', (event, { db, usuario }) => {
	const { de, con } = Pedido.parse(getQuery(event));
	const hoy = fechaDe(new Date());
	const toperos = listarToperos(db);
	const buscar = (id: number) => {
		const topero = toperos.find((t) => t.id === id);
		if (!topero) throw new ErrorDeNegocio('Ese topero no existe.', 404);
		return topero;
	};
	const elegido = de ? buscar(de) : (toperos.find((t) => t.id === usuario.topero?.id) ?? toperos[0]);
	const puedo = (permiso: PermisoWeb) => puede(db, usuario, permiso);
	/** Lo propio se ve con otro permiso. */
	const puedoDe = (t: Topero, todos: PermisoWeb, propio: PermisoWeb) => puedo(todos) || (t.id === usuario.topero?.id && puedo(propio));

	const juntadas = puedo('web:juntadas.ver') ? recuentoJuntadas(db, null).filas : null;
	const faltas = puedo('web:asistencias.ver') || puedo('web:asistencia.ver') ? faltasPorPersona(registroDeAsistencia(db, inicioDelCiclo(cicloDe(hoy)), hoy)) : [];
	const chat = puedo('web:chat.ver') ? actividadPorPersona(db, rangoDe('siempre')) : null;
	const armar = (t: Topero) => {
		const persona = t.usuarioId ? buscarUsuario(db, { id: t.usuarioId }) : null;
		const suyas = chat?.find((a) => a.usuarioId === t.usuarioId);
		return {
			id: t.id,
			nombre: t.nombre,
			...perfilDeTopero(db, t, hoy),
			veTitulos: puedo('web:campeones.ver'),
			finales: puedoDe(t, 'web:finales.ver', 'web:misfinales.ver') ? finalesDeTopero(db, t.id) : null,
			juntadas: juntadas && persona ? (juntadas.find((j) => j.nombre === persona.nombre)?.fue ?? 0) : null,
			faltas: puedoDe(t, 'web:asistencias.ver', 'web:asistencia.ver') ? (faltas.find((f) => f.toperoId === t.id)?.porcentaje ?? null) : null,
			chat: suyas ? { mensajes: suyas.mensajes, stickers: suyas.stickers } : null,
		};
	};
	const otro = con && con !== elegido?.id ? buscar(con) : null;
	return {
		toperos: toperos.map(({ id, nombre }) => ({ id, nombre })),
		perfiles: [elegido, otro].filter((t) => t != null).map(armar),
		manoAMano: elegido && otro ? manoAMano(db, elegido.id, otro.id) : null,
	};
});
