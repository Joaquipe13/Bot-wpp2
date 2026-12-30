<script setup lang="ts">
import type { CategoriaVista } from '@top/core';

/** El voto secreto de una categoría. Se guarda solo cuando está completo. */
const props = defineProps<{ categoria: CategoriaVista }>();
const emit = defineEmits<{ cambio: [] }>();
const { ocupado, error, ejecutar } = useAccion();

const boleta = computed(() => props.categoria.boleta!);
const elegidos = ref<Array<number | null>>([]);
/** Si alguien de los que había votado ya no se puede votar, ese lugar queda vacío. */
const desdeElServidor = () => Array.from({ length: boleta.value.pide }, (_, i) => boleta.value.candidatos.find((c) => c.id === boleta.value.elegidos[i])?.id ?? null);
elegidos.value = desdeElServidor();
watch(() => boleta.value.elegidos.join(), () => (elegidos.value = desdeElServidor()));

const completa = computed(() => elegidos.value.every((e) => e !== null));
const guardada = computed(() => completa.value && elegidos.value.join() === boleta.value.elegidos.join());
const puntos = (i: number) => props.categoria.votos - i;
const lugar = (i: number) => (boleta.value.pide === 1 ? 'Tu voto' : `${i + 1}.º (${puntos(i) === 1 ? '1 punto' : `${puntos(i)} puntos`})`);

const votar = () =>
	completa.value &&
	ejecutar(async () => {
		await $fetch<unknown>(`/api/awards/categorias/${props.categoria.id}/voto`, { method: 'PUT', body: { elegidos: elegidos.value } });
		emit('cambio');
	});
</script>

<template>
	<article class="tarjeta boleta">
		<h3>{{ categoria.nombre }}</h3>
		<p v-if="categoria.detalle" class="ayuda">{{ categoria.detalle }}</p>
		<div class="columna">
			<label v-for="(_, i) in elegidos" :key="i">{{ lugar(i) }}
				<select v-model="elegidos[i]" :disabled="ocupado" @change="votar">
					<option :value="null" disabled>Elegí</option>
					<option v-for="c in boleta.candidatos" :key="c.id" :value="c.id" :disabled="elegidos.includes(c.id) && elegidos[i] !== c.id">{{ c.nombre }}</option>
				</select>
			</label>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-else class="etiqueta" :class="guardada ? 'activo' : 'pendiente'" role="status">{{ ocupado ? 'Guardando…' : guardada ? '✅ Guardado' : elegidos.length > 1 ? `Elegí los ${elegidos.length} para que cuente` : 'Sin votar' }}</p>
	</article>
</template>
