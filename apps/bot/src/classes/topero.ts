import { buscarToperoPorNombre, buscarUsuario } from "@top/core";
import DatabaseManager from "../db/database";
import { toTitleCase } from "../utils/toTitleCase";

/** Quien compite en el top. Los permisos y los baneos son del usuario (ver @top/core). */
export class Topero {
	id: number;
	name: string;
	jid: string | null;

	constructor(id: number, name: string, jid: string | null = null) {
		this.id = id;
		this.name = toTitleCase(name);
		this.jid = jid;
	}

	static async findByName(name: string): Promise<Topero | null> {
		const db = DatabaseManager.getInstance().getDB();
		const topero = buscarToperoPorNombre(db, name);
		if (!topero) return null;
		const usuario = topero.usuarioId ? buscarUsuario(db, { id: topero.usuarioId }) : null;
		return new Topero(topero.id, topero.nombre, usuario?.jid ?? null);
	}
}
