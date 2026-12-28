<script setup lang="ts">
import type { EstadoSugerencia } from '@top/core';

definePageMeta({ permiso: 'web:recibidas.ver' });

const FILTROS = { pendiente: 'Pendientes', aceptada: 'Aceptadas', rechazada: 'Rechazadas', todas: 'Todas' };

const { puede } = useYo();
const { data: sugerencias, refresh } = await useFetch('/api/sugerencias/recibidas');
const route = useRoute();
// En la dirección, para que recargar no lo pierda.
const filtro = computed(() => (String(route.query.ver) in FILTROS ? (route.query.ver as keyof typeof FILTROS) : 'pendiente'));
const visibles = computed(() => sugerencias.value?.filter((s) => filtro.value === 'todas' || s.estado === filtro.value) ?? []);
const cuantas = (f: string) => sugerencias.value?.filter((s) => f === 'todas' || s.estado === f).length ?? 0;

const respondiendo = ref<{ id: number; texto: string } | null>(null);
const guardando = ref(false);
const aviso = ref('');
const error = ref('');

async function responder(estado?: EstadoSugerencia) {
	const { id, texto } = respondiendo.value!;
	error.value = '';
	aviso.value = '';
	guardando.value = true;
	try {
		await $fetch(`/api/sugerencias/${id}`, { method: 'PATCH', body: { respuesta: texto, ...(estado && { estado }) } });
		aviso.value = estado ? `Sugerencia ${estado}.` : 'Respuesta guardada.';
		respondiendo.value = null;
		await refresh();
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		guardando.value = false;
	}
}
</script>

<template>
	<section>
		<h1>Sugerencias</h1>
		<PestanasSugerencias />
		<nav class="linea filtros" aria-label="Filtrar por estado">
			<NuxtLink
				v-for="(titulo, f) in FILTROS"
				:key="f"
				:to="{ path: '/sugerencias/recibidas', query: { ver: f } }"
				:aria-current="filtro === f ? 'page' : undefined"
			>
				{{ titulo }} ({{ cuantas(f) }})
			</NuxtLink>
		</nav>
		<p role="status">{{ aviso }}</p>
		<p v-if="!visibles.length">{{ filtro === 'pendiente' ? 'No hay sugerencias pendientes.' : 'No hay sugerencias.' }}</p>
		<ul v-else class="sugerencias">
			<li v-for="s in visibles" :key="s.id">
				<p class="ayuda">
					<strong>{{ s.autor ?? 'Anónima' }}</strong> · {{ diaDe(s.creadaEn) }} · <span class="etiqueta" :class="s.estado">{{ s.estado }}</span>
				</p>
				<p class="texto">{{ s.texto }}</p>
				<form v-if="respondiendo?.id === s.id" class="columna" @submit.prevent="responder()">
					<label>Respuesta (opcional si la aceptás o rechazás) <textarea v-model="respondiendo.texto" maxlength="2000" rows="3" /></label>
					<div class="linea">
						<button type="button" :disabled="guardando" @click="responder('aceptada')">Aceptar</button>
						<button type="button" class="discreto" :disabled="guardando" @click="responder('rechazada')">Rechazar</button>
						<button class="discreto" :disabled="guardando || !respondiendo.texto.trim()">Solo responder</button>
						<button type="button" class="discreto" @click="respondiendo = null">Cancelar</button>
					</div>
					<p v-if="error" class="error" role="alert">{{ error }}</p>
				</form>
				<template v-else>
					<p v-if="s.respuesta" class="texto respuesta"><strong>{{ s.respondidaPor }}:</strong> {{ s.respuesta }}</p>
					<button v-if="puede('web:recibidas.responder')" class="discreto" @click="respondiendo = { id: s.id, texto: s.respuesta ?? '' }; error = ''">
						{{ s.respondidaPor ? 'Cambiar respuesta' : 'Responder' }}
					</button>
				</template>
			</li>
		</ul>
	</section>
</template>
