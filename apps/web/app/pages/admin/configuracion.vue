<script setup lang="ts">
definePageMeta({ permiso: 'web:configuracion.ver' });

const { puede } = useYo();
const { data } = await useFetch('/api/config');
const valores = ref<Record<string, string | number | boolean>>({ ...data.value?.valores });
const estado = ref<'' | 'guardando' | 'guardado'>('');
const error = ref('');

async function guardar() {
	error.value = '';
	estado.value = 'guardando';
	try {
		valores.value = { ...(await $fetch('/api/config', { method: 'PUT', body: valores.value })) };
		estado.value = 'guardado';
	} catch (e) {
		error.value = mensajeDeError(e);
		estado.value = '';
	}
}
</script>

<template>
	<section>
		<h1>Configuración</h1>
		<form v-if="data" class="opciones" @submit.prevent="guardar" @input="estado = ''">
			<fieldset :disabled="!puede('web:configuracion.editar') || estado === 'guardando'">
				<div v-for="(o, clave) in data.opciones" :key="clave" class="opcion">
					<label :for="clave">{{ o.titulo }}</label>
					<input v-if="o.tipo === 'booleano'" :id="clave" v-model="valores[clave]" type="checkbox" :aria-describedby="`${clave}-ayuda`" />
					<input
						v-else-if="o.tipo === 'entero'"
						:id="clave"
						v-model.number="valores[clave]"
						type="number"
						required
						:min="o.min"
						:max="o.max"
						:aria-describedby="`${clave}-ayuda`"
					/>
					<input
						v-else
						:id="clave"
						v-model="valores[clave]"
						:type="{ hora: 'time', telefono: 'tel', modulos: 'text' }[o.tipo]"
						:required="o.tipo === 'hora'"
						:aria-describedby="`${clave}-ayuda`"
					/>
					<p :id="`${clave}-ayuda`" class="ayuda">{{ o.ayuda }}</p>
				</div>
				<button v-if="puede('web:configuracion.editar')">Guardar</button>
			</fieldset>
			<p role="status">{{ estado === 'guardado' ? 'Cambios guardados.' : '' }}</p>
			<p v-if="error" class="error" role="alert">{{ error }}</p>
		</form>
	</section>
</template>
