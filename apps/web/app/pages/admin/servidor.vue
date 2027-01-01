<script setup lang="ts">
definePageMeta({ permiso: 'web:servidor.ver' });

const { puede } = useYo();
const { data, refresh } = await useFetch('/api/servidor');
const { ocupado, error, aviso, ejecutar } = useAccion(refresh);

/** "88 MB" o "3,9 GB". */
const pesa = (bytes: number) => (bytes < 1e9 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e9).toLocaleString('es-AR', { maximumFractionDigits: 1 })} GB`);
const medidas = computed(() => {
	const { memoria, disco, procesador } = data.value!;
	return [
		{ titulo: 'Memoria', detalle: `${pesa(memoria.usada)} de ${pesa(memoria.total)}. El bot usa ${memoria.bot ? pesa(memoria.bot) : 'algo que todavía no informó'} y la web, ${pesa(memoria.web)}.`, parte: memoria.usada / memoria.total },
		{ titulo: 'Disco', detalle: `${pesa(disco.usado)} de ${pesa(disco.total)}`, parte: disco.usado / disco.total },
		{ titulo: 'Procesador', detalle: 'En el último minuto', parte: Math.min(1, procesador) },
	].map((m) => {
		const porcentaje = Math.round(m.parte * 100);
		return { ...m, porcentaje, nivel: porcentaje >= 90 ? 'rojo' : porcentaje >= 75 ? 'amarillo' : 'verde' };
	});
});
const tipoDe = (nombre: string) => (nombre.startsWith('diario-') ? 'La de ese día' : 'Antes de actualizar');

const copiar = () =>
	ejecutar(async () => {
		const { bytes } = await $fetch('/api/servidor/backup', { method: 'POST' });
		return `Copia hecha: ${pesa(bytes)}.`;
	});
const cambiarDrive = (e: Event) =>
	ejecutar(async () => {
		const { enDrive } = await $fetch('/api/servidor', { method: 'PUT', body: { enDrive: (e.target as HTMLInputElement).checked } });
		return enDrive ? 'Listo. La próxima copia diaria va también a Drive.' : 'Listo. No se suben más copias a Drive.';
	});
</script>

<template>
	<section v-if="data">
		<h1>Servidor</h1>
		<p v-if="error" class="error" role="alert">{{ error }}</p>
		<p role="status">{{ aviso }}</p>
		<ul class="seniales">
			<li v-for="m in medidas" :key="m.titulo" :class="m.nivel">
				<span><strong>{{ m.titulo }}</strong><br /><span class="ayuda">{{ m.detalle }}</span></span>
				<span class="medidor" role="img" :aria-label="`${m.porcentaje} por ciento, ${m.nivel}`"><i :style="{ width: `${m.porcentaje}%` }" /></span>
				<b>{{ m.porcentaje }}%</b>
			</li>
		</ul>

		<h2>Qué se guarda</h2>
		<dl class="cifras">
			<div><dt>Base de datos</dt><dd>{{ pesa(data.base) }}</dd></div>
			<div><dt>Mensajes del chat</dt><dd>{{ enMiles(data.mensajes) }}</dd></div>
			<div><dt>Fotos, stickers y audios del chat</dt><dd>{{ pesa(data.copiasDelChat) }}<small>En Drive, de {{ pesa(data.topeCopias) }} como máximo</small></dd></div>
		</dl>

		<h2>Copias de la base</h2>
		<p class="ayuda">Una por día, a partir de las 5, y se guardan las de la última semana. Además queda una de las últimas tres veces que se actualizó. Están en el servidor: llevan la sesión de WhatsApp, así que no se descargan desde acá.</p>
		<div v-if="puede('web:servidor.copiar')" class="opcion">
			<label for="en-drive">Guardar también una copia en Drive</label>
			<input id="en-drive" type="checkbox" :checked="data.enDrive" :disabled="ocupado || (!data.hayDrive && !data.enDrive)" aria-describedby="en-drive-ayuda" @change="cambiarDrive" />
			<p id="en-drive-ayuda" class="ayuda">{{ data.hayDrive ? 'Una por semana, en la carpeta backups, y quedan las últimas cuatro. Lleva los mensajes del grupo y los teléfonos, pero no las sesiones ni las API keys. Sirve si se pierde el servidor.' : 'Drive no está configurado.' }}</p>
		</div>
		<div v-if="data.backups.length" class="tabla separada-arriba"><table>
			<thead><tr><th scope="col">Cuándo</th><th scope="col">Cuál</th><th scope="col" class="numero">Pesa</th></tr></thead>
			<tbody><tr v-for="b in data.backups" :key="b.nombre"><td>{{ momentoCorto(b.hecho) }}</td><td>{{ tipoDe(b.nombre) }}</td><td class="numero">{{ pesa(b.bytes) }}</td></tr></tbody>
		</table></div>
		<p v-else>Todavía no hay ninguna.</p>
		<button v-if="puede('web:servidor.copiar')" class="separada-arriba" :disabled="ocupado" @click="copiar">{{ ocupado ? 'Haciendo…' : 'Hacer una ahora' }}</button>
	</section>
</template>
