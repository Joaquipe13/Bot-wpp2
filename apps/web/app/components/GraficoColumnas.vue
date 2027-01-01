<script setup lang="ts">
/** Una columna por día, o por lo que diga cada `titulo`. Sin dato, el lugar queda vacío. */
const props = defineProps<{
	titulo: string;
	/** Sin título ni corto, salen de la fecha. */
	dias: Array<{ fecha: string; valor: number | null; titulo?: string; corto?: string }>;
	/** Hasta dónde llega el eje. Sin él, hasta el más alto. */
	tope?: number;
	/** Líneas de referencia. */
	cortes?: Array<{ valor: number; titulo: string }>;
	clase?: (valor: number) => string;
}>();

const techo = computed(() => props.tope ?? Math.max(5, ...props.dias.map((d) => d.valor ?? 0)));
const alto = (v: number) => `${(v / techo.value) * 100}%`;
const marcado = ref<number | null>(null);
const dia = computed(() => (marcado.value === null ? null : props.dias[marcado.value]));
const corta = (fecha: string) => `${Number(fecha.slice(8))}/${Number(fecha.slice(5, 7))}`;
</script>

<template>
	<figure class="grafico">
		<figcaption>{{ titulo }}</figcaption>
		<p class="ayuda lectura">{{ dia ? `${dia.titulo ?? fechaCorta(dia.fecha)}: ${dia.valor?.toLocaleString('es-AR') ?? 'sin datos'}` : 'Pasá por una columna, o tocala, para ver el número' }}</p>
		<div class="columnas" @pointerleave="marcado = null">
			<span v-for="c in cortes" :key="c.valor" class="corte" :style="{ bottom: alto(c.valor) }"><small>{{ c.titulo }}</small></span>
			<div v-for="(d, i) in dias" :key="d.fecha" class="columna-dia" :class="{ marcado: marcado === i }" @pointerenter="marcado = i" @pointerdown="marcado = i">
				<i v-if="d.valor !== null" :class="clase?.(d.valor)" :style="{ height: alto(d.valor) }" />
			</div>
		</div>
		<div class="columnas-eje" aria-hidden="true"><span v-for="(d, i) in dias" :key="d.fecha">{{ d.corto ?? (i % 2 === (dias.length - 1) % 2 ? corta(d.fecha) : '') }}</span></div>
	</figure>
</template>
