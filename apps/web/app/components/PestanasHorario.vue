<script setup lang="ts">
const { puede } = useYo();
const route = useRoute();
/** Al cambiar de pestaña se sigue mirando el mismo año y cuatrimestre. */
const pestana = (titulo: string, path: string) => ({
	titulo,
	a: { path, query: { anio: route.query.anio, cuatri: route.query.cuatri } },
	activa: route.path === path,
});
</script>

<template>
	<PestanasPagina
		:pestanas="[
			pestana('Mi horario', '/horario'),
			...(puede('web:asistencia.ver') ? [pestana('Mi asistencia', '/horario/asistencia')] : []),
			...(puede('web:horarios.ver') ? [pestana('Horarios', '/horario/todos')] : []),
			...(puede('web:asistencias.ver') ? [pestana('Faltas', '/horario/faltas')] : []),
		]"
	/>
</template>
