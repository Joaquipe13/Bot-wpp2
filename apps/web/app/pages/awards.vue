<script setup lang="ts">
definePageMeta({ permiso: 'web:awards.ver' });

const { puede } = useYo();
const { data, refresh } = await useFetch('/api/awards');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);
const fechas = useTemplateRef('fechas');
const modal = useTemplateRef('modal');

const awards = computed(() => data.value?.awards ?? null);
const edicion = computed(() => awards.value?.edicion);
const boletas = computed(() => awards.value?.categorias.filter((c) => c.boleta) ?? []);
const faltan = computed(() => boletas.value.filter((c) => !c.boleta!.elegidos.length).length);
const puedeProponer = computed(() => (awards.value?.fase === 'propuestas' && puede('web:awards.proponer')) || (puede('web:awards.editar') && !!awards.value && awards.value.fase !== 'cerrada'));

const ahora = computed(() => {
	const e = edicion.value;
	if (!e) return '';
	return {
		propuestas: `Se proponen categorías hasta el ${fechaLarga(e.proponerHasta)}. Después se votan.`,
		categorias: `Se votan las categorías hasta el ${fechaLarga(e.categoriasHasta)}.`,
		preparacion: `Ya se votaron las categorías. A los ganadores se los vota desde el ${fechaLarga(e.votarDesde)}.`,
		votacion: `Se vota a los ganadores hasta el ${fechaLarga(e.votarHasta)}.`,
		cerrada: `La votación cerró${e.votaron === null ? '' : ` y votaron ${e.votaron}`}. Los resultados son secretos${e.premiacion ? ` hasta la premiación, el ${fechaLarga(e.premiacion)}` : ' hasta la premiación'}.`,
		publicada: '',
	}[awards.value!.fase];
});

const publicar = () => {
	const antes = edicion.value!.premiacion && data.value!.hoy < edicion.value!.premiacion ? 'La premiación todavía no fue. ' : '';
	if (!confirm(`${antes}¿Publicar los resultados ${edicion.value!.anio}? Los van a ver todos los que entran al histórico.`)) return;
	return ejecutar(async () => {
		const { anio } = await $fetch<{ anio: number }>('/api/awards/publicar', { method: 'POST' });
		await navigateTo({ path: '/historico', query: { cual: anio } });
	});
};
const borrar = () => {
	if (!confirm(`¿Borrar los awards ${edicion.value!.anio}, con sus categorías y todos los votos? No se puede deshacer.`)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`/api/awards/${edicion.value!.id}`, { method: 'DELETE' });
		return 'Se borró la edición.';
	});
};
async function guardado(mensaje: string) {
	await refresh();
	aviso.value = mensaje;
}
</script>

<template>
	<section v-if="data">
		<div class="linea titulo">
			<h1>Awards {{ edicion?.anio }}</h1>
			<button v-if="puedeProponer" class="derecha" @click="modal?.abrir()">Proponer una categoría</button>
		</div>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-if="aviso" role="status">{{ aviso }}</p>

		<template v-if="!awards">
			<p>No hay ninguna edición en curso. <NuxtLink v-if="puede('web:historico.ver')" to="/historico">Ver las anteriores</NuxtLink></p>
			<button v-if="puede('web:awards.editar')" @click="fechas?.abrir()">Abrir una edición</button>
		</template>
		<template v-else>
			<p>{{ ahora }}</p>
			<div class="linea">
				<button v-if="puede('web:awards.editar')" class="discreto" @click="fechas?.abrir()">Fechas</button>
				<button v-if="awards.fase === 'cerrada' && puede('owner')" :disabled="ocupado" @click="publicar">Publicar resultados</button>
				<button v-if="puede('web:awards.borrar')" class="discreto" :disabled="ocupado" @click="borrar">Borrar</button>
			</div>

			<template v-if="awards.fase === 'votacion'">
				<h2>Tu voto</h2>
				<p v-if="!puede('web:awards.votar')">No tenés permiso para votar.</p>
				<p v-else-if="!boletas.length">Todavía no hay categorías para votar.</p>
				<template v-else>
					<p>{{ faltan ? (faltan === 1 ? 'Te falta una categoría.' : `Te faltan ${faltan} categorías.`) : 'Votaste en todas.' }} <span class="ayuda">Es secreto y se guarda solo. Lo podés cambiar hasta que cierre.</span></p>
					<div class="tarjetas"><AwardsBoleta v-for="c in boletas" :key="c.id" :categoria="c" @cambio="refresh()" /></div>
				</template>
				<p class="separada-arriba">Votaron en todas {{ awards.votaron }} de {{ awards.votantes }}.<template v-if="awards.faltan?.length"> Faltan: {{ awards.faltan.join(', ') }}.</template></p>
			</template>

			<h2>Categorías ({{ awards.categorias.length }})</h2>
			<p v-if="!awards.categorias.length">Todavía no se propuso ninguna.</p>
			<ul v-else class="sugerencias">
				<AwardsCategoria v-for="c in awards.categorias" :key="c.id" :categoria="c" :fase="awards.fase" @cambio="refresh()" @editar="modal?.abrir(c)" />
			</ul>
		</template>

		<AwardsModalFechas ref="fechas" :actual="edicion ?? null" :hoy="data.hoy" @guardado="guardado('Fechas guardadas.')" />
		<AwardsModalCategoria ref="modal" :gente="data.gente" @guardado="guardado" />
	</section>
</template>
