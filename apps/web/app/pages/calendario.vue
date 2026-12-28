<script setup lang="ts">
import type { TipoEvento } from '@top/core';

definePageMeta({ permiso: 'asistencia.cargar' });

const TIPOS: Record<TipoEvento, string> = {
	cuatrimestre: 'Cuatrimestre',
	feriado: 'Feriado',
	paro: 'Paro',
	mesa: 'Mesas de examen',
	receso: 'Receso',
};

const { puede } = useYo();
const anio = useState('anio-calendario', () => new Date().getFullYear());
const { data: eventos, refresh } = await useFetch('/api/calendario', { query: { anio } });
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
		anio.value = creado;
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
			<button class="discreto" @click="anio--">← {{ anio - 1 }}</button>
			<button class="discreto" @click="anio++">{{ anio + 1 }} →</button>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>

		<ul v-if="eventos?.length" class="lista">
			<li v-for="e in eventos" :key="e.id">
				<span>
					<strong>{{ TIPOS[e.tipo] }}</strong><template v-if="e.descripcion"> · {{ e.descripcion }}</template><br />
					<span class="ayuda">{{ fechaCorta(e.desde) }}<template v-if="e.hasta !== e.desde"> al {{ fechaCorta(e.hasta) }}</template></span>
				</span>
				<button v-if="puede('calendario.gestionar')" class="discreto" :disabled="guardando" @click="borrar(e)">Borrar</button>
			</li>
		</ul>
		<p v-else>Todavía no hay nada cargado en {{ anio }}.</p>

		<template v-if="puede('calendario.gestionar')">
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
