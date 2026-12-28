/** Cuenta comandos por persona en una ventana móvil. Vive en memoria: reiniciar lo pone en cero. */
export class LimiteComandos {
	private readonly usos = new Map<string, number[]>();

	/** Anota un uso y devuelve true si con ese se pasó del límite (y vuelve a empezar). */
	registrar(quien: string, limite: number, ventanaMs: number, ahora = Date.now()): boolean {
		if (limite <= 0) return false;
		const recientes = (this.usos.get(quien) ?? []).filter((t) => t > ahora - ventanaMs);
		recientes.push(ahora);
		if (recientes.length > limite) {
			this.usos.delete(quien);
			return true;
		}
		this.usos.set(quien, recientes);
		return false;
	}
}
