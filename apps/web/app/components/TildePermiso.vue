<script setup lang="ts">
defineProps<{ permiso: { titulo: string; detalle?: string }; puesto: boolean; fijo: boolean }>();
const emit = defineEmits<{ cambiar: [si: boolean] }>();
</script>

<template>
	<label class="tilde">
		<input type="checkbox" :checked="puesto" :disabled="fijo" @change="emit('cambiar', ($event.target as HTMLInputElement).checked)" />
		<span>{{ permiso.titulo }}<small v-if="permiso.detalle" class="ayuda">{{ permiso.detalle }}</small></span>
	</label>
</template>
