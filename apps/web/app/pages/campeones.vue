<script setup lang="ts">
definePageMeta({ permiso: 'web:campeones.ver' });
const { data } = await useFetch('/api/top/campeones');
</script>

<template>
	<section v-if="data">
		<h1>Campeones</h1>
		<div class="tablas dos">
			<div>
				<h2>Torneos</h2>
				<div class="tabla"><table>
					<thead><tr><th scope="col">Torneo</th><th scope="col">Campeón</th></tr></thead>
					<tbody><tr v-for="t in [...data.titulos].reverse()" :key="t.torneo">
						<td>{{ t.torneo }}</td>
						<td><strong v-if="t.campeones.length">{{ t.campeones.join(' y ') }}</strong><span v-else class="etiqueta pendiente">en juego</span></td>
					</tr></tbody>
				</table></div>
			</div>
			<div>
				<h2>Tabla histórica</h2>
				<div class="tabla"><table>
					<thead><tr><th scope="col">#</th><th scope="col">Nombre</th><th scope="col" class="numero">Títulos</th></tr></thead>
					<tbody><tr v-for="h in data.historica" :key="h.nombre"><td>{{ h.puesto }}</td><td>{{ h.nombre }}</td><td class="numero"><strong>{{ h.titulos }}</strong></td></tr></tbody>
				</table></div>
			</div>
		</div>
		<p class="ayuda">Un torneo termina cuando empieza el cuatrimestre siguiente, porque hasta ese día los finales cuentan. El de 2023 fue la época amateur; desde 2024 es profesional.</p>
	</section>
</template>
