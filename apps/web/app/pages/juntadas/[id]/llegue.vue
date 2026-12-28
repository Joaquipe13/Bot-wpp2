<script setup lang="ts">
import type { Carnet } from '@top/core';

definePageMeta({ permiso: 'web:juntadas.responder' });

const route = useRoute();
const id = String((route.params as { id: string }).id);
const llegada = ref<{ carnet: Carnet; titulo: string; repetida: boolean }>();
const frase = ref('');
const { ocupado, error, ejecutar } = useAccion();
/** Vino con el QR: se registra sin tocar nada. */
const codigo = String(route.query.c ?? '');
const conQr = ref(!!codigo);

const mandar = (body: { codigo: string } | { frase: string }) =>
	ejecutar(async () => {
		llegada.value = await $fetch<{ carnet: Carnet; titulo: string; repetida: boolean }>(`/api/juntadas/${id}/llegue`, { method: 'POST', body });
	});
onMounted(async () => {
	if (codigo) await mandar({ codigo });
	conQr.value = false;
});
</script>

<template>
	<section class="angosto">
		<template v-if="llegada">
			<h1>{{ llegada.repetida ? 'Ya estabas anotado' : '¡Llegaste!' }}</h1>
			<JuntadasCarnet :carnet="llegada.carnet" :titulo="llegada.titulo" />
			<p><NuxtLink :to="`/juntadas/${id}`">Ver quiénes están</NuxtLink></p>
		</template>
		<p v-else-if="conQr" role="status">Anotándote…</p>
		<template v-else>
			<h1>¿Ya llegaste?</h1>
			<p v-if="error" class="error" role="alert">{{ error }}</p>
			<form class="columna" @submit.prevent="mandar({ frase })">
				<label>La frase que se ve en la puerta <input v-model="frase" required maxlength="100" autocomplete="off" placeholder="choripán en cuotas" /></label>
				<button :disabled="ocupado">Registrarme</button>
			</form>
			<p class="ayuda">La tiene en pantalla quien organiza. También podés escanear el QR.</p>
		</template>
	</section>
</template>
