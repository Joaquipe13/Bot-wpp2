<script setup lang="ts">
definePageMeta({ permiso: ['web:juntadas.editar', 'web:juntadasajenas.editar'] });

const id = String((useRoute().params as { id: string }).id);
interface Puerta { titulo: string; frase: string; cambiaEn: number; qr: string; llegaron: string[] }
const puerta = ref<Puerta>();
const error = ref('');

/** Cada cuánto se fija si llegó alguien. */
const CADA_MS = 8000;
let reloj: ReturnType<typeof setTimeout> | undefined;
let pantalla: { release: () => Promise<void> } | undefined;
let cerrada = false;

async function mirar() {
	try {
		puerta.value = await $fetch<Puerta>(`/api/juntadas/${id}/puerta`, { method: 'POST' });
		error.value = '';
	} catch (e) {
		error.value = mensajeDeError(e);
	}
	// Justo cuando cambia el QR, o antes por si llegó alguien.
	if (!cerrada) reloj = setTimeout(mirar, Math.min(CADA_MS, (puerta.value?.cambiaEn ?? CADA_MS) + 200));
}
onMounted(async () => {
	await mirar();
	// Que el celular no se apague en la puerta. No todos los navegadores lo tienen.
	pantalla = await navigator.wakeLock?.request('screen').catch(() => undefined);
	if (cerrada) await pantalla?.release();
});
onBeforeUnmount(() => {
	cerrada = true;
	clearTimeout(reloj);
	void pantalla?.release();
});
</script>

<template>
	<section class="puerta">
		<p class="migas"><NuxtLink :to="`/juntadas/${id}`">{{ puerta?.titulo ?? 'Volver' }}</NuxtLink></p>
		<h1>La puerta</h1>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-else-if="!puerta" role="status">Abriendo…</p>
		<template v-if="puerta">
			<img :src="puerta.qr" alt="QR para registrar que llegaste" width="320" height="320" />
			<p>¿Sin cámara? Mandale al bot:</p>
			<p class="codigo">/llegue {{ puerta.frase }}</p>
			<p class="ayuda">El QR y la frase cambian cada tres minutos, así nadie se registra desde la casa.</p>
			<h2>Llegaron {{ puerta.llegaron.length }}</h2>
			<ol class="fichas" aria-live="polite"><li v-for="n in puerta.llegaron" :key="n">{{ n }}</li></ol>
		</template>
	</section>
</template>
