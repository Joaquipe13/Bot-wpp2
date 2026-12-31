import type { Db } from '../base/db';
import { fechaLegible, type Fecha } from '../base/fechas';
import { esOwner, puede, type PermisoWeb } from '../personas/permisos';
import type { Usuario } from '../personas/usuarios';
import { verAwards } from './awards';
import { fimPorRevelar, verFim } from './fim';
import { verPokemon } from './pokemon';

export interface Pendiente {
	texto: string;
	/** La página donde se resuelve y lo que dice el botón. */
	a: string;
	boton: string;
}

const cuantas = (n: number, una: string, varias: string) => (n === 1 ? una : varias.replace('#', String(n)));

/** Lo que esa persona tiene para hacer en awards, FIM y Pokémon, para mostrarlo en el inicio. */
export function pendientesDeEventos(db: Db, usuario: Usuario, hoy: Fecha): Pendiente[] {
	const puedo = (permiso: PermisoWeb) => puede(db, usuario, permiso);
	const lista: Pendiente[] = [];

	const porRevelar = esOwner(usuario) ? fimPorRevelar(db) : null;
	if (porRevelar) lista.push({ texto: `${porRevelar.nombre}: ya puntuaron todos los jurados.`, a: '/awards/fim/revelar', boton: 'Revelar ganador' });
	const fim = puedo('web:fim.ver') ? verFim(db, usuario, { organiza: false, anota: false }) : null;
	if (fim?.estado === 'puntuacion' && fim.misNotas) {
		const criterios = fim.grupos.reduce((n, g) => n + g.criterios.length, 0);
		const faltan = fim.competidores.filter((c) => Object.keys(fim.misNotas![c.id] ?? {}).length < criterios).length;
		if (faltan) lista.push({ texto: `${fim.nombre}: te ${cuantas(faltan, 'falta puntuar a una persona', 'faltan puntuar # personas')}.`, a: '/awards/fim', boton: 'Puntuar' });
	}

	const torneo = puedo('web:pokemon.ver') ? verPokemon(db, { organiza: false }) : null;
	if (torneo?.estado === 'inscripcion' && puedo('web:pokemon.participar') && !torneo.inscriptos.some((i) => i.id === usuario.id)) {
		lista.push({ texto: `${torneo.nombre}: está abierta la inscripción.`, a: '/awards/pokemon', boton: 'Anotarme' });
	}
	if (torneo?.estado === 'jugando') {
		for (const c of [...torneo.rondas.flatMap((r) => r.combates), ...(torneo.tercero ? [torneo.tercero] : [])]) {
			if (c.ganador || !c.jugador1 || !c.jugador2) continue;
			const lado = [c.jugador1.id, c.jugador2.id].indexOf(usuario.id);
			if (lado < 0) continue;
			const rival = (lado ? c.jugador1 : c.jugador2).nombre;
			if (!c.ganados) lista.push({ texto: `${torneo.nombre}: tenés que jugar contra ${rival}, al mejor de ${c.mejorDe}.`, a: '/awards/pokemon', boton: 'Ver' });
			else if (!c.confirmaron[lado]) lista.push({ texto: `${torneo.nombre}: ${rival} cargó el resultado y falta que lo confirmes.`, a: '/awards/pokemon', boton: 'Confirmar' });
		}
	}

	const awards = puedo('web:awards.ver') ? verAwards(db, usuario, { organiza: false, vota: puedo('web:awards.votar'), hoy }) : null;
	if (awards) {
		const { fase, edicion, categorias } = awards;
		const sinApoyar = categorias.filter((c) => c.miApoyo === null).length;
		const sinVotar = categorias.filter((c) => c.boleta && !c.boleta.elegidos.length).length;
		if (fase === 'propuestas' && puedo('web:awards.proponer')) lista.push({ texto: `Awards ${edicion.anio}: se pueden proponer categorías hasta el ${fechaLegible(edicion.proponerHasta)}.`, a: '/awards', boton: 'Proponer' });
		if (fase === 'categorias' && puedo('web:awards.votar') && sinApoyar) {
			lista.push({ texto: `Awards ${edicion.anio}: ${cuantas(sinApoyar, 'hay una categoría', 'hay # categorías')} sin tu voto, hasta el ${fechaLegible(edicion.categoriasHasta)}.`, a: '/awards', boton: 'Votar' });
		}
		if (sinVotar) lista.push({ texto: `Awards ${edicion.anio}: te ${cuantas(sinVotar, 'falta votar una categoría', 'faltan votar # categorías')}, hasta el ${fechaLegible(edicion.votarHasta)}.`, a: '/awards', boton: 'Votar' });
	}
	return lista;
}
