<script setup lang="ts">
import type { RolBase } from '@top/core';

definePageMeta({
	permiso: 'owner',
	key: 'permisos', // cambiar de pestaña no pierde lo que falta guardar
	validate: ({ params }) => ['', 'chat', 'roles'].includes(String(params.seccion ?? '')),
});

const PESTANAS = { web: 'Web', chat: 'Comandos del chat', roles: 'Roles' };
type Pestana = keyof typeof PESTANAS;
const rutaDe = (p: Pestana) => (p === 'web' ? '/admin/permisos' : `/admin/permisos/${p}`);
const SIEMPRE = {
	web: 'Inicio y Mi cuenta las ve cualquiera que inició sesión. Esta pantalla, solo el owner.',
	chat: '/help, /login y /register los puede usar cualquiera.',
};
const NOTAS: Record<RolBase, string> = {
	owner: 'Puede todo y no se modifica.',
	admin: 'Es el que se da con /admin.',
	miembro: 'Es el de quien se registra en la web.',
	invitado: 'En el chat también vale para quien no tiene usuario o espera aprobación.',
};
/** Las columnas de la web. Lo que no es ninguna de las cuatro va abajo. */
const COLUMNAS = ['ver', 'crear', 'editar', 'borrar'];

const route = useRoute();
const { data, refresh } = await useFetch('/api/permisos');
const roles = computed(() => data.value?.roles ?? []);

// La pestaña y el rol están en la dirección, para que recargar no los pierda.
const pestana = computed(() => (String((route.params as { seccion?: string }).seccion ?? '') || 'web') as Pestana);
const rolDe = (id: unknown) => roles.value.find((r) => String(r.id) === id) ?? roles.value.find((r) => r.clave === 'admin')!;
const rol = computed(() => rolDe(route.query.rol));
const bloqueado = computed(() => rol.value.clave === 'owner');

const elegidos = ref(new Set<string>());
const descartar = () => (elegidos.value = new Set(rol.value.permisos));
descartar();
watch(() => rol.value.id, descartar);

const cambios = computed(() => {
	const antes = new Set<string>(rol.value.permisos);
	return [...elegidos.value].filter((p) => !antes.has(p)).length + [...antes].filter((p) => !elegidos.value.has(p)).length;
});
const permisos = computed(() => data.value?.permisos ?? []);
type Permiso = (typeof permisos.value)[number];
const pantallas = computed(() => {
	const filas = new Map<string, { recurso: string; titulo: string; permisos: Permiso[] }>();
	for (const p of permisos.value.filter((x) => x.ambito === pestana.value)) {
		if (!filas.has(p.recurso)) filas.set(p.recurso, { recurso: p.recurso, titulo: p.pantalla, permisos: [] });
		filas.get(p.recurso)!.permisos.push(p);
	}
	return [...filas.values()].map((f) => ({
		...f,
		columnas: COLUMNAS.map((accion) => f.permisos.find((p) => p.accion === accion)),
		otras: f.permisos.filter((p) => pestana.value === 'chat' || !COLUMNAS.includes(p.accion)),
	}));
});
type Fila = (typeof pantallas.value)[number];
const cuenta = (ambito: 'web' | 'chat') => {
	const suyos = permisos.value.filter((p) => p.ambito === ambito);
	return `${suyos.filter((p) => elegidos.value.has(p.clave)).length} de ${suyos.length}`;
};
const completa = (p: Fila) => p.permisos.every((x) => elegidos.value.has(x.clave));

const guardando = ref(false);
const aviso = ref('');
const error = ref('');

/** Para hacer algo en una pantalla hay que poder verla: al tildar se agrega lo que necesita, y al destildar se va lo que dependía. */
function tildar(clave: string, si: boolean) {
	aviso.value = '';
	if (si) {
		elegidos.value.add(clave);
		const { requiere } = permisos.value.find((p) => p.clave === clave)!;
		if (requiere) tildar(requiere, true);
	} else {
		elegidos.value.delete(clave);
		for (const p of permisos.value) if (p.requiere === clave && elegidos.value.has(p.clave)) tildar(p.clave, false);
	}
}
function tildarTodo(p: Fila) {
	const si = !completa(p);
	for (const x of p.permisos) tildar(x.clave, si);
}

async function ejecutar(accion: () => Promise<string>) {
	error.value = '';
	aviso.value = '';
	guardando.value = true;
	try {
		const hecho = await accion();
		await refresh();
		aviso.value = hecho;
		return true;
	} catch (e) {
		error.value = mensajeDeError(e);
		await refresh();
		return false;
	} finally {
		guardando.value = false;
	}
}

async function guardar() {
	const listo = await ejecutar(async () => {
		await $fetch(`/api/roles/${rol.value.id}/permisos`, { method: 'PUT', body: [...elegidos.value] });
		return `Permisos de ${rol.value.nombre} guardados. Ya están en uso.`;
	});
	if (listo) descartar();
}

async function elegirRol(e: Event) {
	const campo = e.target as HTMLSelectElement;
	await navigateTo({ path: route.path, query: { rol: campo.value } });
	// Si canceló por los cambios sin guardar, vuelve a mostrar el que estaba.
	campo.value = String(rol.value.id);
}

const nuevo = ref({ nombre: '', copiarDe: null as number | null });
const editando = ref<{ id: number; nombre: string } | null>(null);
const personas = (n: number) => (n === 1 ? '1 persona' : `${n} personas`);

const crear = () =>
	ejecutar(async () => {
		const creado = await $fetch('/api/roles', { method: 'POST', body: nuevo.value });
		nuevo.value = { nombre: '', copiarDe: null };
		return `Rol ${creado.nombre} creado. Elegí sus permisos en Web y en Comandos del chat, y asignalo en Usuarios.`;
	});
const renombrar = () =>
	ejecutar(async () => {
		await $fetch(`/api/roles/${editando.value!.id}`, { method: 'PATCH', body: { nombre: editando.value!.nombre } });
		editando.value = null;
		return 'Nombre cambiado.';
	});
const mover = (id: number, hacia: 'arriba' | 'abajo') =>
	ejecutar(async () => {
		await $fetch(`/api/roles/${id}`, { method: 'PATCH', body: { mover: hacia } });
		return 'Jerarquía cambiada.';
	});
function borrar(id: number, nombre: string) {
	if (!confirm(`¿Borrar el rol ${nombre}?`)) return;
	return ejecutar(async () => {
		await $fetch(`/api/roles/${id}`, { method: 'DELETE' });
		return `Rol ${nombre} borrado.`;
	});
}

const seguir = () => !cambios.value || confirm(`Hay cambios sin guardar en ${rol.value.nombre}. ¿Descartarlos?`);
onBeforeRouteLeave(seguir);
onBeforeRouteUpdate((to) => (rolDe(to.query.rol).id === rol.value.id ? true : seguir()));
</script>

<template>
	<section v-if="data">
		<h1>Permisos</h1>
		<PestanasPagina
			:pestanas="Object.entries(PESTANAS).map(([p, titulo]) => ({
				titulo: p === 'roles' ? titulo : `${titulo} (${cuenta(p as 'web' | 'chat')})`,
				a: { path: rutaDe(p as Pestana), query: route.query },
				activa: pestana === p,
			}))"
		/>

		<template v-if="pestana !== 'roles'">
			<div class="linea">
				<label>Rol
					<select :value="rol.id" :disabled="guardando" @change="elegirRol">
						<option v-for="r in roles" :key="r.id" :value="r.id">{{ r.nombre }}</option>
					</select>
				</label>
				<p class="ayuda nota-rol">Lo {{ rol.usuarios === 1 ? 'tiene' : 'tienen' }} {{ personas(rol.usuarios) }}. {{ rol.clave ? NOTAS[rol.clave] : '' }}</p>
			</div>

			<div class="permisos" :class="pestana">
				<div v-for="p in pantallas" :key="p.recurso" class="permiso" role="group" :aria-labelledby="`p-${p.recurso}`">
					<strong :id="`p-${p.recurso}`">{{ p.titulo }}</strong>
					<div v-if="pestana === 'web'" class="cuatro">
						<template v-for="(x, i) in p.columnas" :key="i">
							<TildePermiso v-if="x" :permiso="x" :puesto="elegidos.has(x.clave)" :fijo="bloqueado || guardando" @cambiar="(si) => tildar(x.clave, si)" />
							<span v-else class="ayuda nada" :title="`En la web no hay forma de ${COLUMNAS[i]} esto`">–</span>
						</template>
					</div>
					<div v-if="p.otras.length" class="tildes">
						<TildePermiso v-for="x in p.otras" :key="x.clave" :permiso="x" :puesto="elegidos.has(x.clave)" :fijo="bloqueado || guardando" @cambiar="(si) => tildar(x.clave, si)" />
					</div>
					<button v-if="p.permisos.length > 1 && !bloqueado" type="button" class="discreto" :disabled="guardando" :aria-label="`${completa(p) ? 'Quitar' : 'Marcar'} todo en ${p.titulo}`" @click="tildarTodo(p)">
						{{ completa(p) ? 'Quitar todo' : 'Marcar todo' }}
					</button>
				</div>
			</div>
			<p class="ayuda">{{ SIEMPRE[pestana] }}{{ pestana === 'web' ? ' El guion es algo que hoy la web no permite hacer.' : '' }}</p>
		</template>

		<template v-else>
			<p class="ayuda">De mayor a menor jerarquía. Cada persona solo puede gestionar a quienes están más abajo. En Usuarios se le puede dar más de uno a la misma persona: tiene los permisos de todos y cuenta el más alto.</p>
			<ol class="lista">
				<li v-for="(r, i) in roles" :key="r.id">
					<form v-if="editando?.id === r.id" class="linea" @submit.prevent="renombrar">
						<label>Nombre <input v-model="editando.nombre" required maxlength="30" /></label>
						<button :disabled="guardando">Guardar</button>
						<button type="button" class="discreto" @click="editando = null">Cancelar</button>
					</form>
					<template v-else>
						<span class="nombre">
							<strong>{{ r.nombre }}</strong> <span class="ayuda">{{ personas(r.usuarios) }}</span><br />
							<span v-if="r.clave" class="ayuda">{{ NOTAS[r.clave] }}</span>
						</span>
						<span v-if="r.clave !== 'owner'" class="acciones">
							<button class="discreto" :disabled="guardando || i === 1" :aria-label="`Subir ${r.nombre}`" @click="mover(r.id, 'arriba')">Subir</button>
							<button class="discreto" :disabled="guardando || i === roles.length - 1" :aria-label="`Bajar ${r.nombre}`" @click="mover(r.id, 'abajo')">Bajar</button>
							<button class="discreto" :disabled="guardando" :aria-label="`Renombrar ${r.nombre}`" @click="editando = { id: r.id, nombre: r.nombre }">Renombrar</button>
							<button v-if="!r.clave" class="discreto" :disabled="guardando" :aria-label="`Borrar ${r.nombre}`" @click="borrar(r.id, r.nombre)">Borrar</button>
						</span>
					</template>
				</li>
			</ol>
			<h2>Nuevo rol</h2>
			<form class="linea" @submit.prevent="crear">
				<label>Nombre <input v-model="nuevo.nombre" required maxlength="30" /></label>
				<label>Permisos para empezar
					<select v-model="nuevo.copiarDe">
						<option :value="null">Ninguno</option>
						<option v-for="r in roles.slice(1)" :key="r.id" :value="r.id">Los de {{ r.nombre }}</option>
					</select>
				</label>
				<button :disabled="guardando">Crear</button>
			</form>
		</template>

		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p role="status">{{ aviso }}</p>
		<div v-if="cambios" class="pendientes">
			<span>{{ rol.nombre }}: {{ cambios === 1 ? '1 cambio' : `${cambios} cambios` }} sin guardar</span>
			<button :disabled="guardando" @click="guardar">Guardar</button>
			<button class="discreto" :disabled="guardando" @click="descartar">Descartar</button>
		</div>
	</section>
</template>
