/** La juntada de la dirección, en las páginas de `/juntadas/[id]`. */
export function useJuntada() {
	const id = String((useRoute().params as { id: string }).id);
	const ruta = `/api/juntadas/${id}`;
	return { id, ruta, pedido: useFetch(ruta as '/api/juntadas/:id') };
}
