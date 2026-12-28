/** Error que se le puede mostrar tal cual a la persona. */
export class ErrorDeNegocio extends Error {
	constructor(
		message: string,
		readonly status = 400
	) {
		super(message);
	}
}
