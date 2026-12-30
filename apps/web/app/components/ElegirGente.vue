<script setup lang="ts">
/** Casillas con nombres que se guardan al tocarlas. */
defineProps<{ gente: Array<{ id: number; nombre: string; esta: boolean; nota?: string; fijo?: boolean }>; ocupado: boolean; titulo: string }>();
const emit = defineEmits<{ cambiar: [id: number, esta: boolean] }>();
</script>

<template>
	<div class="pinceles" role="group" :aria-label="titulo">
		<label v-for="p in gente" :key="p.id" class="pincel">
			<input type="checkbox" :checked="p.esta" :disabled="ocupado || p.fijo" @change="emit('cambiar', p.id, ($event.target as HTMLInputElement).checked)" />{{ p.nombre }}<span v-if="p.nota" class="ayuda">{{ p.nota }}</span>
		</label>
	</div>
</template>
