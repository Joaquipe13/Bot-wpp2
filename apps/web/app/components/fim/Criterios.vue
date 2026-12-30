<script setup lang="ts">
import type { DatosFim, VistaFim } from '@top/core';

/** Los grupos de criterios, con sus pesos y puntajes. Se guarda todo junto. */
const props = defineProps<{ fim: VistaFim }>();
const emit = defineEmits<{ cambio: [] }>();
/** Hay algo sin guardar. */
const pendiente = defineModel<boolean>('pendiente', { required: true });
const { ocupado, error, aviso, ejecutar } = useAccion();

const criterioNuevo = () => ({ nombre: '', peso: 100, minimo: 1, maximo: 10 });
const grupoNuevo = () => ({ nombre: '', peso: 100, criterios: [criterioNuevo()] });
const desdeElServidor = (): DatosFim => ({
	nombre: props.fim.nombre,
	fecha: props.fim.fecha,
	recorteDesde: props.fim.recorteDesde,
	grupos: props.fim.grupos.length
		? props.fim.grupos.map((g) => ({ nombre: g.nombre, peso: g.peso, criterios: g.criterios.map(({ nombre, peso, minimo, maximo }) => ({ nombre, peso, minimo, maximo })) }))
		: [grupoNuevo()],
});
const datos = ref(desdeElServidor());
const guardado = ref(JSON.stringify(datos.value));
watch(datos, () => (pendiente.value = JSON.stringify(datos.value) !== guardado.value), { deep: true });

const suma = (lista: Array<{ peso: number }>) => lista.reduce((n, x) => n + (Number(x.peso) || 0), 0);
const saca = computed({ get: () => datos.value.recorteDesde !== null, set: (si) => (datos.value.recorteDesde = si ? 4 : null) });

const guardar = () =>
	ejecutar(async () => {
		await $fetch<unknown>(`/api/fim/${props.fim.id}`, { method: 'PUT', body: datos.value });
		guardado.value = JSON.stringify(datos.value);
		pendiente.value = false;
		emit('cambio');
		return 'Guardado.';
	});
</script>

<template>
	<form @submit.prevent="guardar">
		<div class="linea">
			<label>Nombre <input v-model="datos.nombre" required maxlength="80" /></label>
			<label>Día <input v-model="datos.fecha" type="date" required /></label>
		</div>

		<h2>Criterios</h2>
		<p class="ayuda">El peso de cada grupo es sobre el total, y el de cada criterio, sobre su grupo. En los dos casos tienen que sumar 100.</p>
		<fieldset v-for="(g, i) in datos.grupos" :key="i" class="panel grupo-fim">
			<legend class="oculto">Grupo {{ i + 1 }}</legend>
			<div class="linea">
				<label>Grupo <input v-model="g.nombre" required maxlength="80" placeholder="Físico" /></label>
				<label>Peso % <input v-model.number="g.peso" type="number" min="1" max="100" required class="corto" /></label>
				<button type="button" class="discreto" :aria-label="`Quitar el grupo ${g.nombre || i + 1}`" @click="datos.grupos.splice(i, 1)">Quitar grupo</button>
			</div>
			<ul class="criterios">
				<li v-for="(c, j) in g.criterios" :key="j" class="linea">
					<label>Criterio <input v-model="c.nombre" required maxlength="80" placeholder="Simetría" /></label>
					<label>Peso % <input v-model.number="c.peso" type="number" min="1" max="100" required class="corto" /></label>
					<label>Desde <input v-model.number="c.minimo" type="number" min="0" max="999" required class="corto" /></label>
					<label>Hasta <input v-model.number="c.maximo" type="number" min="1" max="1000" required class="corto" /></label>
					<button type="button" class="discreto" :aria-label="`Quitar el criterio ${c.nombre || j + 1}`" @click="g.criterios.splice(j, 1)">Quitar</button>
				</li>
			</ul>
			<div class="linea">
				<button type="button" class="discreto chico" @click="g.criterios.push(criterioNuevo())">Agregar criterio</button>
				<span class="etiqueta" :class="suma(g.criterios) === 100 ? 'activo' : 'pendiente'">Suman {{ suma(g.criterios) }}%</span>
			</div>
		</fieldset>
		<div class="linea separada-arriba">
			<button type="button" class="discreto" @click="datos.grupos.push(grupoNuevo())">Agregar grupo</button>
			<span class="etiqueta" :class="suma(datos.grupos) === 100 ? 'activo' : 'pendiente'">Los grupos suman {{ suma(datos.grupos) }}%</span>
		</div>

		<h2>Notas de las puntas</h2>
		<label class="tilde"><input v-model="saca" type="checkbox" />Sacar la nota más alta y la más baja de cada criterio</label>
		<label v-if="datos.recorteDesde !== null" class="tilde separada-arriba">Con <input v-model.number="datos.recorteDesde" type="number" min="3" max="50" required class="corto" /> jurados o más</label>

		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<div class="linea separada-arriba">
			<button :disabled="ocupado || !pendiente">Guardar</button>
			<span v-if="pendiente" class="etiqueta pendiente">Hay cambios sin guardar</span>
			<span v-else role="status">{{ aviso }}</span>
		</div>
	</form>
</template>
