<script setup lang="ts">
definePageMeta({ permiso: 'web:configuracion.ver' });

const { puede } = useYo();
const { data } = await useFetch('/api/config');
const valores = ref<Record<string, string | number | boolean>>({ ...data.value?.valores });
const { ocupado, error, aviso, ejecutar } = useAccion();
const secciones = computed(() =>
	Object.entries(data.value?.secciones ?? {}).map(([clave, titulo]) => ({
		clave,
		titulo,
		opciones: Object.entries(data.value!.opciones).filter(([, o]) => o.seccion === clave),
	}))
);

const guardar = () =>
	ejecutar(async () => {
		valores.value = { ...(await $fetch('/api/config', { method: 'PUT', body: valores.value })) };
		return 'Cambios guardados.';
	});
</script>

<template>
	<section>
		<h1>Configuración</h1>
		<form v-if="data" class="opciones" @submit.prevent="guardar" @input="aviso = ''">
			<fieldset v-for="s in secciones" :key="s.clave" :disabled="!puede('web:configuracion.editar') || ocupado">
				<legend><h2>{{ s.titulo }}</h2></legend>
				<div v-for="[clave, o] in s.opciones" :key="clave" class="opcion" :class="{ larga: o.tipo === 'modulos' }">
					<label :for="clave">{{ o.titulo }}</label>
					<input v-if="o.tipo === 'booleano'" :id="clave" v-model="valores[clave]" type="checkbox" :aria-describedby="`${clave}-ayuda`" />
					<input
						v-else-if="o.tipo === 'entero'"
						:id="clave" v-model.number="valores[clave]" type="number" required :min="o.min" :max="o.max" :aria-describedby="`${clave}-ayuda`"
					/>
					<textarea v-else-if="o.tipo === 'modulos'" :id="clave" v-model="(valores[clave] as string)" rows="4" required :aria-describedby="`${clave}-ayuda`" />
					<select v-else-if="o.tipo === 'grupo'" :id="clave" v-model="valores[clave]" :aria-describedby="`${clave}-ayuda`">
						<option value="">{{ data.grupoActual && !valores[clave] ? `El que más usa el bot (${data.grupoActual})` : 'El que más usa el bot' }}</option>
						<option v-for="g in data.grupos" :key="g.jid" :value="g.jid">{{ g.nombre }}</option>
					</select>
					<input
						v-else
						:id="clave" v-model="valores[clave]" :type="o.tipo === 'hora' ? 'time' : 'tel'" :required="o.tipo === 'hora'" :aria-describedby="`${clave}-ayuda`"
					/>
					<p :id="`${clave}-ayuda`" class="ayuda">{{ o.ayuda }}</p>
				</div>
			</fieldset>
			<p v-if="error" class="error" role="alert">{{ error }}</p>
			<p role="status">{{ aviso }}</p>
			<button v-if="puede('web:configuracion.editar')" :disabled="ocupado">Guardar</button>
		</form>
	</section>
</template>
