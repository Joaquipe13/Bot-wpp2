<script setup lang="ts">
const { yo, puede } = useYo();
const { data: hoy } = await useFetch('/api/hoy', { immediate: puede('web:horario.ver') });

const MOTIVOS: Record<string, string> = {
	'fuera-de-cursada': 'está fuera del cuatrimestre',
	feriado: 'es feriado',
	paro: 'hay paro',
	mesa: 'hay mesas de examen',
	receso: 'hay receso',
};
</script>

<template>
	<section v-if="yo">
		<h1>Hola, {{ yo.nombre }}</h1>
		<p v-if="yo.estado === 'pendiente'">
			Tu usuario está pendiente. Cuando un admin lo apruebe vas a poder cargar tu horario.
		</p>
		<template v-else>
			<p v-if="yo.topero">Competís como <strong>{{ yo.topero.nombre }}</strong>.</p>
			<p v-else>Todavía no tenés un topero asignado. Pedíselo a un admin para competir en el top.</p>
			<template v-if="hoy && yo.topero">
				<p v-if="hoy.faltaHorario">
					Para participar del top {{ hoy.faltaHorario }} tenés que
					<NuxtLink :to="{ path: '/horario', query: { anio: hoy.faltaHorario } }">cargar tu horario</NuxtLink>.
				</p>
				<h2>Hoy, {{ fechaCorta(hoy.fecha) }}</h2>
				<p v-if="hoy.sinTop">
					No hay top: {{ MOTIVOS[hoy.sinTop.tipo] }}<template v-if="hoy.sinTop.descripcion"> ({{ hoy.sinTop.descripcion }})</template>.
				</p>
				<ul v-if="hoy.clases.length" class="lista">
					<li v-for="c in hoy.clases" :key="c.id">
						<span>{{ c.materia }}</span><span class="ayuda">{{ c.inicio }}, {{ c.modulos }} h cátedra</span>
					</li>
				</ul>
				<p v-else-if="!hoy.sinTop">No tenés clases. <NuxtLink to="/horario">Ver mi horario</NuxtLink></p>
			</template>
			<p class="ayuda">La carga de asistencia todavía no está disponible.</p>
		</template>
	</section>
</template>
