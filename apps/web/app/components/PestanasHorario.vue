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
	<PestanasPagina v-if="puede('web:horario.otros')" :pestanas="[pestana('Mi horario', '/horario'), pestana('Horarios', '/horario/todos')]" />
</template>
