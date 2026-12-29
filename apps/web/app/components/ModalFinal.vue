<script setup lang="ts">
/** Carga un final o cambia uno que ya está. Quien solo puede con los suyos no elige de quién es. */
interface Final {
	id: number;
	toperoId: number;
	nombre: string;
	materiaId: number | null;
	nota: number | null;
	fecha: string;
	fechaEstimada: boolean;
	tieneCaptura: boolean;
}
const emit = defineEmits<{ guardado: [mensaje: string] }>();

const { yo, puede } = useYo();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();
const { data, execute } = useFetch('/api/top/finales', { immediate: false });
/** Null: es uno nuevo. */
const final = ref<Final | null>(null);
const toperoId = ref<number | null>(null);
const materiaId = ref<number | null>(null);
const nota = ref<number | ''>('');
const fecha = ref('');
const captura = ref<string | null>(null);
/** Para que el buscador de materias y la captura arranquen de cero cada vez que se abre. */
const vez = ref(0);

defineExpose({
	async abrir(existente?: Final) {
		final.value = existente ?? null;
		toperoId.value = null;
		materiaId.value = existente?.materiaId ?? null;
		nota.value = existente?.nota ?? '';
		fecha.value = existente && !existente.fechaEstimada ? existente.fecha : '';
		captura.value = null;
		error.value = '';
		vez.value++;
		modal.value?.abrir();
		await execute();
		if (!existente) fecha.value = data.value?.hoy ?? '';
	},
});

const elige = computed(() => !final.value && !!data.value?.toperos.length);
const quien = computed(() => final.value?.nombre ?? (elige.value ? data.value?.toperos.find((t) => t.id === toperoId.value)?.nombre : yo.value?.topero?.nombre));

const esMio = computed(() => !!yo.value?.topero && yo.value.topero.id === (final.value?.toperoId ?? (elige.value ? toperoId.value : yo.value.topero.id)));
const obligatoria = computed(() => esMio.value && !final.value?.tieneCaptura && !puede('web:misfinales.sincaptura'));

async function guardar() {
	// En los que vinieron del Excel puede faltar cualquiera de los tres datos.
	if (materiaId.value === null && (!final.value || final.value.materiaId !== null)) return (error.value = 'Elegí una materia de la lista.');
	const datos = { materiaId: materiaId.value, nota: nota.value === '' ? null : nota.value, fecha: fecha.value || null, captura: captura.value };
	const listo = await ejecutar(async () => {
		if (final.value) await $fetch<unknown>(`/api/top/finales/${final.value.id}`, { method: 'PUT', body: datos });
		else await $fetch('/api/top/finales', { method: 'POST', body: { ...datos, toperoId: elige.value ? toperoId.value : yo.value?.topero?.id } });
	});
	if (!listo) return;
	modal.value?.cerrar();
	const materia = data.value?.materias.find((m) => m.id === materiaId.value)?.nombre;
	emit('guardado', `Final ${materia ? `de ${materia} ` : ''}de ${quien.value} ${final.value ? 'cambiado' : 'cargado'}.`);
}
</script>

<template>
	<ModalBase ref="modal" :titulo="final ? `Cambiar un final de ${final.nombre}` : elige ? 'Cargar un final' : 'Cargar un final mío'" :error="error" :ocupado="ocupado" :listo="!!data" @guardar="guardar">
		<div class="linea">
			<label v-if="elige">Quién
				<select v-model="toperoId" required>
					<option :value="null" disabled>Elegí</option>
					<option v-for="t in data?.toperos" :key="t.id" :value="t.id">{{ t.nombre }}</option>
				</select>
			</label>
			<label>Nota <input v-model.number="nota" type="number" min="1" max="10" :required="!final || final.nota !== null" class="corto" /></label>
			<label>Día <input v-model="fecha" type="date" :required="!final?.fechaEstimada" :max="data?.hoy" /></label>
		</div>
		<p v-if="final && (final.fechaEstimada || final.nota === null)" class="ayuda">Este final vino del Excel sin todos los datos. Lo que no sepas, dejalo vacío.</p>
		<ElegirMateria v-if="data" :key="vez" v-model="materiaId" class="separada-arriba" :materias="data.materias" />
		<AdjuntarCaptura :key="`captura-${vez}`" v-model="captura" class="separada-arriba" :obligatoria="obligatoria" :reemplaza="final?.tieneCaptura" />
	</ModalBase>
</template>
