<script setup lang="ts">
definePageMeta({ permiso: 'web:asistencia.ver' });

const { yo, puede } = useYo();
const { data, refresh } = await useFetch('/api/asistencia');
</script>

<template>
	<section v-if="data">
		<h1>Mi asistencia</h1>
		<PestanasHorario />
		<p v-if="!yo?.topero">Todavía no tenés un topero asignado. Pedíselo a un admin para cargar tu asistencia.</p>
		<template v-else>
			<p class="ayuda">Cada día se marca hasta las 20:00 del siguiente. Lo que no marques cuenta como falta.</p>
			<template v-for="d in data.dias" :key="d.fecha">
				<h2>{{ d.fecha === data.hoy ? 'Hoy' : 'Ayer' }}, {{ fechaLarga(d.fecha) }}</h2>
				<p v-if="d.sinTop">No se marca: {{ SIN_TOP[d.sinTop.tipo] }}<template v-if="d.sinTop.descripcion"> ({{ d.sinTop.descripcion }})</template>.</p>
				<p v-else-if="!d.clases.length">No tenés clases. <NuxtLink to="/horario">Ver mi horario</NuxtLink></p>
				<MarcarClases v-else :topero-id="yo.topero.id" :fecha="d.fecha" :clases="d.clases" propia :corrige="puede('web:asistencias.editar')" :editable="puede('web:asistencia.editar')" @cambio="refresh()" />
			</template>
			<h2>Mis faltas {{ data.anio }}</h2>
			<TablaFaltas v-if="data.materias.length" columna="Materia" :filas="data.materias.map((m) => ({ ...m, nombre: m.materia }))" />
			<p v-else>Todavía no hay ninguna clase registrada.</p>
		</template>
	</section>
</template>
