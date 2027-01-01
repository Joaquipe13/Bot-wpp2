<script setup lang="ts">
/** Las del top del año, campeones y los perfiles: cada una tiene su permiso. */
const props = defineProps<{ activa: 'antipala' | 'pala' | 'graficos' | 'numeros' | 'campeones' | 'toperos' }>();
const { puede } = useYo();
const route = useRoute();

const pestanas = computed(() => {
	const { anio } = route.query;
	return [
		{ clave: 'antipala', titulo: 'Antipala', a: '/top', ver: puede('web:top.ver') },
		{ clave: 'pala', titulo: 'Pala', a: '/top/pala', ver: puede('web:top.ver') && puede('web:finales.ver', 'web:misfinales.ver') },
		{ clave: 'graficos', titulo: 'Gráficos', a: '/top/graficos', ver: puede('web:top.ver') },
		{ clave: 'numeros', titulo: 'Estadísticas', a: '/top/numeros', ver: puede('web:top.ver') },
		{ clave: 'campeones', titulo: 'Campeones', a: '/top/campeones', ver: puede('web:campeones.ver') },
		{ clave: 'toperos', titulo: 'Toperos', a: '/top/toperos', ver: puede('web:perfiles.ver') },
	]
		.filter((p) => p.ver)
		.map((p) => ({ titulo: p.titulo, a: { path: p.a, query: { anio } }, activa: p.clave === props.activa }));
});
</script>

<template>
	<PestanasPagina :pestanas="pestanas" />
</template>
