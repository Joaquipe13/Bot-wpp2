<script setup lang="ts">
const { path } = useRoute();
</script>

<template>
	<PestanasPagina
		:pestanas="[
			{ titulo: 'Próximas', a: '/juntadas', activa: path === '/juntadas' },
			{ titulo: 'Quién fue más', a: '/juntadas/historial', activa: path === '/juntadas/historial' },
		]"
	/>
</template>
