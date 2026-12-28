<script setup lang="ts">
const { puede } = useYo();
const { query } = useRoute();
/** Al cambiar de pestaña se sigue mirando el mismo año y cuatrimestre. */
const periodo = { anio: query.anio, cuatri: query.cuatri };
</script>

<template>
	<div v-if="puede('web:horario.otros')" class="linea">
		<NuxtLink :to="{ path: '/horario', query: periodo }" class="boton discreto" exact-active-class="elegido">Mi horario</NuxtLink>
		<NuxtLink :to="{ path: '/horario/todos', query: periodo }" class="boton discreto" exact-active-class="elegido">Horarios</NuxtLink>
	</div>
</template>
