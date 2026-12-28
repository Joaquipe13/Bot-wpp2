<script setup lang="ts">
import type { TipoEvento } from '@top/core';

definePageMeta({ permiso: 'web:calendario.ver' });

const TIPOS: Record<TipoEvento, string> = {
	cuatrimestre: 'Cuatrimestre',
	feriado: 'Feriado',
	paro: 'Paro',
	mesa: 'Mesas de examen',
	receso: 'Receso',
};

const { puede } = useYo();
const route = useRoute();
// El año está en la dirección, para que recargar no lo pierda.
const anio = computed(() => Number(route.query.anio) || new Date().getFullYear());
const { data, refresh } = await useFetch('/api/calendario', { query: { anio } });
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
		return { ...t, semanas: [...semanas.values()] };
	})
);
/** Para que la primera semana arranque en su columna si no empezó un lunes. */
const columna = (fecha: string) => ({ gridColumn: ((new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7) + 2 });
const diaMes = (fecha: string) => `${Number(fecha.slice(8))}/${Number(fecha.slice(5, 7))}`;
const vacio = () => ({ tipo: 'feriado' as TipoEvento, desde: '', hasta: '', descripcion: '' });
const nuevo = ref(vacio());
const error = ref('');
const guardando = ref(false);

async function ejecutar(accion: () => Promise<unknown>) {
	error.value = '';
	guardando.value = true;
	try {
		await accion();
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		await refresh();
		guardando.value = false;
	}
}

const crear = () =>
	ejecutar(async () => {
		await $fetch('/api/calendario', { method: 'POST', body: { ...nuevo.value, hasta: nuevo.value.hasta || nuevo.value.desde } });
		const creado = Number(nuevo.value.desde.slice(0, 4));
		nuevo.value = { ...vacio(), tipo: nuevo.value.tipo };
		await navigateTo({ query: { anio: creado } });
	});

function borrar(e: { id: number; tipo: TipoEvento; desde: string }) {
	if (!confirm(`¿Borrar ${TIPOS[e.tipo].toLowerCase()} del ${fechaCorta(e.desde)}?`)) return;
	return ejecutar(() => $fetch(`/api/calendario/${e.id}`, { method: 'DELETE' }));
}
</script>

<template>
	<section>
		<h1>Calendario {{ anio }}</h1>
		<p class="ayuda">Hay top solo dentro de un cuatrimestre. Los días de feriado, paro, mesas o receso no hay.</p>
		<div class="linea">
			<NuxtLink class="boton discreto" :to="{ query: { anio: anio - 1 } }">← {{ anio - 1 }}</NuxtLink>
			<NuxtLink class="boton discreto" :to="{ query: { anio: anio + 1 } }">{{ anio + 1 }} →</NuxtLink>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>

		<template v-for="t in torneos" :key="t.nombre">
			<h2>{{ t.nombre }}</h2>
			<div class="tabla semanas">
				<div class="semana titulos"><span>Sem.</span><span v-for="d in DIAS.slice(0, 5)" :key="d">{{ d }}</span></div>
				<div v-for="(s, i) in t.semanas" :key="i" class="semana">
					<span class="ayuda">{{ i + 1 }}</span>
					<div v-for="d in s" :key="d.fecha" class="dia" :class="d.motivo" :style="columna(d.fecha)">
						<span class="ayuda">{{ diaMes(d.fecha) }}</span>
						<strong v-if="d.motivo">{{ TIPOS[d.motivo] }}</strong>
						<span v-if="d.motivo && d.descripcion" class="ayuda">{{ d.descripcion }}</span>
						<ol v-if="d.top.length"><li v-for="(n, j) in d.top" :key="j">{{ n }}</li></ol>
						<span v-else-if="!d.motivo && d.pasado">Sin top</span>
						<details v-if="d.nota"><summary>Nota</summary>{{ d.nota }}</details>
					</div>
				</div>
			</div>
		</template>

		<h2 v-if="eventos.length">Feriados, paros y mesas</h2>
		<details v-if="eventos.length">
		<summary>Ver la lista ({{ eventos.length }})</summary>
		<ul class="lista">
			<li v-for="e in eventos" :key="e.id">
				<span>
					<strong>{{ TIPOS[e.tipo] }}</strong><template v-if="e.descripcion"> · {{ e.descripcion }}</template><br />
					<span class="ayuda">{{ fechaCorta(e.desde) }}<template v-if="e.hasta !== e.desde"> al {{ fechaCorta(e.hasta) }}</template></span>
				</span>
				<button v-if="puede('web:calendario.borrar')" class="discreto" :disabled="guardando" @click="borrar(e)">Borrar</button>
			</li>
		</ul>
		</details>
		<p v-else>Todavía no hay nada cargado en {{ anio }}.</p>

		<template v-if="puede('web:calendario.crear')">
			<h2>Agregar</h2>
			<form class="linea" @submit.prevent="crear">
				<label>Tipo
					<select v-model="nuevo.tipo"><option v-for="(nombre, t) in TIPOS" :key="t" :value="t">{{ nombre }}</option></select>
				</label>
				<label>Desde <input v-model="nuevo.desde" type="date" required /></label>
				<label>Hasta (si dura más de un día) <input v-model="nuevo.hasta" type="date" :min="nuevo.desde" :required="nuevo.tipo === 'cuatrimestre'" /></label>
				<label>Descripción (opcional) <input v-model="nuevo.descripcion" maxlength="100" /></label>
				<button :disabled="guardando">Agregar</button>
			</form>
		</template>
	</section>
</template>
