<script setup lang="ts">
definePageMeta({ permiso: 'owner' });

const { data, refresh } = await useFetch('/api/ia');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);
type Proveedor = keyof NonNullable<typeof data.value>['proveedores'];
const claves = computed(() => data.value?.modelos ?? []);
type Clave = (typeof claves.value)[number];
const proveedor = (p: Proveedor) => data.value!.proveedores[p];
const cual = (c: Clave) => `${c.modelo}, clave terminada en ${c.termina}`;

/** En qué parte de la pantalla se muestra cómo salió. */
const donde = ref<Proveedor | 'orden' | null>(null);
/** Sin id, es una clave nueva. */
const formulario = ref<{ proveedor: Proveedor; id: number | null; modelo: string; clave: string } | null>(null);
const relato = ref('');

function abrir(cual: typeof formulario.value) {
	formulario.value = cual;
	donde.value = null;
}
function hacer(lugar: Proveedor | 'orden', accion: () => Promise<string | void>) {
	donde.value = lugar;
	relato.value = '';
	return ejecutar(accion);
}
const estado = (c: Clave) => {
	if (c.descansaHasta) return `Falló: ${c.ultimo!.error} Queda para el final hasta ${momentoCorto(c.descansaHasta)}.`;
	return c.ultimo?.error ? `La última vez falló, ${momentoCorto(c.ultimo.momento)}: ${c.ultimo.error}` : '';
};
const uso = (c: Clave) => {
	if (!c.ultimo) return 'Todavía no se usó.';
	const fallas = c.mal ? ` y ${c.mal === 1 ? 'una falla' : `${c.mal} fallas`}` : '';
	return `En 24 horas: ${c.bien === 1 ? 'una respuesta' : `${c.bien} respuestas`}${fallas}.`;
};

async function relatar(id: number): Promise<string> {
	relato.value = (await $fetch<{ texto: string }>(`/api/ia/${id}/relato`, { method: 'POST' })).texto;
	return 'Funciona. Así relató el último top:';
}
const probar = (c: Clave) => hacer(c.proveedor, () => relatar(c.id));
const guardar = () => {
	const { id, proveedor, modelo, clave } = formulario.value!;
	return hacer(proveedor, async () => {
		let guardada = id;
		if (id === null) guardada = (await $fetch<{ id: number }>('/api/ia', { method: 'POST', body: { proveedor, modelo, clave } })).id;
		else await $fetch<unknown>(`/api/ia/${id}`, { method: 'PATCH', body: { modelo, clave: clave || null } });
		formulario.value = null;
		try {
			return `Guardada. ${await relatar(guardada!)}`;
		} catch (e) {
			return `Quedó guardada, pero al probarla falló: ${mensajeDeError(e)}`;
		}
	});
};
const mover = (c: Clave, hacia: 'arriba' | 'abajo') => hacer('orden', async () => void (await $fetch<unknown>(`/api/ia/${c.id}`, { method: 'PATCH', body: { mover: hacia } })));
function borrar(c: Clave) {
	if (!confirm(`¿Quitar la clave de ${c.modelo} terminada en ${c.termina}?`)) return;
	return hacer(c.proveedor, async () => {
		await $fetch<unknown>(`/api/ia/${c.id}`, { method: 'DELETE' });
		return 'Se quitó la clave.';
	});
}
</script>

<template>
	<section v-if="data">
		<h1>API Keys</h1>
		<p>Con al menos una, el bot relata cada top que se carga en el chat y contesta preguntas que empiecen con la barra, como <code>/¿quién viene mejor?</code></p>
		<p class="ayuda">Una clave guardada no se vuelve a mostrar. A la IA le llegan los nombres, los puntos, los finales, la pregunta y el mensaje al que responde. Nunca los teléfonos.</p>

		<h2>Orden de uso</h2>
		<p v-if="!claves.length">Todavía no hay ninguna clave: el bot funciona como siempre, sin relatos ni respuestas.</p>
		<template v-else>
			<p class="ayuda">El bot usa la primera. Si llegó a su límite, falla o tarda demasiado, pasa a la que sigue.</p>
			<ol class="lista">
				<li v-for="(c, i) in claves" :key="c.id">
					<div class="modelo-ia">
						{{ i + 1 }}. <strong>{{ proveedor(c.proveedor).titulo }}</strong> · {{ c.modelo }} · …{{ c.termina }}
						<p v-if="c.descansaHasta" class="etiqueta pendiente">Falló hace poco: queda para el final hasta {{ momentoCorto(c.descansaHasta) }}.</p>
					</div>
					<div v-if="claves.length > 1" class="linea derecha">
						<button class="discreto chico" :disabled="ocupado || i === 0" :aria-label="`Subir ${cual(c)}`" @click="mover(c, 'arriba')">↑</button>
						<button class="discreto chico" :disabled="ocupado || i === claves.length - 1" :aria-label="`Bajar ${cual(c)}`" @click="mover(c, 'abajo')">↓</button>
					</div>
				</li>
			</ol>
			<p v-if="error && donde === 'orden'" class="error" role="alert">{{ error }}</p>
		</template>

		<section v-for="(p, id) in data.proveedores" :key="id" class="panel proveedor">
			<h2>{{ p.titulo }}</h2>
			<p class="ayuda">{{ p.nota }} <a :href="p.claves" target="_blank" rel="noreferrer">Crear una clave</a></p>
			<ul v-if="claves.some((c) => c.proveedor === id)" class="lista">
				<li v-for="c in claves.filter((x) => x.proveedor === id)" :key="c.id">
					<div class="modelo-ia">
						<strong>{{ c.modelo }}</strong> · …{{ c.termina }}
						<p class="ayuda">{{ uso(c) }}</p>
						<p v-if="estado(c)" class="etiqueta mal">{{ estado(c) }}</p>
					</div>
					<div class="linea derecha">
						<button class="chico" :disabled="ocupado" :aria-label="`Probar ${cual(c)}`" @click="probar(c)">Probar</button>
						<button class="discreto chico" :disabled="ocupado" :aria-label="`Cambiar ${cual(c)}`" @click="abrir({ proveedor: id, id: c.id, modelo: c.modelo, clave: '' })">Cambiar</button>
						<button class="discreto chico" :disabled="ocupado" :aria-label="`Quitar ${cual(c)}`" @click="borrar(c)">Quitar</button>
					</div>
				</li>
			</ul>
			<form v-if="formulario?.proveedor === id" class="linea" @submit.prevent="guardar">
				<label>API Key <input v-model="formulario.clave" type="password" :required="formulario.id === null" autocomplete="new-password" :placeholder="formulario.id === null ? '' : 'Vacía: queda la que está'" /></label>
				<label>Modelo <input v-model="formulario.modelo" required maxlength="100" autocapitalize="off" spellcheck="false" /></label>
				<button :disabled="ocupado">Guardar y probar</button>
				<button type="button" class="discreto" @click="abrir(null)">Cancelar</button>
			</form>
			<button v-else class="discreto" :disabled="ocupado" :aria-label="`Agregar API Key de ${p.titulo}`" @click="abrir({ proveedor: id, id: null, modelo: p.sugerido, clave: '' })">Agregar API Key</button>
			<template v-if="donde === id">
				<p v-if="ocupado" role="status">Un momento…</p>
				<p v-else-if="aviso" role="status">{{ aviso }}</p>
				<p v-if="error" class="error" role="alert">{{ error }}</p>
				<blockquote v-if="relato && !ocupado" class="relato">{{ relato }}</blockquote>
			</template>
		</section>

		<p class="ayuda">Se pueden cargar varias claves del mismo proveedor. El límite suele ser de la cuenta y no de la clave: para tener más, conviene sumar otro modelo u otro proveedor.</p>
		<p class="ayuda">Los relatos y las preguntas se apagan en <NuxtLink to="/admin/configuracion">Configuración</NuxtLink>, y quién puede preguntar se elige en <NuxtLink to="/admin/permisos/chat">Permisos</NuxtLink>.</p>
	</section>
</template>
