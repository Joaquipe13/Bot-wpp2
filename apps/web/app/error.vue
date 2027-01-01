<script setup lang="ts">
import type { NuxtError } from '#app';

const props = defineProps<{ error: NuxtError }>();
const { yo, cargar } = useYo();
// Para que aparezca el menú también acá. Si falla, se muestra sin él.
if (yo.value === undefined) await cargar().catch(() => {});

const noExiste = computed(() => props.error.statusCode === 404);
useHead({ title: () => (noExiste.value ? 'No existe · Top Antipala' : 'Algo falló · Top Antipala') });
const volver = () => clearError({ redirect: '/' });
</script>

<template>
	<NuxtLayout>
		<section class="angosto">
			<h1>{{ noExiste ? 'Esta página no existe' : 'Algo falló' }}</h1>
			<p>{{ noExiste ? 'Puede ser que el link esté mal o que la hayan borrado.' : 'No fue por algo que hayas hecho. Probá de nuevo en un rato.' }}</p>
			<button @click="volver">Ir al inicio</button>
		</section>
	</NuxtLayout>
</template>
