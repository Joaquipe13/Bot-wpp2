<script setup lang="ts">
interface Fila {
	nombre: string;
	puesto?: number;
	racha?: number;
	clases: number;
	faltadas: number;
	horasFaltadas: number;
	sinCargar: number;
	suspendidas: number;
	porcentaje: number | null;
}
/** Con puesto y racha en las filas, suma esas columnas. */
defineProps<{ columna: string; filas: Fila[]; yo?: string }>();
</script>

<template>
	<div class="tabla faltas"><table>
		<thead><tr>
			<th v-if="filas[0]?.puesto" scope="col">#</th><th scope="col">{{ columna }}</th>
			<th scope="col" class="numero" title="Horas cátedra faltadas">Horas faltadas</th><th scope="col" class="numero" title="De las horas que se dieron">%</th>
			<th scope="col" class="numero">Faltas</th><th scope="col" class="numero" title="Las que se dieron">Clases</th>
			<th scope="col" class="numero" title="Cuentan como falta porque nadie las marcó a tiempo">Sin marcar</th><th scope="col" class="numero">Suspendidas</th>
			<th v-if="filas[0]?.racha !== undefined" scope="col" class="numero" title="Días de cursada seguidos sin ir a nada">Racha</th>
		</tr></thead>
		<tbody><tr v-for="f in filas" :key="f.nombre" :class="{ primero: f.puesto === 1, yo: f.nombre === yo }">
			<td v-if="f.puesto">{{ f.puesto }}</td><td class="nombre">{{ f.nombre }}</td>
			<td class="numero"><strong>{{ f.horasFaltadas }}</strong></td><td class="numero">{{ f.porcentaje === null ? '–' : `${f.porcentaje}%` }}</td>
			<td class="numero">{{ f.faltadas }}</td><td class="numero">{{ f.clases }}</td><td class="numero">{{ f.sinCargar }}</td><td class="numero">{{ f.suspendidas }}</td>
			<td v-if="f.racha !== undefined" class="numero">{{ f.racha }}</td>
		</tr></tbody>
	</table></div>
</template>
