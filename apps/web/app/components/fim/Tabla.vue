<script setup lang="ts">
import type { ResultadoFim } from '@top/core';

/** La tabla final. De los jurados se dice cuántos fueron, nunca quién puso qué. */
const props = defineProps<{ resultado: ResultadoFim }>();
const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const detalle = ref(false);
const primeros = computed(() => props.resultado.filas.filter((f) => f.completo !== null));
const empate = computed(() => {
	const { empate: cual, desempata } = props.resultado;
	if (cual === 'doble-criterio') return 'Empate en doble criterio: también sacaron lo mismo contando las notas más altas y más bajas.';
	if (cual === 'sin-recorte') return 'Terminó en empate en el primer puesto.';
	if (cual !== 'se-puede-resolver') return '';
	return `Hubo empate en el primer puesto${desempata ? ' y se definió' : '. Se dejó así, aunque daba distinto'} contando las notas más altas y más bajas: ${primeros.value.map((p) => `${p.nombre}, ${numero.format(p.completo!)}`).join('; ')}.`;
});
</script>

<template>
	<p v-if="empate" class="recuadro">{{ empate }}</p>
	<div class="tabla"><table>
		<thead><tr>
			<th scope="col">#</th><th scope="col">Nombre</th>
			<template v-for="g in resultado.grupos" :key="g.id">
				<th scope="col" class="numero">{{ g.nombre }}</th>
				<template v-if="detalle"><th v-for="c in g.criterios" :key="c.id" scope="col" class="numero ayuda">{{ c.nombre }}</th></template>
			</template>
			<th scope="col" class="numero">Total</th>
		</tr></thead>
		<tbody><tr v-for="f in resultado.filas" :key="f.id" :class="{ primero: f.puesto === 1 }">
			<td>{{ f.puesto }}</td><td>{{ f.nombre }}</td>
			<template v-for="g in resultado.grupos" :key="g.id">
				<td class="numero">{{ numero.format(f.grupos[g.id]!) }}</td>
				<template v-if="detalle"><td v-for="c in g.criterios" :key="c.id" class="numero ayuda">{{ numero.format(f.criterios[c.id]!) }}</td></template>
			</template>
			<td class="numero"><strong>{{ numero.format(f.total) }}</strong></td>
		</tr></tbody>
	</table></div>
	<label class="tilde separada-arriba"><input v-model="detalle" type="checkbox" />Ver los puntos de cada criterio</label>
	<p class="ayuda">Puntuaron {{ resultado.jurados }} jurados y se podía llegar a {{ resultado.maximo }} puntos.{{ resultado.recorta ? ' En cada criterio se sacaron la nota más alta y la más baja.' : '' }}</p>
</template>
