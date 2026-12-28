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

/** Tope de intentos por clave (persona, IP) en una ventana móvil. Vive en memoria. */
export class LimiteIntentos {
	private readonly intentos = new Map<string, number[]>();

	constructor(
		private readonly maximo: number,
		private readonly ventanaMs: number
	) {}

	/** Anota el intento y devuelve false si ya no le quedaban. */
	permitir(quien: string, ahora = Date.now()): boolean {
		if (this.intentos.size > 10_000) this.limpiar(ahora);
		const recientes = (this.intentos.get(quien) ?? []).filter((t) => t > ahora - this.ventanaMs);
		const permitido = recientes.length < this.maximo;
		if (permitido) recientes.push(ahora);
		this.intentos.set(quien, recientes);
		return permitido;
	}

	olvidar(quien: string): void {
		this.intentos.delete(quien);
	}

	private limpiar(ahora: number): void {
		for (const [quien, usos] of this.intentos) {
			if ((usos.at(-1) ?? 0) <= ahora - this.ventanaMs) this.intentos.delete(quien);
		}
	}
}
