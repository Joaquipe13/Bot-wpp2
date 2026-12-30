<script setup lang="ts">
import type { FechasAwards } from '@top/core';

/** Las fechas de la edición. Sin una en curso, abre la de un año. */
const props = defineProps<{ actual: (FechasAwards & { anio: number }) | null; hoy: string }>();
const emit = defineEmits<{ guardado: [] }>();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();

const VACIAS = { proponerHasta: '', categoriasHasta: '', votarDesde: '', votarHasta: '', premiacion: '' };
const fechas = ref({ ...VACIAS });
const anio = ref(0);
const CAMPOS = {
	proponerHasta: { titulo: 'Proponer categorías, hasta el', ayuda: 'Ese día incluido, como todas las demás.' },
	categoriasHasta: { titulo: 'Votar las categorías, hasta el', ayuda: 'Empieza al día siguiente de que cierran las propuestas.' },
	votarDesde: { titulo: 'Votar a los ganadores, desde el', ayuda: 'Antes hay que aceptar las categorías y cargar las opciones.' },
	votarHasta: { titulo: 'Votar a los ganadores, hasta el', ayuda: 'Al cerrar, los votos dejan de decir de quién son y no se puede volver a abrir.' },
	premiacion: { titulo: 'Día de la premiación (opcional)', ayuda: '' },
} as const;

defineExpose({
	abrir() {
		anio.value = props.actual?.anio ?? Number(props.hoy.slice(0, 4));
		const a = props.actual;
		fechas.value = a ? { proponerHasta: a.proponerHasta, categoriasHasta: a.categoriasHasta, votarDesde: a.votarDesde, votarHasta: a.votarHasta, premiacion: a.premiacion ?? '' } : { ...VACIAS };
		error.value = '';
		modal.value?.abrir();
	},
});

async function guardar() {
	const datos = { ...fechas.value, premiacion: fechas.value.premiacion || null };
	const listo = await ejecutar(async () => {
		if (props.actual) await $fetch<unknown>('/api/awards', { method: 'PUT', body: datos });
		else await $fetch<unknown>('/api/awards', { method: 'POST', body: { ...datos, anio: anio.value } });
	});
	if (!listo) return;
	modal.value?.cerrar();
	emit('guardado');
}
</script>

<template>
	<ModalBase ref="modal" :titulo="actual ? `Fechas de los awards ${actual.anio}` : 'Abrir una edición'" :error="error" :ocupado="ocupado" @guardar="guardar">
		<div class="columna">
			<label v-if="!actual">Año <input v-model.number="anio" type="number" min="2020" max="2100" required class="corto" /></label>
			<label v-for="(c, campo) in CAMPOS" :key="campo">{{ c.titulo }}
				<input v-model="fechas[campo]" type="date" :required="campo !== 'premiacion'" />
				<small v-if="c.ayuda" class="ayuda">{{ c.ayuda }}</small>
			</label>
		</div>
	</ModalBase>
</template>
