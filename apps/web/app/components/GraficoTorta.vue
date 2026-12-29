<script setup lang="ts">
/** Una torta con su lista al lado: el nombre, cuántos y qué parte son. Lo que está en cero no aparece. */
interface Parte {
	nombre: string;
	valor: number;
	color: string;
}
const props = defineProps<{ titulo: string; partes: Parte[]; vacio?: string }>();

const R = 50;
const total = computed(() => props.partes.reduce((suma, p) => suma + p.valor, 0));
/** Desde las doce, en el sentido del reloj. */
const punto = (vuelta: number) => `${R + R * Math.sin(vuelta * 2 * Math.PI)} ${R - R * Math.cos(vuelta * 2 * Math.PI)}`;
const porciones = computed(() => {
	let hasta = 0;
	return props.partes
		.filter((p) => p.valor > 0)
		.map((p) => {
			const desde = hasta;
			const parte = p.valor / total.value;
			hasta += parte;
			const porcentaje = Math.round(parte * 100);
			return { ...p, parte, porcentaje: porcentaje ? `${porcentaje}%` : '<1%', trazo: `M${R} ${R}L${punto(desde)}A${R} ${R} 0 ${parte > 0.5 ? 1 : 0} 1 ${punto(hasta)}Z` };
		});
});
const marcada = ref<string | null>(null);
</script>

<template>
	<figure class="grafico torta" @pointerleave="marcada = null">
		<figcaption>{{ titulo }}</figcaption>
		<p v-if="!total" class="ayuda">{{ vacio ?? 'Todavía no hay datos.' }}</p>
		<div v-else class="torta-cuerpo">
			<svg viewBox="-1 -1 102 102" aria-hidden="true">
				<circle v-if="porciones.length === 1" :cx="R" :cy="R" :r="R" :fill="porciones[0]!.color" />
				<template v-else>
					<path v-for="p in porciones" :key="p.nombre" :d="p.trazo" :fill="p.color" :class="{ apagada: marcada && marcada !== p.nombre }" @pointerenter="marcada = p.nombre" />
				</template>
			</svg>
			<ul>
				<li v-for="p in porciones" :key="p.nombre" :class="{ marcada: marcada === p.nombre }" @pointerenter="marcada = p.nombre">
					<i :style="{ background: p.color }" /><span>{{ p.nombre }}</span><span class="ayuda">{{ p.valor }}</span><b>{{ p.porcentaje }}</b>
				</li>
			</ul>
		</div>
	</figure>
</template>
