<script setup lang="ts">
import type { CategoriaVista, Persona, TipoCategoria } from '@top/core';

/** Propone una categoría o, si ya está, define cómo se vota y con qué opciones. */
defineProps<{ gente: Persona[] }>();
const emit = defineEmits<{ guardado: [mensaje: string] }>();
const { puede } = useYo();
const modal = useTemplateRef('modal');
const { ocupado, error, ejecutar } = useAccion();

const categoria = ref<CategoriaVista | null>(null);
const nombre = ref('');
const detalle = ref('');
const tipo = ref<TipoCategoria>('persona');
const votos = ref(3);
const opciones = ref<Array<{ nombre: string; miembros: number[] }>>([]);
const organiza = computed(() => puede('web:awards.editar'));

defineExpose({
	abrir(existente?: CategoriaVista) {
		categoria.value = existente ?? null;
		nombre.value = existente?.nombre ?? '';
		detalle.value = existente?.detalle ?? '';
		tipo.value = existente?.tipo ?? 'persona';
		votos.value = existente?.votos ?? 3;
		opciones.value = existente?.opciones.map((o) => ({ nombre: o.nombre, miembros: o.miembros.map((m) => m.id) })) ?? [];
		error.value = '';
		modal.value?.abrir();
	},
});

const agregar = () => opciones.value.push({ nombre: '', miembros: [] });
async function guardar() {
	const datos = { nombre: nombre.value, detalle: detalle.value, tipo: tipo.value, votos: votos.value };
	const cual = categoria.value;
	const listo = await ejecutar(async () => {
		if (cual) await $fetch<unknown>(`/api/awards/categorias/${cual.id}`, { method: 'PUT', body: { ...datos, estado: cual.estado, opciones: tipo.value === 'persona' ? [] : opciones.value } });
		else await $fetch<unknown>('/api/awards/categorias', { method: 'POST', body: datos });
	});
	if (!listo) return;
	modal.value?.cerrar();
	emit('guardado', cual ? `Guardada: ${nombre.value}.` : `Propusiste ${nombre.value}.`);
}
</script>

<template>
	<ModalBase ref="modal" :titulo="categoria ? 'Cambiar la categoría' : 'Proponer una categoría'" :error="error" :ocupado="ocupado" :boton="categoria ? 'Guardar' : 'Proponer'" @guardar="guardar">
		<div class="columna ancha">
			<label>Nombre <input v-model="nombre" required maxlength="80" placeholder="Pala del año" /></label>
			<label>Detalle (opcional) <textarea v-model="detalle" maxlength="500" rows="2" /></label>
			<fieldset>
				<legend>A quién se premia</legend>
				<div class="segmentos">
					<label v-for="(t, clave) in TIPOS" :key="clave"><input v-model="tipo" type="radio" name="tipo" :value="clave" />{{ t.titulo }}</label>
				</div>
				<p class="ayuda">{{ TIPOS[tipo].detalle }}</p>
			</fieldset>
			<fieldset v-if="organiza">
				<legend>A cuántos vota cada uno</legend>
				<div class="segmentos">
					<label v-for="n in 3" :key="n"><input v-model="votos" type="radio" name="votos" :value="n" />{{ n }}</label>
				</div>
				<p class="ayuda">{{ votos === 1 ? 'El voto vale 1 punto.' : votos === 2 ? 'El primero vale 2 puntos y el segundo, 1.' : 'El primero vale 3 puntos, el segundo 2 y el tercero 1.' }}</p>
			</fieldset>
			<fieldset v-if="categoria && tipo !== 'persona'">
				<legend>Opciones</legend>
				<ul class="opciones-award">
					<li v-for="(o, i) in opciones" :key="i">
						<div class="linea">
							<label>{{ tipo === 'grupo' ? 'Nombre (opcional)' : 'Opción' }} <input v-model="o.nombre" maxlength="120" :required="tipo === 'otra'" /></label>
							<button type="button" class="discreto" :aria-label="`Quitar la opción ${i + 1}`" @click="opciones.splice(i, 1)">Quitar</button>
						</div>
						<div v-if="tipo === 'grupo'" class="pinceles" role="group" :aria-label="`Quiénes forman la opción ${i + 1}`">
							<label v-for="p in gente" :key="p.id" class="pincel"><input v-model="o.miembros" type="checkbox" :value="p.id" :disabled="o.miembros.length >= 4 && !o.miembros.includes(p.id)" />{{ p.nombre }}</label>
						</div>
					</li>
				</ul>
				<button type="button" class="discreto" @click="agregar">Agregar una opción</button>
				<p v-if="tipo === 'grupo'" class="ayuda">Si gana, el premio le cuenta a cada uno. Sin nombre, se llama como los que lo forman.</p>
			</fieldset>
		</div>
	</ModalBase>
</template>
