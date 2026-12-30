<script setup lang="ts">
definePageMeta({ permiso: 'web:asistencias.ver' });

const { yo } = useYo();
const route = useRoute();
// Lo elegido está en la dirección, para que recargar no lo pierda.
const { data, refresh } = await useFetch('/api/asistencia/faltas', {
	query: { anio: computed(() => route.query.anio), cuatri: computed(() => route.query.cuatri), de: computed(() => route.query.de) },
});
const { data: delDia, refresh: refrescarDia } = await useFetch('/api/asistencia/dia', { query: { dia: computed(() => route.query.dia) } });
const elegirDia = (e: Event) => navigateTo({ query: { ...route.query, dia: (e.target as HTMLInputElement).value || undefined } });
</script>

<template>
	<section v-if="data">
		<h1>Faltas {{ data.anio }}</h1>
		<PestanasHorario />
		<ElegirAnio :anio="data.anio" :anios="data.anios" />
		<ElegirCuatrimestre :cuatrimestre="data.cuatrimestre" />
		<p v-if="!data.personas.length">Todavía no hay ninguna clase registrada en este cuatrimestre.</p>
		<template v-else>
			<p class="ayuda">Las horas son horas cátedra. Las clases suspendidas no cuentan. «Racha» son los días de cursada seguidos sin ir a nada.</p>
			<TablaFaltas columna="Nombre" :filas="data.personas" :yo="yo?.topero?.nombre" />
			<h2>Por materia y por día</h2>
			<nav class="linea filtros" aria-label="De quién">
				<NuxtLink v-for="p in [{ toperoId: undefined, nombre: 'Todos' }, ...data.personas]" :key="p.nombre" :to="{ query: { ...route.query, de: p.toperoId } }" :aria-current="(p.toperoId ?? null) === data.de ? 'page' : undefined">{{ p.nombre }}</NuxtLink>
			</nav>
			<TablaFaltas columna="Materia" :filas="data.materias.map((m) => ({ ...m, nombre: m.materia }))" />
			<TablaFaltas columna="Día" :filas="data.dias.map((d) => ({ ...d, nombre: DIAS[d.dia - 1]! }))" />
		</template>

		<template v-if="delDia">
			<h2>Un día</h2>
			<p class="linea"><label>Fecha <input type="date" :value="delDia.dia" :min="delDia.primero" :max="delDia.hoy" @change="elegirDia" /></label></p>
			<p v-if="delDia.sinTop">No se cursó: {{ SIN_TOP[delDia.sinTop.tipo] }}<template v-if="delDia.sinTop.descripcion"> ({{ delDia.sinTop.descripcion }})</template>.</p>
			<p v-else-if="!delDia.gente.length">Ese día nadie tenía clases.</p>
			<template v-for="g in delDia.gente" :key="g.id">
				<h3>{{ g.nombre }}</h3>
				<MarcarClases :topero-id="g.id" :fecha="delDia.dia" :clases="g.clases" :corrige="delDia.corrige" :editable="delDia.corrige" @cambio="refrescarDia(), refresh()" />
			</template>
		</template>
	</section>
</template>
