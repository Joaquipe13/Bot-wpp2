<script setup lang="ts">
const { path } = useRoute();
</script>

<template>
	<PestanasPagina
		:pestanas="[
			{ titulo: 'Mes', a: '/calendario', activa: path === '/calendario' },
			{ titulo: 'Tops por semana', a: '/calendario/cuatrimestres', activa: path === '/calendario/cuatrimestres' },
		]"
	/>
</template>
