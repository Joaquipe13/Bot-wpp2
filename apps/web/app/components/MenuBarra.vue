<script setup lang="ts">
/** Un menú de la barra. Se cierra al elegir algo, al tocar afuera y con Esc. */
defineProps<{ titulo?: string; activo?: boolean }>();

const menu = ref<HTMLDetailsElement>();
const cerrar = () => menu.value?.removeAttribute('open');
const afuera = (e: Event) => !menu.value?.contains(e.target as Node) && cerrar();
function esc(e: KeyboardEvent) {
	if (e.key !== 'Escape' || !menu.value?.open) return;
	cerrar();
	menu.value.querySelector('summary')?.focus();
}
onMounted(() => {
	document.addEventListener('pointerdown', afuera);
	document.addEventListener('keydown', esc);
});
onBeforeUnmount(() => {
	document.removeEventListener('pointerdown', afuera);
	document.removeEventListener('keydown', esc);
});
</script>

<template>
	<details ref="menu" class="menu">
		<summary :class="{ activo }"><slot name="titulo">{{ titulo }}</slot></summary>
		<div class="menu-opciones" @click="cerrar"><slot /></div>
	</details>
</template>
