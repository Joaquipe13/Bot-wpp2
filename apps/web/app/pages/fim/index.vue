<script setup lang="ts">
definePageMeta({ permiso: 'web:fim.ver' });

const { puede } = useYo();
const { data, refresh } = await useFetch('/api/fim');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);
const fim = computed(() => data.value?.fim ?? null);
const ruta = computed(() => `/api/fim/${fim.value?.id}`);
const sinGuardar = ref(false);

const nuevo = ref({ nombre: `FIM ${data.value?.hoy.slice(0, 4) ?? ''}`, fecha: '' });
const crear = () => ejecutar(async () => void (await $fetch<unknown>('/api/fim', { method: 'POST', body: nuevo.value })));

const competidores = computed(() => {
	const estan = new Set(fim.value?.competidores.map((c) => c.id));
	const jurados = new Set(fim.value?.jurado?.filter((j) => j.esta).map((j) => j.id));
	return fim.value?.gente?.filter((g) => !jurados.has(g.id)).map((g) => ({ ...g, esta: estan.has(g.id) })) ?? [];
});
const jurado = computed(() => {
	const compiten = new Set(fim.value?.competidores.map((c) => c.id));
	return (
		fim.value?.jurado
			?.filter((j) => !compiten.has(j.id))
			.map((j) => ({ ...j, nota: fim.value!.estado === 'puntuacion' && j.esta ? (j.faltan ? (j.faltan === 1 ? 'le falta 1' : `le faltan ${j.faltan}`) : '✅') : '' })) ?? []
	);
});
const nombreDe = (id: number) => [...(fim.value?.gente ?? []), ...(fim.value?.jurado ?? [])].find((g) => g.id === id)?.nombre;

/** Con la puntuación abierta, sacar a alguien se lleva sus notas. */
const poner = (que: 'competidores' | 'jurado', usuarioId: number, esta: boolean) => {
	if (!esta && fim.value!.estado === 'puntuacion' && !confirm(`¿Sacar a ${nombreDe(usuarioId)}? Se borran ${que === 'jurado' ? 'las notas que puso' : 'sus notas'}.`)) return refresh();
	return ejecutar(async () => void (await $fetch<unknown>(`${ruta.value}/${que}`, { method: 'PUT', body: { usuarioId, esta } })));
};
const cambiarEstado = (estado: 'armado' | 'puntuacion') => {
	if (estado === 'armado' && !confirm('¿Volver a armarlo? Se borran todas las notas que ya pusieron.')) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`${ruta.value}/estado`, { method: 'PUT', body: { estado } });
		return estado === 'puntuacion' ? 'Puntuación abierta: los jurados ya pueden poner sus notas.' : 'Se puede cambiar todo otra vez.';
	});
};
const borrar = () => {
	if (!confirm(`¿Borrar ${fim.value!.nombre}, con todas sus notas? No se puede deshacer.`)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(ruta.value, { method: 'DELETE' });
		return 'Se borró el concurso.';
	});
};
const todosPuntuaron = computed(() => fim.value?.estado === 'puntuacion' && fim.value.jurados > 0 && fim.value.terminaron === fim.value.jurados);
</script>

<template>
	<section v-if="data">
		<h1>{{ fim?.nombre ?? 'FIM' }}</h1>
		<p v-if="aviso" role="status">{{ aviso }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>

		<template v-if="!fim">
			<p>No hay ningún concurso en curso. <NuxtLink v-if="puede('web:historico.ver')" to="/historico/fim">Ver los anteriores</NuxtLink></p>
			<form v-if="puede('web:fim.editar')" class="linea" @submit.prevent="crear">
				<label>Nombre <input v-model="nuevo.nombre" required maxlength="80" /></label>
				<label>Día <input v-model="nuevo.fecha" type="date" required /></label>
				<button :disabled="ocupado">Crear el concurso</button>
			</form>
		</template>

		<template v-else>
			<p>{{ fechaLarga(fim.fecha) }}. <template v-if="fim.estado === 'armado'">Todavía se está armando.</template><template v-else>Terminaron de puntuar {{ fim.terminaron }} de {{ fim.jurados }} jurados.</template></p>
			<p v-if="todosPuntuaron && puede('owner')"><NuxtLink class="boton" to="/fim/revelar">Revelar ganador</NuxtLink></p>
			<p v-else-if="todosPuntuaron">Ya está todo puntuado: falta que se revele el ganador.</p>

			<template v-if="fim.estado === 'puntuacion' && fim.misNotas">
				<h2>Tus notas</h2>
				<FimPuntuar :fim="fim" @cambio="refresh()" />
			</template>

			<FimCriterios v-if="fim.jurado && fim.estado === 'armado'" :key="fim.id" v-model:pendiente="sinGuardar" :fim="fim" @cambio="refresh()" />
			<template v-else-if="fim.grupos.length && !fim.misNotas">
				<h2>Qué se puntúa</h2>
				<ul>
					<li v-for="g in fim.grupos" :key="g.id"><strong>{{ g.nombre }}</strong>, {{ g.peso }}%: {{ g.criterios.map((c) => `${c.nombre} (${c.peso}%)`).join(', ') }}</li>
				</ul>
			</template>

			<h2>Compiten ({{ fim.competidores.length }})</h2>
			<ElegirGente v-if="fim.gente" titulo="Quiénes compiten" :gente="competidores" :ocupado="ocupado" @cambiar="(id, esta) => poner('competidores', id, esta)" />
			<ul v-else class="fichas"><li v-for="c in fim.competidores" :key="c.id">{{ c.nombre }}</li></ul>

			<template v-if="fim.jurado">
				<h2>Jurado ({{ fim.jurados }})</h2>
				<ElegirGente titulo="Quiénes son jurado" :gente="jurado" :ocupado="ocupado" @cambiar="(id, esta) => poner('jurado', id, esta)" />
				<p class="ayuda">Aparecen los que tienen el permiso «Ser jurado». Un jurado no puede competir, y los demás no ven quiénes son.<template v-if="fim.recorta"> Con {{ fim.jurados }} jurados se sacan la nota más alta y la más baja de cada criterio.</template></p>

				<h2>Organizar</h2>
				<p v-if="fim.estado === 'armado' && (sinGuardar || fim.falta)" class="etiqueta pendiente">{{ sinGuardar ? 'Guardá los criterios antes de abrir la puntuación.' : fim.falta }}</p>
			</template>
			<div class="linea">
				<template v-if="fim.jurado">
					<button v-if="fim.estado === 'armado'" :disabled="ocupado || sinGuardar || !!fim.falta" @click="cambiarEstado('puntuacion')">Abrir la puntuación</button>
					<button v-else class="discreto" :disabled="ocupado" @click="cambiarEstado('armado')">Volver a armarlo</button>
				</template>
				<button v-if="puede('web:fim.borrar')" class="discreto" :disabled="ocupado" @click="borrar">Borrar</button>
			</div>
		</template>
	</section>
</template>
