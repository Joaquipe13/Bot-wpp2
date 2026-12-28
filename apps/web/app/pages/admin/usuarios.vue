<script setup lang="ts">
import type { CambiosUsuario } from '@top/core';

definePageMeta({ permiso: 'web:usuarios.ver' });

const { yo, puede } = useYo();
const { data: usuarios, refresh: recargarUsuarios } = await useFetch('/api/usuarios');
const { data: toperos, refresh: recargarToperos } = await useFetch('/api/toperos');
/** Solo los que esta persona puede dar. */
const { data: roles } = await useFetch('/api/roles', { immediate: puede('web:usuarios.roles') });
const error = ref('');
const nuevoTopero = ref('');
const guardando = ref(false);

type Fila = NonNullable<typeof usuarios.value>[number];
/** Solo se toca a quien tiene menor jerarquía. Los roles vienen del más alto al más bajo. */
const debajo = (u: Fila) => yo.value!.roles[0]!.orden < u.roles[0]!.orden;
const toperosPara = (u: Fila) => toperos.value?.filter((t) => t.usuarioId === null || t.usuarioId === u.id) ?? [];

async function ejecutar(accion: () => Promise<unknown>) {
	error.value = '';
	guardando.value = true;
	try {
		await accion();
	} catch (e) {
		error.value = mensajeDeError(e);
	} finally {
		// También si falló, para que los selectores vuelvan a mostrar lo que está guardado.
		await Promise.all([recargarUsuarios(), recargarToperos()]);
		guardando.value = false;
	}
}

const cambiar = (u: Fila, body: CambiosUsuario) =>
	ejecutar(() => $fetch(`/api/usuarios/${u.id}`, { method: 'PATCH', body }));

const crearTopero = () =>
	ejecutar(async () => {
		await $fetch('/api/toperos', { method: 'POST', body: { nombre: nuevoTopero.value } });
		nuevoTopero.value = '';
	});

const modalRoles = useTemplateRef('modalRoles');
const nombresDe = (u: Fila) => u.roles.map((r) => r.nombre).join(', ');
const valor = (e: Event) => (e.target as HTMLSelectElement).value;
</script>

<template>
	<section>
		<h1>Usuarios</h1>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<div class="tabla">
			<table>
				<thead>
					<tr>
						<th>Nombre</th>
						<th>Teléfono</th>
						<th>Roles</th>
						<th>Topero</th>
						<th>Estado</th>
						<th><span class="oculto">Acciones</span></th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="u in usuarios" :key="`${u.id}-${u.topero?.id}`">
						<td>{{ u.nombre }}<span v-if="u.id === yo?.id" class="ayuda"> (vos)</span></td>
						<td>{{ u.telefono ?? '—' }}</td>
						<td>
							<button
								v-if="debajo(u) && puede('web:usuarios.roles')" type="button" class="discreto" :disabled="guardando"
								aria-haspopup="dialog" :aria-label="`Roles de ${u.nombre}: ${nombresDe(u)}. Cambiar`" @click="modalRoles?.abrir(u)"
							>{{ nombresDe(u) }}</button>
							<template v-else>{{ nombresDe(u) }}</template>
						</td>
						<td>
							<select
								v-if="puede('web:usuarios.editar') && (debajo(u) || u.id === yo?.id)"
								:value="u.topero?.id ?? ''"
								:disabled="guardando"
								:aria-label="`Topero de ${u.nombre}`"
								@change="cambiar(u, { toperoId: Number(valor($event)) || null })"
							>
								<option value="">Ninguno</option>
								<option v-for="t in toperosPara(u)" :key="t.id" :value="t.id">{{ t.nombre }}</option>
							</select>
							<template v-else>{{ u.topero?.nombre ?? '—' }}</template>
						</td>
						<td>
							<span class="etiqueta" :class="u.baneado ? 'mal' : u.estado">{{ u.baneado ? 'baneado' : u.estado }}</span>
						</td>
						<td class="acciones">
							<template v-if="debajo(u) && puede('web:usuarios.estado')">
								<button v-if="u.estado !== 'activo'" :disabled="guardando" @click="cambiar(u, { estado: 'activo' })">
									{{ u.estado === 'pendiente' ? 'Aprobar' : 'Activar' }}
								</button>
								<button v-else class="discreto" :disabled="guardando" @click="cambiar(u, { estado: 'inactivo' })">
									Desactivar
								</button>
							</template>
							<button
								v-if="debajo(u) && puede('web:usuarios.banear')"
								class="discreto"
								:disabled="guardando"
								@click="cambiar(u, { baneado: !u.baneado })"
							>
								{{ u.baneado ? 'Desbanear' : 'Banear' }}
							</button>
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<ModalRoles v-if="puede('web:usuarios.roles')" ref="modalRoles" :roles="roles ?? []" @guardados="recargarUsuarios" />

		<h2>Toperos</h2>
		<p class="ayuda">Son los que compiten en el top. Cada uno se asigna a un usuario en la tabla de arriba.</p>
		<ul class="fichas">
			<li v-for="t in toperos" :key="t.id">{{ t.nombre }}<span v-if="!t.usuarioId" class="ayuda"> sin usuario</span></li>
		</ul>
		<form v-if="puede('web:usuarios.toperos')" class="linea" @submit.prevent="crearTopero">
			<label>Nuevo topero <input v-model="nuevoTopero" required maxlength="60" /></label>
			<button :disabled="guardando">Crear</button>
		</form>
	</section>
</template>
