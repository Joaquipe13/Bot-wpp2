<script setup lang="ts">
import type { Combate, CuadroPokemon } from '@top/core';

/** El cuadro completo, de la primera ronda a la final. */
const props = defineProps<{ cuadro: CuadroPokemon; yo?: number; organiza?: boolean; ocupado?: boolean }>();
const emit = defineEmits<{ elegir: [id: number]; cruce: [uno: number, otro: number]; mejorDe: [ronda: number, mejorDe: number] }>();

const seMueve = computed(() => !!props.organiza && props.cuadro.estado === 'armado');
const mover = ref<number | null>(null);
/** El primero que se toca queda elegido; con el segundo, cambian de lugar. */
function tocar(id: number) {
	if (props.ocupado) return;
	if (mover.value === null) return void (mover.value = id);
	if (mover.value !== id) emit('cruce', mover.value, id);
	mover.value = null;
}
const seCambia = (combates: Combate[]) => !!props.organiza && props.cuadro.estado !== 'terminado' && combates.every((c) => !c.ganados);
const cambiar = (ronda: number, e: Event) => emit('mejorDe', ronda, Number((e.target as HTMLSelectElement).value));
const TERCERO = 0;
</script>

<template>
	<p v-if="seMueve" class="ayuda">Para cambiar un cruce, tocá a dos personas de la primera ronda.<template v-if="mover !== null"> Ahora tocá a la segunda.</template></p>
	<div class="llaves" role="region" aria-label="Llaves del torneo" tabindex="0">
		<section v-for="r in cuadro.rondas" :key="r.ronda" class="ronda">
			<header>
				<h3>{{ r.titulo }}</h3>
				<label v-if="seCambia(r.combates)" class="ayuda">Al mejor de
					<select :value="r.mejorDe" :disabled="ocupado" :aria-label="`${r.titulo}: al mejor de`" @change="cambiar(r.ronda, $event)"><option v-for="n in [1, 3, 5, 7]" :key="n" :value="n">{{ n }}</option></select>
				</label>
				<p v-else class="ayuda">Al mejor de {{ r.mejorDe }}</p>
			</header>
			<ol>
				<li v-for="c in r.combates" :key="c.id"><PokemonCombate :combate="c" :yo="yo" :se-mueve="seMueve && r.ronda === 1" :mover="mover" @elegir="emit('elegir', c.id)" @mover="tocar" /></li>
			</ol>
		</section>
	</div>
	<section v-if="cuadro.tercero" class="tercer-puesto">
		<h3>Tercer puesto</h3>
		<label v-if="seCambia([cuadro.tercero])" class="ayuda">Al mejor de
			<select :value="cuadro.tercero.mejorDe" :disabled="ocupado" aria-label="Tercer puesto: al mejor de" @change="cambiar(TERCERO, $event)"><option v-for="n in [1, 3, 5, 7]" :key="n" :value="n">{{ n }}</option></select>
		</label>
		<p v-else class="ayuda">Al mejor de {{ cuadro.tercero.mejorDe }}</p>
		<PokemonCombate :combate="cuadro.tercero" :yo="yo" @elegir="emit('elegir', cuadro.tercero.id)" />
	</section>
</template>
