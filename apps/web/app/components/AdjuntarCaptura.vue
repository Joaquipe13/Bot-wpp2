<script setup lang="ts">
/** La captura del Sysacad de un final: se elige o se pega. Si falta y hacía falta, lo dice el servidor. */
defineProps<{ obligatoria: boolean; reemplaza?: boolean }>();
const captura = defineModel<string | null>({ required: true });
const raiz = useTemplateRef('raiz');
const archivo = useTemplateRef('archivo');
const error = ref('');

async function usar(imagen?: File) {
	if (!imagen) return;
	error.value = '';
	try {
		captura.value = await achicarImagen(imagen);
	} catch {
		quitar();
		error.value = 'No pude leer esa imagen. Probá con una captura en jpg o png.';
	}
}
function quitar() {
	captura.value = null;
	if (archivo.value) archivo.value.value = '';
}
function pegar(e: ClipboardEvent) {
	const imagen = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
	if (imagen && raiz.value?.closest('dialog')?.open) void usar(imagen);
}
// En el documento: con el foco en ningún campo, lo pegado no pasa por el diálogo.
onMounted(() => document.addEventListener('paste', pegar));
onBeforeUnmount(() => document.removeEventListener('paste', pegar));
</script>

<template>
	<div ref="raiz" class="captura">
		<label>Captura del Sysacad ({{ obligatoria ? 'obligatoria' : 'opcional' }})
			<input ref="archivo" type="file" accept="image/*" @change="usar(archivo?.files?.[0])" />
		</label>
		<p class="ayuda">{{ reemplaza ? 'Ya tiene una. Si adjuntás otra, la reemplaza.' : 'Que se vean la materia, la nota y la fecha.' }} En la computadora también podés pegarla con Ctrl+V.</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<div v-if="captura" class="linea">
			<img :src="`data:image/jpeg;base64,${captura}`" alt="La captura elegida" />
			<button type="button" class="discreto" @click="quitar">Quitar la captura</button>
		</div>
	</div>
</template>
