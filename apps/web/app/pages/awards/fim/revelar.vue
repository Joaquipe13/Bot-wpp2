<script setup lang="ts">
import type { ResultadoFim, Revelacion } from '@top/core';

/** Del quinto al primero, de a uno. Se guarda recién al llegar al ganador: hasta ahí se puede recargar. */
definePageMeta({ permiso: 'owner' });

const { data } = await useFetch('/api/fim/revelar');
const { ocupado, error, ejecutar } = useAccion();
const estado = ref(data.value?.revelacion ?? null);
const terminado = ref(false);
const desempato = ref(false);
const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

const quedan = computed(() => (estado.value && !terminado.value ? estado.value.pasos - estado.value.puestos.length : 0));
/** El último que salió, primero. */
const puestos = computed(() => [...(estado.value?.puestos ?? [])].reverse());
const ganadores = ref<string[]>([]);
const enLista = new Intl.ListFormat('es');
const hayQueElegir = computed(() => quedan.value === 0 && estado.value?.empate === 'se-puede-resolver' && !terminado.value);

const seguir = () =>
	ejecutar(async () => {
		const { revelacion } = await $fetch<{ revelacion: (Revelacion & { id: number }) | null }>('/api/fim/revelar', { query: { paso: estado.value!.puestos.length + 1 } });
		if (!revelacion) throw new Error('Cambió algo mientras tanto.');
		estado.value = revelacion;
		if (quedan.value === 0 && revelacion.empate !== 'se-puede-resolver') await terminar(null);
	});
async function terminar(desempata: boolean | null) {
	const { filas } = await $fetch<Pick<ResultadoFim, 'filas'>>(`/api/fim/${estado.value!.id}/revelar`, { method: 'POST', body: { desempata } });
	ganadores.value = filas.filter((f) => f.puesto === 1).map((f) => f.nombre);
	// Al desempatar, uno de los primeros pasa a ser segundo.
	if (desempata) {
		const [uno, ...otros] = [...estado.value!.puestos].reverse();
		const empatados = filas.filter((f) => uno!.personas.includes(f.nombre));
		const nuevos = [...new Set(empatados.map((f) => f.puesto))].map((puesto) => ({ puesto, personas: empatados.filter((f) => f.puesto === puesto).map((f) => f.nombre), total: uno!.total }));
		estado.value = { ...estado.value!, puestos: [...nuevos, ...otros].reverse() };
		desempato.value = true;
	}
	terminado.value = true;
}
const elegir = (desempata: boolean) => ejecutar(() => terminar(desempata));
</script>

<template>
	<section class="revelar">
		<template v-if="!estado">
			<h1>Todavía no se puede revelar</h1>
			<p>Hace falta que todos los jurados puntúen a todos. <NuxtLink to="/awards/fim">Ver cómo viene</NuxtLink></p>
		</template>
		<template v-else>
			<h1>{{ estado.nombre }}</h1>
			<div aria-live="polite">
				<article v-if="terminado" class="carnet ganador">
					<p class="carnet-numero">🏆</p>
					<p>{{ ganadores.length > 1 ? 'Ganan' : 'El ganador es' }}</p>
					<p class="carnet-nombre">{{ enLista.format(ganadores) }}</p>
					<p v-if="desempato">Se definió contando también las notas que se habían sacado.</p>
					<p v-else-if="estado.empate === 'doble-criterio'">Empate en doble criterio: siguen iguales contando todas las notas.</p>
				</article>
				<article v-else-if="hayQueElegir" class="carnet ganador">
					<p class="carnet-numero">¡Hay empate!</p>
					<p class="carnet-nombre">{{ enLista.format(puestos[0]!.personas) }}</p>
					<p>Sacaron lo mismo. Contando también las notas más altas y más bajas, que se habían sacado, se puede definir.</p>
				</article>
				<p v-else-if="!puestos.length">Ya puntuaron todos. Vamos del {{ estado.pasos > 1 ? 'último al primero' : 'primero' }}, de a uno.</p>
			</div>
			<p v-if="error" class="error" role="alert">{{ error }}</p>
			<div class="linea centrada">
				<button v-if="quedan" :disabled="ocupado" @click="seguir">{{ quedan === 1 ? 'Revelar ganador' : puestos.length ? 'Revelar el que sigue' : 'Empezar' }}</button>
				<template v-else-if="hayQueElegir">
					<button :disabled="ocupado" @click="elegir(true)">Revelar ganador</button>
					<button class="discreto" :disabled="ocupado" @click="elegir(false)">Dejar el empate</button>
				</template>
				<NuxtLink v-else-if="terminado" class="boton" to="/awards/fim/historico">Ver la tabla completa</NuxtLink>
				<button v-else :disabled="ocupado" @click="ejecutar(() => terminar(null))">Terminar</button>
			</div>
			<ol v-if="puestos.length" class="podio">
				<li v-for="p in puestos" :key="p.puesto"><b>{{ p.puesto }}.º</b><span>{{ enLista.format(p.personas) }}</span><span class="numero">{{ numero.format(p.total) }}</span></li>
			</ol>
		</template>
	</section>
</template>
