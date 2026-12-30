<script setup lang="ts">
definePageMeta({ permiso: 'web:pokemon.ver' });

const { yo, puede } = useYo();
const { data, refresh } = await useFetch('/api/pokemon');
/** Al terminar el último combate, el torneo pasa al histórico. */
async function refrescar() {
	const estaba = !!torneo.value;
	await refresh();
	if (estaba && !torneo.value && puede('web:historico.ver') && !borrado) await navigateTo('/historico/pokemon');
}
let borrado = false;
const { ocupado, error, aviso, ejecutar } = useAccion(refrescar);
const datos = useTemplateRef('datos');
const combate = useTemplateRef('combate');

const torneo = computed(() => data.value?.torneo ?? null);
const ruta = computed(() => `/api/pokemon/${torneo.value?.id}`);
const organiza = computed(() => puede('web:pokemon.editar'));
const anotado = computed(() => !!torneo.value?.inscriptos.some((i) => i.id === yo.value?.id));
const gente = computed(() => torneo.value?.gente?.map((g) => ({ ...g, esta: torneo.value!.inscriptos.some((i) => i.id === g.id) })) ?? []);
/** Los que pasan directo: contra ellos entra el que se suma con las llaves sorteadas. */
const lugares = computed(() => (torneo.value?.estado === 'armado' ? torneo.value.rondas[0]!.combates.filter((c) => c.directo).length : 0));
const afuera = computed(() => gente.value.filter((g) => !g.esta));
const sumar = ref<number | null>(null);
const ESTADOS = { inscripcion: 'La inscripción está abierta.', armado: 'Las llaves están sorteadas y todavía no empezó.', jugando: 'Se está jugando.', terminado: '' };

const inscribir = (usuarioId: number, esta: boolean) =>
	ejecutar(async () => {
		await $fetch<unknown>(`${ruta.value}/inscripcion`, { method: 'PUT', body: { usuarioId, esta } });
		sumar.value = null;
	});
const llaves = (cuerpo: object, pregunta?: string) => (!pregunta || confirm(pregunta)) && ejecutar(async () => void (await $fetch<unknown>(`${ruta.value}/llaves`, { method: 'POST', body: cuerpo })));
const empezar = () => llaves({ accion: 'empezar' }, '¿Empezar el torneo? Después no se puede sumar gente ni cambiar los cruces.');
const borrar = () => {
	if (!confirm(`¿Borrar ${torneo.value!.nombre}, con sus llaves y sus pruebas? No se puede deshacer.`)) return;
	borrado = true;
	return ejecutar(async () => {
		await $fetch<unknown>(ruta.value, { method: 'DELETE' });
		return 'Se borró el torneo.';
	}).finally(() => (borrado = false));
};
async function guardado(mensaje: string) {
	await refresh();
	aviso.value = mensaje;
}
</script>

<template>
	<section v-if="data">
		<h1>{{ torneo?.nombre ?? 'Pokémon' }}</h1>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-if="aviso" role="status">{{ aviso }}</p>

		<template v-if="!torneo">
			<p>No hay ningún torneo en curso. <NuxtLink v-if="puede('web:historico.ver')" to="/historico/pokemon">Ver los anteriores</NuxtLink></p>
			<button v-if="organiza" @click="datos?.abrir()">Crear un torneo</button>
		</template>
		<template v-else>
			<p>{{ fechaLarga(torneo.fecha) }}. {{ ESTADOS[torneo.estado] }}</p>
			<details v-if="torneo.reglas" class="separada"><summary>Reglas</summary><p class="texto">{{ torneo.reglas }}</p></details>
			<div class="linea">
				<template v-if="torneo.estado === 'inscripcion' && puede('web:pokemon.participar')">
					<button v-if="!anotado" :disabled="ocupado" @click="inscribir(yo!.id, true)">Anotarme</button>
					<button v-else class="discreto" :disabled="ocupado" @click="inscribir(yo!.id, false)">Bajarme</button>
				</template>
				<template v-if="organiza">
					<button v-if="torneo.estado === 'inscripcion'" :class="{ discreto: !anotado && puede('web:pokemon.participar') }" :disabled="ocupado || torneo.inscriptos.length < 2" @click="llaves({ accion: 'sortear' })">Sortear las llaves</button>
					<template v-if="torneo.estado === 'armado'">
						<button :disabled="ocupado" @click="empezar">Empezar el torneo</button>
						<button class="discreto" :disabled="ocupado" @click="llaves({ accion: 'sortear' }, '¿Sortear de nuevo? Se pierden los cruces de ahora.')">Sortear de nuevo</button>
						<button class="discreto" :disabled="ocupado" @click="llaves({ accion: 'reabrir' }, '¿Volver a abrir la inscripción? Se borran las llaves.')">Volver a la inscripción</button>
					</template>
					<button class="discreto" @click="datos?.abrir()">Datos</button>
				</template>
				<button v-if="puede('web:pokemon.borrar')" class="discreto" :disabled="ocupado" @click="borrar">Borrar</button>
			</div>

			<template v-if="torneo.rondas.length">
				<h2>Llaves</h2>
				<PokemonLlaves :cuadro="torneo" :yo="yo?.id" :organiza="organiza" :ocupado="ocupado" @elegir="combate?.abrir($event)" @cruce="(uno, otro) => llaves({ accion: 'cruce', uno, otro })" @mejor-de="(ronda, mejorDe) => llaves({ accion: 'mejor-de', ronda, mejorDe })" />
				<p v-if="torneo.estado === 'jugando'" class="ayuda">Tocá un combate para cargar el resultado, confirmarlo o subir una prueba. Termina cuando lo confirman los dos y lo valida alguien que no jugó.</p>
				<form v-if="organiza && torneo.estado === 'armado' && afuera.length" class="linea separada-arriba" @submit.prevent="sumar && inscribir(sumar, true)">
					<template v-if="lugares">
						<label>Sumar a alguien <select v-model="sumar" required><option :value="null" disabled>Elegí</option><option v-for="g in afuera" :key="g.id" :value="g.id">{{ g.nombre }}</option></select></label>
						<button class="discreto" :disabled="ocupado">Sumar</button>
						<span class="ayuda">Juega contra {{ lugares === 1 ? 'quien pasaba directo' : 'uno de los que pasaban directo' }}.</span>
					</template>
					<p v-else class="ayuda">Las llaves están completas: para sumar a alguien hay que volver a la inscripción y sortear de nuevo.</p>
				</form>
			</template>
			<template v-else>
				<h2>Anotados ({{ torneo.inscriptos.length }})</h2>
				<template v-if="torneo.gente">
					<ElegirGente titulo="Quiénes participan" :gente="gente" :ocupado="ocupado" @cambiar="inscribir" />
					<p class="ayuda">Aparecen los que tienen cuenta y el permiso «Participar».</p>
				</template>
				<p v-else-if="!torneo.inscriptos.length">Todavía no se anotó nadie.</p>
				<ul v-else class="fichas"><li v-for="i in torneo.inscriptos" :key="i.id">{{ i.nombre }}</li></ul>
			</template>
			<PokemonModalCombate ref="combate" :cuadro="torneo" :refrescar="refrescar" />
		</template>
		<PokemonModalTorneo ref="datos" :torneo="torneo" :hoy="data.hoy" @guardado="guardado" />
	</section>
</template>
