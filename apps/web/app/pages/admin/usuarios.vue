<script setup lang="ts">
import type { CambiosUsuario, Rol } from '@top/core';

definePageMeta({ permiso: 'usuarios.ver' });

const { yo, puede } = useYo();
const { data: usuarios, refresh: recargarUsuarios } = await useFetch('/api/usuarios');
const { data: toperos, refresh: recargarToperos } = await useFetch('/api/toperos');
const error = ref('');
const nuevoTopero = ref('');
const guardando = ref(false);

const orden: Rol[] = ['owner', 'admin', 'miembro', 'invitado'];
const nivel = (rol: Rol) => orden.indexOf(rol);
type Fila = NonNullable<typeof usuarios.value>[number];
const editable = (u: Fila) => puede('usuarios.gestionar') && nivel(yo.value!.rol) < nivel(u.rol);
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
						<th>Rol</th>
						<th>Topero</th>
						<th>Estado</th>
						<th><span class="oculto">Acciones</span></th>
					</tr>
				</thead>
				<tbody>
					<tr v-for="u in usuarios" :key="`${u.id}-${u.rol}-${u.topero?.id}`">
						<td>{{ u.nombre }}<span v-if="u.id === yo?.id" class="ayuda"> (vos)</span></td>
						<td>{{ u.telefono ?? '—' }}</td>
						<td>
							<select
								v-if="editable(u) && puede('usuarios.roles')"
								:value="u.rol"
								:disabled="guardando"
								:aria-label="`Rol de ${u.nombre}`"
								@change="cambiar(u, { rol: valor($event) as Rol })"
							>
								<option v-for="r in orden.slice(1)" :key="r">{{ r }}</option>
							</select>
							<template v-else>{{ u.rol }}</template>
						</td>
						<td>
							<select
								v-if="editable(u) || (u.id === yo?.id && puede('usuarios.gestionar'))"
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
							<template v-if="editable(u)">
								<button v-if="u.estado !== 'activo'" :disabled="guardando" @click="cambiar(u, { estado: 'activo' })">
									{{ u.estado === 'pendiente' ? 'Aprobar' : 'Activar' }}
								</button>
								<button v-else class="discreto" :disabled="guardando" @click="cambiar(u, { estado: 'inactivo' })">
									Desactivar
								</button>
								<button class="discreto" :disabled="guardando" @click="cambiar(u, { baneado: !u.baneado })">
									{{ u.baneado ? 'Desbanear' : 'Banear' }}
								</button>
							</template>
						</td>
					</tr>
				</tbody>
			</table>
		</div>

		<h2>Toperos</h2>
		<p class="ayuda">Son los que compiten en el top. Cada uno se asigna a un usuario en la tabla de arriba.</p>
		<ul class="fichas">
			<li v-for="t in toperos" :key="t.id">{{ t.nombre }}<span v-if="!t.usuarioId" class="ayuda"> sin usuario</span></li>
		</ul>
		<form v-if="puede('usuarios.gestionar')" class="linea" @submit.prevent="crearTopero">
			<label>Nuevo topero <input v-model="nuevoTopero" required maxlength="60" /></label>
			<button :disabled="guardando">Crear</button>
		</form>
	</section>
</template>
