<script setup lang="ts">
import type { Materia } from '@top/core';

const props = defineProps<{ materias: Materia[] }>();
const elegida = defineModel<number | null>({ required: true });
const emit = defineEmits<{ elegir: [materia: Materia] }>();

const ANIOS = [1, 2, 3, 4, 5];
const anio = ref<number | null>(null);
const texto = ref(props.materias.find((m) => m.id === elegida.value)?.nombre ?? '');
const abierta = ref(elegida.value === null);
const activa = ref(0);
const lista = ref<HTMLElement>();
const id = useId();

const opciones = computed(() =>
	filtrarMaterias(
		props.materias.filter((m) => anio.value === null || m.anio === anio.value),
		elegida.value === null ? texto.value : '' // recién abierta con una elegida: se ven todas
	)
);
watch(opciones, () => (activa.value = 0));

function escribir(e: Event) {
	texto.value = (e.target as HTMLInputElement).value;
	elegida.value = null;
	abierta.value = true;
}
function elegir(materia: Materia) {
	elegida.value = materia.id;
	texto.value = materia.nombre;
	abierta.value = false;
	emit('elegir', materia);
}
function mover(pasos: number) {
	abierta.value = true;
	activa.value = Math.min(Math.max(activa.value + pasos, 0), opciones.value.length - 1);
	nextTick(() => lista.value?.children[activa.value]?.scrollIntoView({ block: 'nearest' }));
}
/** Con la lista abierta, Enter elige; si no, manda el formulario. */
function aceptar(e: KeyboardEvent) {
	if (!abierta.value) return;
	e.preventDefault();
	const materia = opciones.value[activa.value];
	if (materia) elegir(materia);
}
</script>

<template>
	<div class="elegir-materia">
		<label :for="`${id}-texto`">Materia</label>
		<input
			:id="`${id}-texto`" :value="texto" type="text" role="combobox" autocomplete="off" placeholder="Escribí el nombre o la sigla"
			aria-autocomplete="list" :aria-expanded="abierta" :aria-controls="`${id}-lista`"
			:aria-activedescendant="abierta && opciones.length ? `${id}-${activa}` : undefined"
			@input="escribir" @focus="($event.target as HTMLInputElement).select()" @click="abierta = true"
			@keydown.down.prevent="mover(1)" @keydown.up.prevent="mover(-1)" @keydown.enter="aceptar"
		/>
		<div v-show="abierta">
			<fieldset class="segmentos">
				<legend class="oculto">Año de la materia</legend>
				<label><input v-model="anio" type="radio" :name="`${id}-anio`" :value="null" />Todas</label>
				<label v-for="a in ANIOS" :key="a"><input v-model="anio" type="radio" :name="`${id}-anio`" :value="a" />{{ a }}.º</label>
			</fieldset>
			<ul :id="`${id}-lista`" ref="lista" class="opciones-materia" role="listbox" aria-label="Materias">
				<li
					v-for="(m, i) in opciones" :id="`${id}-${i}`" :key="m.id" role="option" :aria-selected="m.id === elegida"
					:class="{ activa: i === activa }" @mousemove="activa = i" @mousedown.prevent @click="elegir(m)"
				>
					<span class="ayuda">{{ m.anio ?? '–' }}</span>
					<span>{{ m.nombre }} <small v-if="m.tipo === 'electiva'" class="ayuda">electiva</small></span>
					<span v-if="m.periodo" class="ayuda" title="Así se viene cursando">{{ PERIODO_CORTO[m.periodo] }}</span>
				</li>
			</ul>
			<p v-if="!opciones.length" class="ayuda">Ninguna materia coincide.</p>
		</div>
	</div>
</template>
