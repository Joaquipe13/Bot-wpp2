<script setup lang="ts">
import type { HistoricoAwards } from '@top/core';

defineProps<{ historico: HistoricoAwards }>();
type Ternados = HistoricoAwards['categorias'][number]['ternados'];
const ganaron = (t: Ternados) => t.filter((x) => x.gano);
const siguieron = (t: Ternados) => t.filter((x) => !x.gano);
/** Un grupo con nombre propio: además, quiénes son. */
const quienes = (t: Ternados[number]) => (t.miembros.length && !t.miembros.every((m) => t.nombre.includes(m.nombre)) ? t.miembros.map((m) => m.nombre).join(', ') : '');
</script>

<template>
	<h2>Ternados</h2>
	<div class="tabla ternados"><table>
		<thead><tr><th scope="col">Categoría</th><th scope="col">Ganó</th><th scope="col">También ternados</th></tr></thead>
		<tbody><tr v-for="c in historico.categorias" :key="c.id">
			<th scope="row">{{ c.categoria }}<small v-if="c.detalle" class="ayuda">{{ c.detalle }}</small></th>
			<td v-if="!c.ternados.length" colspan="2" class="ayuda">No la votó nadie.</td>
			<template v-else>
				<td><ul><li v-for="t in ganaron(c.ternados)" :key="t.id">🏆 <strong>{{ t.nombre }}</strong> <span class="ayuda">{{ t.puntos === 1 ? '1 pt' : `${t.puntos} pts` }}{{ quienes(t) ? `, ${quienes(t)}` : '' }}</span></li></ul></td>
				<td><ul><li v-for="t in siguieron(c.ternados)" :key="t.id">{{ t.nombre }} <span class="ayuda">{{ t.puntos === 1 ? '1 pt' : `${t.puntos} pts` }}{{ quienes(t) ? `, ${quienes(t)}` : '' }}</span></li></ul></td>
			</template>
		</tr></tbody>
	</table></div>

	<template v-if="historico.premios.length">
		<h2>Premios por persona</h2>
		<div class="tabla"><table>
			<thead><tr><th scope="col">Persona</th><th scope="col" class="numero">{{ historico.anio }}</th><th scope="col" class="numero">En total</th></tr></thead>
			<tbody><tr v-for="p in historico.premios" :key="p.id"><td>{{ p.nombre }}</td><td class="numero">{{ p.esteAnio }}</td><td class="numero">{{ p.total }}</td></tr></tbody>
		</table></div>
		<p class="ayuda">Si gana un grupo, el premio le cuenta a cada uno.</p>
	</template>
</template>
