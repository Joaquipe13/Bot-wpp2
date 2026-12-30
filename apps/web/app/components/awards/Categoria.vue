<script setup lang="ts">
import type { CategoriaVista, EstadoCategoria, FaseAwards } from '@top/core';

/** Una categoría en la lista: cómo viene la votación y, para quien organiza, si entra. */
const props = defineProps<{ categoria: CategoriaVista; fase: FaseAwards }>();
const emit = defineEmits<{ cambio: []; editar: [] }>();
const { puede } = useYo();
const { ocupado, error, ejecutar } = useAccion();

const seVota = computed(() => props.fase === 'categorias' && puede('web:awards.votar'));
const organiza = computed(() => puede('web:awards.editar') && props.fase !== 'cerrada' && !props.categoria.tieneVotos);
const faltanOpciones = computed(() => props.categoria.estado === 'aceptada' && props.categoria.tipo !== 'persona' && props.categoria.opciones.length < 2);
const ruta = computed(() => `/api/awards/categorias/${props.categoria.id}`);
const ESTADOS: Record<EstadoCategoria, string> = { propuesta: 'sin definir', aceptada: 'aceptada', rechazada: 'rechazada' };

const hacer = (sub: string, body: object) =>
	ejecutar(async () => {
		await $fetch<unknown>(ruta.value + sub, { method: 'PUT', body });
		emit('cambio');
	});
/** Tocar la que ya estaba la saca. */
const apoyar = (aFavor: boolean) => hacer('/apoyo', { aFavor: props.categoria.miApoyo === aFavor ? null : aFavor });
const definir = (estado: EstadoCategoria) => {
	const { nombre, detalle, tipo, votos, opciones } = props.categoria;
	return hacer('', { nombre, detalle, tipo, votos, estado, opciones: opciones.map((o) => ({ nombre: o.nombre, miembros: o.miembros.map((m) => m.id) })) });
};
</script>

<template>
	<li>
		<p>
			<strong>{{ categoria.nombre }}</strong>
			<span class="etiqueta" :class="categoria.estado === 'propuesta' ? 'pendiente' : categoria.estado"> · {{ ESTADOS[categoria.estado] }}</span>
		</p>
		<p v-if="categoria.detalle" class="texto">{{ categoria.detalle }}</p>
		<p class="ayuda">{{ TIPOS[categoria.tipo].titulo }} · {{ categoria.votos === 1 ? 'se vota a uno' : `se vota a ${categoria.votos}` }} · la propuso {{ categoria.propuestaPor }}</p>
		<p v-if="categoria.opciones.length" class="ayuda">Opciones: {{ categoria.opciones.map((o) => o.nombre).join(' · ') }}</p>
		<p v-if="faltanOpciones && puede('web:awards.editar')" class="etiqueta pendiente">Le faltan opciones: con menos de dos no se vota.</p>
		<p v-if="fase !== 'propuestas'"><strong>{{ categoria.aFavor }}</strong> a favor · <strong>{{ categoria.enContra }}</strong> en contra · {{ categoria.sinVotar }} sin votar</p>
		<div v-if="seVota || organiza" class="linea respuesta-juntada">
			<template v-if="seVota">
				<button type="button" class="discreto chico" :class="{ elegido: categoria.miApoyo === true }" :aria-pressed="categoria.miApoyo === true" :disabled="ocupado" :aria-label="`A favor de ${categoria.nombre}`" @click="apoyar(true)">👍 A favor</button>
				<button type="button" class="discreto chico" :class="{ elegido: categoria.miApoyo === false }" :aria-pressed="categoria.miApoyo === false" :disabled="ocupado" :aria-label="`En contra de ${categoria.nombre}`" @click="apoyar(false)">👎 En contra</button>
			</template>
			<div v-if="organiza" class="linea derecha respuesta-juntada">
				<button v-if="categoria.estado !== 'aceptada'" type="button" class="chico" :disabled="ocupado" :aria-label="`Aceptar ${categoria.nombre}`" @click="definir('aceptada')">Aceptar</button>
				<button v-if="categoria.estado !== 'rechazada'" type="button" class="discreto chico" :disabled="ocupado" :aria-label="`Rechazar ${categoria.nombre}`" @click="definir('rechazada')">Rechazar</button>
				<button type="button" class="discreto chico" :disabled="ocupado" :aria-label="`Cambiar ${categoria.nombre}`" @click="emit('editar')">{{ categoria.tipo === 'persona' ? 'Cambiar' : 'Cambiar y cargar opciones' }}</button>
			</div>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
	</li>
</template>
