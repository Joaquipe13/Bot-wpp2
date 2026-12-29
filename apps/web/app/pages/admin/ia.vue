<script setup lang="ts">
definePageMeta({ permiso: 'owner' });

const { data, refresh } = await useFetch('/api/ia');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);
type Proveedor = keyof NonNullable<typeof data.value>['proveedores'];
const modelos = computed(() => data.value?.modelos ?? []);
type Modelo = (typeof modelos.value)[number];
const proveedor = (clave: Proveedor) => data.value!.proveedores[clave];

const nuevo = ref({ proveedor: 'groq' as Proveedor, modelo: proveedor('groq').sugerido as string, clave: '' });
const elegirProveedor = () => (nuevo.value.modelo = proveedor(nuevo.value.proveedor).sugerido);
const editando = ref<{ id: number; modelo: string; clave: string } | null>(null);
/** Lo que relató en la prueba. */
const relato = ref<{ id: number; texto: string } | null>(null);

const uso = (m: Modelo) => {
	if (!m.ultimo) return 'Todavía no se usó.';
	const fallas = m.mal ? ` y ${m.mal === 1 ? 'una falla' : `${m.mal} fallas`}` : '';
	return `En 24 horas: ${m.bien === 1 ? 'una respuesta' : `${m.bien} respuestas`}${fallas}.`;
};
async function probar(id: number): Promise<string> {
	relato.value = null;
	relato.value = { id, ...(await $fetch<{ texto: string }>(`/api/ia/${id}/relato`, { method: 'POST' })) };
	return 'Funciona. Así relató el último top:';
}
const agregar = () =>
	ejecutar(async () => {
		const { id } = await $fetch('/api/ia', { method: 'POST', body: nuevo.value });
		nuevo.value.clave = '';
		try {
			return `Agregada. ${await probar(id)}`;
		} catch (e) {
			return `Quedó guardada, pero al probarla falló: ${mensajeDeError(e)}`;
		}
	});
const guardar = () =>
	ejecutar(async () => {
		const { id, modelo, clave } = editando.value!;
		await $fetch<unknown>(`/api/ia/${id}`, { method: 'PATCH', body: { modelo, clave: clave || null } });
		editando.value = null;
		return 'Cambios guardados. Probala para ver si funciona.';
	});
const mover = (id: number, hacia: 'arriba' | 'abajo') => ejecutar(async () => void (await $fetch<unknown>(`/api/ia/${id}`, { method: 'PATCH', body: { mover: hacia } })));
function borrar(m: Modelo) {
	if (!confirm(`¿Quitar ${m.modelo} y su clave?`)) return;
	return ejecutar(async () => {
		await $fetch<unknown>(`/api/ia/${m.id}`, { method: 'DELETE' });
		return `${m.modelo} se quitó de la lista.`;
	});
}
</script>

<template>
	<section v-if="data">
		<h1>Inteligencia artificial</h1>
		<p>Con al menos una clave, el bot relata cada top que se carga en el chat y contesta preguntas que empiecen con la barra, como <code>/¿quién viene mejor?</code></p>
		<p class="ayuda">A la IA le llegan los nombres, los puntos, los finales, la pregunta y el mensaje al que responde. Nunca los teléfonos.</p>

		<h2>Claves</h2>
		<p v-if="!modelos.length">Todavía no hay ninguna: el bot funciona como siempre, sin relatos ni respuestas.</p>
		<p v-else class="ayuda">El bot usa la primera. Si falla o llegó a su límite, sigue con la de abajo.</p>
		<ol v-if="modelos.length" class="lista">
			<li v-for="(m, i) in modelos" :key="m.id">
				<form v-if="editando?.id === m.id" class="linea" @submit.prevent="guardar">
					<label>Modelo <input v-model="editando.modelo" required maxlength="100" autocapitalize="off" spellcheck="false" /></label>
					<label>Clave nueva <input v-model="editando.clave" type="password" autocomplete="new-password" placeholder="Dejala vacía para no cambiarla" /></label>
					<button :disabled="ocupado">Guardar</button>
					<button type="button" class="discreto" @click="editando = null">Cancelar</button>
				</form>
				<template v-else>
					<div class="modelo-ia">
						<strong>{{ proveedor(m.proveedor).titulo }}</strong> · {{ m.modelo }}
						<p class="ayuda">Clave terminada en {{ m.termina }}. {{ uso(m) }}</p>
						<p v-if="m.ultimo?.error" class="etiqueta mal">La última vez falló, {{ momentoCorto(m.ultimo.momento) }}: {{ m.ultimo.error }}</p>
					</div>
					<div class="linea derecha">
						<button class="chico" :disabled="ocupado" :aria-label="`Probar ${m.modelo}`" @click="ejecutar(() => probar(m.id))">Probar</button>
						<button class="discreto chico" :disabled="ocupado || i === 0" :aria-label="`Subir ${m.modelo}`" @click="mover(m.id, 'arriba')">↑</button>
						<button class="discreto chico" :disabled="ocupado || i === modelos.length - 1" :aria-label="`Bajar ${m.modelo}`" @click="mover(m.id, 'abajo')">↓</button>
						<button class="discreto chico" :disabled="ocupado" :aria-label="`Cambiar ${m.modelo}`" @click="editando = { id: m.id, modelo: m.modelo, clave: '' }">Cambiar</button>
						<button class="discreto chico" :disabled="ocupado" :aria-label="`Quitar ${m.modelo}`" @click="borrar(m)">Quitar</button>
					</div>
				</template>
			</li>
		</ol>
		<p v-if="ocupado" role="status">Un momento…</p>
		<p v-else-if="aviso" role="status">{{ aviso }}</p>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<blockquote v-if="relato && !ocupado" class="relato">{{ relato.texto }}</blockquote>

		<h2>Agregar una clave</h2>
		<form class="linea" @submit.prevent="agregar">
			<label>Proveedor
				<select v-model="nuevo.proveedor" @change="elegirProveedor">
					<option v-for="(p, clave) in data.proveedores" :key="clave" :value="clave">{{ p.titulo }}</option>
				</select>
			</label>
			<label>Modelo <input v-model="nuevo.modelo" required maxlength="100" autocapitalize="off" spellcheck="false" /></label>
			<label>Clave <input v-model="nuevo.clave" type="password" required autocomplete="new-password" /></label>
			<button :disabled="ocupado">Agregar y probar</button>
		</form>
		<p class="ayuda">{{ proveedor(nuevo.proveedor).nota }} La clave se crea en <a :href="proveedor(nuevo.proveedor).claves" target="_blank" rel="noreferrer">la página de {{ proveedor(nuevo.proveedor).titulo }}</a>. Se puede agregar el mismo proveedor más de una vez, con otro modelo.</p>
		<p class="ayuda">Los relatos y las preguntas se apagan en <NuxtLink to="/admin/configuracion">Configuración</NuxtLink>, y quién puede preguntar se elige en <NuxtLink to="/admin/permisos/chat">Permisos</NuxtLink>.</p>
	</section>
</template>
