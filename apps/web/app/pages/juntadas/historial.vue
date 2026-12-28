<script setup lang="ts">
definePageMeta({ permiso: 'web:juntadas.ver' });

const { yo } = useYo();
const route = useRoute();
const { data } = await useFetch('/api/juntadas/historial', { key: 'juntadas-historial', query: { anio: computed(() => route.query.anio) } });
</script>

<template>
	<section v-if="data">
		<h1>Juntadas</h1>
		<JuntadasPestanas />
		<ElegirAnio v-if="data.anios.length" :anio="data.anio" :anios="data.anios" siempre />
		<p v-if="!data.recuento.filas.length">Todavía no hay ninguna juntada con gente registrada.</p>
		<template v-else>
			<p class="ayuda">{{ data.recuento.juntadas === 1 ? 'Una juntada hecha.' : `${data.recuento.juntadas} juntadas hechas.` }} Cuentan las que tienen al menos una llegada registrada.</p>
			<div class="tabla"><table>
				<thead><tr>
					<th scope="col">#</th><th scope="col">Nombre</th><th scope="col" class="numero">Fue</th><th scope="col" class="numero">Organizó</th>
					<th scope="col" class="numero" title="Dijo que iba y no apareció">Plantó</th><th scope="col" class="numero" title="Fue sin haber dicho que iba">Sorpresas</th>
					<th scope="col" class="numero" title="De las veces que dijo que iba, en cuántas apareció">Palabra</th>
				</tr></thead>
				<tbody><tr v-for="f in data.recuento.filas" :key="f.nombre" :class="{ primero: f.puesto === 1, yo: f.nombre === yo?.nombre }">
					<td>{{ f.puesto }}</td><td>{{ f.nombre }}</td><td class="numero"><strong>{{ f.fue }}</strong></td><td class="numero">{{ f.organizo }}</td>
					<td class="numero">{{ f.falto }}</td><td class="numero">{{ f.sorpresas }}</td><td class="numero">{{ f.palabra === null ? '–' : `${f.palabra}%` }}</td>
				</tr></tbody>
			</table></div>
			<p class="ayuda">«Plantó» son las veces que dijo que iba y no apareció. «Palabra», en cuántas de las que dijo que iba cumplió.</p>
		</template>
		<template v-if="data.juntadas.length">
			<h2>Las que pasaron</h2>
			<div class="tarjetas"><JuntadasTarjeta v-for="j in data.juntadas" :key="j.id" :juntada="j" /></div>
		</template>
	</section>
</template>
