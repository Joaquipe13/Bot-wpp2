<script setup lang="ts">
definePageMeta({ permiso: 'web:usuarios.ver' });

const { yo, puede } = useYo();
const [{ data: usuarios, refresh: recargarUsuarios }, { data: toperos, refresh: recargarToperos }, { data: roles }] = await Promise.all([
	useFetch('/api/usuarios'),
	useFetch('/api/toperos'),
	/** Solo los que esta persona puede dar. */
	useFetch('/api/roles', { immediate: puede('web:usuarios.roles') }),
]);
const { ocupado, error, aviso, ejecutar } = useAccion(recargar);
const nuevoTopero = ref('');
const modal = useTemplateRef('modal');

type Fila = NonNullable<typeof usuarios.value>[number];
/** Primero los que esperan. */
const filas = computed(() => [...(usuarios.value ?? [])].sort((a, b) => Number(b.estado === 'pendiente') - Number(a.estado === 'pendiente')));
/** Solo se toca a quien tiene menor jerarquía. Los roles vienen del más alto al más bajo. */
const debajo = (u: Fila) => yo.value!.roles[0]!.orden < u.roles[0]!.orden;
const editable = (u: Fila) =>
	debajo(u) ? puede('web:usuarios.editar', 'web:usuarios.roles', 'web:usuarios.estado', 'web:usuarios.banear') : u.id === yo.value?.id && puede('web:usuarios.editar');

const espera = (u: Fila) => u.estado === 'pendiente' && puede('web:usuarios.estado');

async function recargar() {
	await Promise.all([recargarUsuarios(), recargarToperos()]);
}
async function guardado(mensaje: string) {
	await recargar();
	aviso.value = mensaje;
}
const crearTopero = () =>
	ejecutar(async () => {
		const { nombre } = await $fetch('/api/toperos', { method: 'POST', body: { nombre: nuevoTopero.value } });
		nuevoTopero.value = '';
		return `Topero ${nombre} creado.`;
	});
</script>

<template>
	<section>
		<h1>Usuarios</h1>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p v-if="aviso" role="status">{{ aviso }}</p>
		<div class="tabla">
			<table>
				<thead>
					<tr><th>Nombre</th><th class="solo-ancho">Teléfono</th><th>Roles</th><th>Topero</th><th class="solo-ancho">Estado</th><th><span class="oculto">Acciones</span></th></tr>
				</thead>
				<tbody>
					<tr v-for="u in filas" :key="u.id">
						<td>{{ u.nombre }}<span v-if="u.id === yo?.id" class="ayuda"> (vos)</span><span v-if="u.baneado || u.estado === 'inactivo'" class="solo-angosto etiqueta mal"><br />{{ u.baneado ? 'baneado' : u.estado }}</span></td>
						<td class="solo-ancho">{{ u.telefono ?? '—' }}</td>
						<td class="roles">{{ u.roles.map((r) => r.nombre).join(', ') }}</td>
						<td>{{ u.topero?.nombre ?? '—' }}</td>
						<td class="solo-ancho"><span class="etiqueta" :class="u.baneado ? 'mal' : u.estado">{{ u.baneado ? 'baneado' : u.estado }}</span></td>
						<td class="acciones">
							<button v-if="editable(u)" :class="{ discreto: !espera(u) }" :aria-label="`${espera(u) ? 'Aprobar' : 'Editar'} a ${u.nombre}`" @click="modal?.abrir(u)">{{ espera(u) ? 'Aprobar' : 'Editar' }}</button>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
		<ModalUsuario ref="modal" :roles="roles ?? []" :toperos="toperos ?? []" @guardado="guardado" />

		<h2>Toperos</h2>
		<p class="ayuda">Son los que compiten en el top. A cada usuario se le asigna uno al aprobarlo o editarlo.</p>
		<ul class="fichas">
			<li v-for="t in toperos" :key="t.id">{{ t.nombre }}<span v-if="!t.usuarioId" class="ayuda"> sin usuario</span></li>
		</ul>
		<form v-if="puede('web:toperos.crear')" class="linea" @submit.prevent="crearTopero">
			<label>Nuevo topero <input v-model="nuevoTopero" required maxlength="60" /></label>
			<button class="discreto" :disabled="ocupado">Crear</button>
		</form>
	</section>
</template>
