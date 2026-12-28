<script setup lang="ts">
const { yo } = useYo();
</script>

<template>
	<section v-if="yo">
		<h1>Hola, {{ yo.nombre }}</h1>
		<p v-if="yo.estado === 'pendiente'">
			Tu usuario está pendiente. Cuando un admin lo apruebe vas a poder cargar tu asistencia.
		</p>
		<template v-else>
			<p v-if="yo.topero">Competís como <strong>{{ yo.topero.nombre }}</strong>.</p>
			<p v-else>Todavía no tenés un topero asignado. Pedíselo a un admin para competir en el top.</p>
			<p class="ayuda">La carga de asistencia y los horarios todavía no están disponibles.</p>
		</template>
	</section>
</template>
