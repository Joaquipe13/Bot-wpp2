<script setup lang="ts">
/** Una lista de lo más usado. Muestra diez y el resto a pedido. */
const props = defineProps<{ columna: string; filas: Array<{ texto: string; n: number; personas: number; quien: string }>; vacio: string; sola?: boolean }>();
const DIEZ = 10;
const todas = ref(false);
const visibles = computed(() => (todas.value ? props.filas : props.filas.slice(0, DIEZ)));
</script>

<template>
	<p v-if="!filas.length">{{ vacio }}</p>
	<template v-else>
		<div class="tabla terminos"><table>
			<thead><tr>
				<th scope="col">#</th><th scope="col">{{ columna }}</th><th scope="col" class="numero">Mensajes</th>
				<template v-if="!sola"><th scope="col">Quién más</th><th scope="col" class="numero" title="Cuántas personas">Personas</th></template>
			</tr></thead>
			<tbody><tr v-for="(f, i) in visibles" :key="f.texto">
				<td>{{ i + 1 }}</td><td class="termino">{{ f.texto }}</td><td class="numero"><strong>{{ enMiles(f.n) }}</strong></td>
				<template v-if="!sola"><td>{{ f.quien }}</td><td class="numero">{{ f.personas }}</td></template>
			</tr></tbody>
		</table></div>
		<p v-if="filas.length > DIEZ"><button type="button" class="discreto chico" @click="todas = !todas">{{ todas ? 'Ver menos' : `Ver las ${filas.length}` }}</button></p>
	</template>
</template>
