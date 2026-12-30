<script setup lang="ts">
import type { Combate } from '@top/core';

/** Un combate en las llaves. Se toca para ver el detalle o, mientras se arman, cada nombre para cambiarlo de lugar. */
const props = defineProps<{ combate: Combate; yo?: number; mover?: number | null; seMueve?: boolean }>();
const emit = defineEmits<{ elegir: []; mover: [id: number] }>();
const lados = computed(() => {
	const { jugador1, jugador2, ganados, ganador, directo } = props.combate;
	return [jugador1, jugador2].map((j, i) => ({
		id: j?.id ?? null,
		nombre: j?.nombre ?? (directo ? 'pasa directo' : 'a definir'),
		partidas: ganados?.[i] ?? null,
		gano: !!j && ganador === j.id && !directo,
		perdio: !!j && ganador !== null && ganador !== j.id,
	}));
});
const abierto = computed(() => !props.seMueve && !!props.combate.jugador1 && !!props.combate.jugador2);
const falta = computed(() => {
	const c = props.combate;
	if (c.ganador || !c.ganados) return '';
	return c.confirmaron.every(Boolean) ? 'Falta validar' : 'Falta confirmar';
});
const juego = computed(() => !!props.yo && lados.value.some((l) => l.id === props.yo));
</script>

<template>
	<component :is="abierto ? 'button' : 'div'" :type="abierto ? 'button' : undefined" class="combate" :class="{ mio: juego }" @click="abierto && emit('elegir')">
		<template v-for="(l, i) in lados" :key="i">
			<button v-if="seMueve && l.id" type="button" class="lado" :class="{ elegido: mover === l.id }" :aria-pressed="mover === l.id" @click="emit('mover', l.id)">{{ l.nombre }}</button>
			<span v-else class="lado" :class="{ gano: l.gano, perdio: l.perdio, nadie: !l.id }"><span class="quien">{{ l.nombre }}</span><b v-if="l.partidas !== null">{{ l.partidas }}</b><b v-else-if="l.gano">✓</b></span>
		</template>
		<small v-if="falta" class="falta">{{ falta }}</small>
	</component>
</template>
