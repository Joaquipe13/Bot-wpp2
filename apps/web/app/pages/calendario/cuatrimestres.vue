<script setup lang="ts">
import type { TipoEvento } from '@top/core';

definePageMeta({ permiso: 'web:calendario.ver' });

const { puede } = useYo();
const route = useRoute();
// El año está en la dirección, para que recargar no lo pierda.
const { data, refresh } = await useFetch('/api/calendario', { query: { anio: computed(() => route.query.anio) } });
const anio = computed(() => data.value?.anio ?? 0);
const eventos = computed(() => data.value?.eventos ?? []);

/** Semanas de lunes a viernes (más el sábado, si alguna vez hubo top). */
const torneos = computed(() =>
	(data.value?.torneos ?? []).map((t) => {
		const semanas = new Map<string, Array<(typeof t.dias)[number]>>();
		for (const d of t.dias) {
			const f = new Date(`${d.fecha}T00:00:00Z`);
			f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7));
			const lunes = f.toISOString().slice(0, 10);
			semanas.set(lunes, [...(semanas.get(lunes) ?? []), d]);
		}
		const { hoy } = data.value!;
		const lista = [...semanas.values()].map((dias, i) => ({ numero: i + 1, dias }));
		/** La de hoy, si se está jugando. */
		const actual = t.desde <= hoy && hoy <= t.hasta ? lista.findLastIndex((s) => s.dias[0]!.fecha <= hoy) : -1;
		return { ...t, semanas: lista, actual };
	})
);
/** Un cuatrimestre entero son veinte semanas: del que se está jugando se ven las últimas, y los demás van cerrados. */
const completos = ref(new Set<string>());
watch(anio, () => completos.value.clear());
type Torneo = (typeof torneos.value)[number];
const visibles = (t: Torneo) => (completos.value.has(t.nombre) ? t.semanas : t.actual < 0 ? [] : t.semanas.slice(Math.max(0, t.actual - 2), t.actual + 2));
const alternar = (t: Torneo) => completos.value.delete(t.nombre) || completos.value.add(t.nombre);
/** Para que la primera semana arranque en su columna si no empezó un lunes. */
const columna = (fecha: string) => ({ gridColumn: ((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7) + 2 });
const diaMes = (fecha: string) => `${Number(fecha.slice(8))}/${Number(fecha.slice(5, 7))}`;
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);

async function creado(desde: string) {
	await navigateTo({ query: { anio: Number(desde.slice(0, 4)) } });
	await refresh();
	aviso.value = 'Agregado.';
}
function borrar(e: { id: number; tipo: TipoEvento; desde: string }) {
	if (!confirm(`¿Borrar ${TIPOS_EVENTO[e.tipo].toLowerCase()} del ${fechaCorta(e.desde)}?`)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`/api/calendario/${e.id}`, { method: 'DELETE' });
		return 'Borrado.';
	});
}
</script>

<template>
	<section>
		<h1>Calendario {{ anio }}</h1>
		<PestanasCalendario />
		<p class="ayuda">Hay top solo dentro de un cuatrimestre. Los días de feriado, paro, mesas o receso no hay.</p>
		<div class="linea">
			<NuxtLink class="boton discreto" :to="{ query: { anio: anio - 1 } }">← {{ anio - 1 }}</NuxtLink>
			<NuxtLink class="boton discreto" :to="{ query: { anio: anio + 1 } }">{{ anio + 1 }} →</NuxtLink>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-if="aviso" role="status">{{ aviso }}</p>

		<template v-for="t in torneos" :key="t.nombre">
			<h2>{{ t.nombre }}</h2>
			<div v-if="visibles(t).length" class="tabla semanas">
				<div class="semana titulos"><span>Sem.</span><span v-for="d in DIAS.slice(0, 5)" :key="d">{{ d }}</span></div>
				<div v-for="s in visibles(t)" :key="s.numero" class="semana">
					<span class="ayuda numero-semana">{{ s.numero }}</span>
					<div v-for="d in s.dias" :key="d.fecha" class="dia" :class="[d.motivo, { hoy: d.fecha === data?.hoy }]" :style="columna(d.fecha)">
						<span class="ayuda fecha-dia"><span class="solo-angosto dia-semana">{{ fechaCorta(d.fecha).slice(0, 3) }}</span>{{ diaMes(d.fecha) }}</span>
						<strong v-if="d.motivo">{{ TIPOS_EVENTO[d.motivo] }}</strong>
						<span v-if="d.motivo && d.descripcion" class="ayuda">{{ d.descripcion }}</span>
						<ol v-if="d.top.length"><li v-for="(n, j) in d.top" :key="j">{{ n }}</li></ol>
						<span v-else-if="!d.motivo && d.pasado">Sin top</span>
						<details v-if="d.nota"><summary>Nota</summary>{{ d.nota }}</details>
					</div>
				</div>
			</div>
			<button v-if="visibles(t).length < t.semanas.length || completos.has(t.nombre)" class="discreto chico separada-arriba" @click="alternar(t)">{{ completos.has(t.nombre) ? 'Ver menos' : `Ver las ${t.semanas.length} semanas` }}</button>
		</template>

		<h2 v-if="eventos.length">Cuatrimestres, feriados, paros y mesas</h2>
		<details v-if="eventos.length">
			<summary>Ver la lista ({{ eventos.length }})</summary>
			<ul class="lista">
				<li v-for="e in eventos" :key="e.id">
					<span>
						<strong>{{ TIPOS_EVENTO[e.tipo] }}</strong><template v-if="e.descripcion"> · {{ e.descripcion }}</template><br />
						<span class="ayuda">{{ fechaCorta(e.desde) }}<template v-if="e.hasta !== e.desde"> al {{ fechaCorta(e.hasta) }}</template></span>
					</span>
					<button v-if="puede('web:calendario.borrar')" class="discreto" :disabled="ocupado" @click="borrar(e)">Borrar</button>
				</li>
			</ul>
		</details>
		<p v-else>Todavía no hay nada cargado en {{ anio }}.</p>

		<template v-if="puede('web:calendario.crear')">
			<h2>Agregar</h2>
			<FormEvento @guardado="creado" />
		</template>
	</section>
</template>
