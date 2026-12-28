<script setup lang="ts">
const emit = defineEmits<{ guardado: [mensaje: string] }>();

const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();
const { data, execute } = useFetch('/api/top/finales', { immediate: false });
const toperoId = ref<number | null>(null);
const materiaId = ref<number | null>(null);
const nota = ref<number | ''>('');
const fecha = ref('');
/** Para que el buscador de materias arranque de cero cada vez que se abre. */
const vez = ref(0);

defineExpose({
	async abrir() {
		toperoId.value = null;
		materiaId.value = null;
		nota.value = '';
		error.value = '';
		vez.value++;
		modal.value?.abrir();
		await execute();
		fecha.value = data.value?.hoy ?? '';
	},
});

async function guardar() {
	if (materiaId.value === null) return (error.value = 'Elegí una materia de la lista.');
	const listo = await ejecutar(async () => {
		await $fetch('/api/top/finales', { method: 'POST', body: { toperoId: toperoId.value, materiaId: materiaId.value, nota: nota.value, fecha: fecha.value } });
	});
	if (!listo) return;
	modal.value?.cerrar();
	const quien = data.value?.toperos.find((t) => t.id === toperoId.value)?.nombre;
	emit('guardado', `Final de ${data.value?.materias.find((m) => m.id === materiaId.value)?.nombre} de ${quien} cargado.`);
}
</script>

<template>
	<ModalBase ref="modal" titulo="Cargar un final" :error="error" :ocupado="ocupado" :listo="!!data" @guardar="guardar">
		<div class="linea">
			<label>Quién
				<select v-model="toperoId" required>
					<option :value="null" disabled>Elegí</option>
					<option v-for="t in data?.toperos" :key="t.id" :value="t.id">{{ t.nombre }}</option>
				</select>
			</label>
			<label>Nota <input v-model.number="nota" type="number" min="1" max="10" required class="corto" /></label>
			<label>Día <input v-model="fecha" type="date" required :max="data?.hoy" /></label>
		</div>
		<ElegirMateria v-if="data" :key="vez" v-model="materiaId" class="separada-arriba" :materias="data.materias" />
	</ModalBase>
</template>
