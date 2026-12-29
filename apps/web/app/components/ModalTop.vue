<script setup lang="ts">
/** Carga o corrige el top de un día: se tocan los nombres en orden, del primero al último. */
const emit = defineEmits<{ guardado: [mensaje: string] }>();

const { puede } = useYo();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();
const fecha = ref('');
const elegidos = ref<number[]>([]);
/** Con el que ya estaba cargado, si había. */
const habia = ref(false);
const datos = ref<{ toperos: Array<{ id: number; nombre: string }>; tamanios: number[] }>({ toperos: [], tamanios: [] });

const hoy = () => new Date().toLocaleDateString('sv-SE');
const traer = () =>
	ejecutar(async () => {
		if (!fecha.value) return;
		const r = await $fetch('/api/top/dia', { query: { fecha: fecha.value } });
		datos.value = r;
		elegidos.value = r.puestos;
		habia.value = r.puestos.length > 0;
	});

defineExpose({
	abrir(dia?: string) {
		fecha.value = dia ?? hoy();
		datos.value = { toperos: [], tamanios: [] };
		elegidos.value = [];
		modal.value?.abrir();
		return traer();
	},
});

const nombre = (id: number) => datos.value.toperos.find((t) => t.id === id)?.nombre ?? '';
/** Según el día, se carga uno nuevo o se corrige el que está. */
const permitido = computed(() => puede(habia.value ? 'web:top.editar' : 'web:top.crear'));
const faltan = computed(() => datos.value.toperos.filter((t) => !elegidos.value.includes(t.id)));
const posibles = computed(() => new Intl.ListFormat('es', { type: 'disjunction' }).format(datos.value.tamanios.map(String)));

async function guardar() {
	const listo = await ejecutar(async () => {
		await $fetch('/api/top/dia', { method: 'PUT', body: { fecha: fecha.value, toperoIds: elegidos.value, corregir: habia.value } });
	});
	if (!listo) return;
	modal.value?.cerrar();
	emit('guardado', `Top del ${fechaLarga(fecha.value)} ${habia.value ? 'corregido' : 'cargado'}.`);
}
</script>

<template>
	<ModalBase ref="modal" :titulo="habia ? 'Corregir el top' : 'Cargar el top'" :error="error" :ocupado="ocupado" :listo="permitido && elegidos.length > 0" @guardar="guardar">
		<div class="linea"><label>Día <input v-model="fecha" type="date" required :max="hoy()" @change="traer" /></label></div>
		<p v-if="!permitido" role="status">{{ habia ? 'Ese día ya tiene su top y no tenés permiso para corregirlo.' : 'Ese día no tiene un top cargado y no tenés permiso para cargarlo.' }}</p>
		<p v-else class="ayuda">Tocá los nombres en orden, del primero al último. Tocá uno elegido para sacarlo.</p>
		<ol v-if="elegidos.length" class="puestos" aria-label="Elegidos">
			<li v-for="(id, i) in elegidos" :key="id">
				<button type="button" class="discreto" :disabled="!permitido" :aria-label="`Sacar a ${nombre(id)}, ${i + 1}.º`" @click="elegidos.splice(i, 1)">{{ i + 1 }}.º {{ nombre(id) }}</button>
			</li>
		</ol>
		<div v-if="permitido" class="linea separada" role="group" aria-label="Para agregar">
			<button v-for="t in faltan" :key="t.id" type="button" class="discreto" @click="elegidos.push(t.id)">{{ t.nombre }}</button>
		</div>
		<p v-if="permitido && datos.tamanios.length" class="ayuda" role="status">Elegiste {{ elegidos.length }}. Tienen que ser {{ posibles }}.</p>
	</ModalBase>
</template>
