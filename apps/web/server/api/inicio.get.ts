import {
	calcularRiesgo, cicloACargar, clasesDelDia, diasSinCargar, estaVivo, fechaDe, leerEstado, listarSugerencias, listarUsuarios, motivoSinTop, pendientesDeEventos, proximasJuntadas, puede, sumarDias,
	tablaDelTorneo, topsEntre, torneoActual, toperosConHorario, type PermisoWeb,
} from '@top/core';

/** Lo que cada uno necesita ver al entrar. Lo que no puede ver viene en null. */
export default endpoint('sesion', (_event, { db, usuario }) => {
	const puedo = (permiso: PermisoWeb) => puede(db, usuario, permiso);
	const fecha = fechaDe(new Date());
	const yo = usuario.topero;

	const cursada = () => {
		const ciclo = cicloACargar(db, fecha);
		const falta = puedo('web:horario.crear') && !toperosConHorario(db, ciclo).some((t) => t.id === yo!.id);
		return {
			sinTop: motivoSinTop(db, fecha),
			/** Año cuyo horario todavía no cargó, y sin eso no participa. */
			faltaHorario: falta ? ciclo : null,
			clases: clasesDelDia(db, yo!.id, fecha),
			/** Días que todavía puede cargar y le falta marcar alguna clase. */
			sinMarcar: puedo('web:asistencia.editar') ? diasSinCargar(db, yo!.id, new Date()) : [],
		};
	};
	/** Los primeros cinco y quien mira, con el último top que hubo. */
	const top = () => {
		const torneo = torneoActual(db, fecha);
		if (!torneo) return null;
		const tabla = tablaDelTorneo(db, torneo);
		return {
			torneo: `${torneo.nombre} ${torneo.anio}`,
			enJuego: !torneo.terminado,
			hayPuntos: tabla.some((f) => f.puntos !== 0),
			filas: tabla.filter((f, i) => i < 5 || f.nombre === yo?.nombre).map(({ puesto, nombre, puntos }) => ({ puesto, nombre, puntos })),
			ultimo: topsEntre(db, sumarDias(fecha, -14), fecha).filter((t) => t.puestos.length).map((t) => ({ fecha: t.fecha, nombres: t.puestos.map((p) => p.nombre) })).at(-1) ?? null,
		};
	};
	const whatsapp = () => {
		const estado = leerEstado(db);
		if (!estaVivo(estado)) return 'El bot está apagado o no responde.';
		if (estado.conexion.estado !== 'conectada') return `El bot no está conectado a WhatsApp${estado.conexion.motivo ? `: ${estado.conexion.motivo}` : ''}.`;
		const { nivel, indice } = calcularRiesgo(db);
		return nivel === 'verde' ? null : `El riesgo de baneo está en ${nivel} (${indice} de 100).`;
	};
	return {
		fecha,
		cursada: yo && puedo('web:horario.ver') ? cursada() : null,
		top: puedo('web:top.ver') ? top() : null,
		juntadas: puedo('web:juntadas.ver') ? proximasJuntadas(db, quienPide(db, usuario)).filter((j) => j.estado !== 'suspendida').slice(0, 3) : [],
		eventos: pendientesDeEventos(db, usuario, fecha),
		paraResolver: {
			usuarios: puedo('web:usuarios.estado') ? listarUsuarios(db).filter((u) => u.estado === 'pendiente').length : 0,
			sugerencias: puedo('web:recibidas.editar') ? listarSugerencias(db).filter((s) => s.estado === 'pendiente').length : 0,
			whatsapp: puedo('web:whatsapp.ver') ? whatsapp() : null,
		},
	};
});
