import { fechaDe, listarTorneos, tablaDelTorneo, torneoActual } from "@top/core";
import { Topero } from "./topero";
import { toTitleCase } from "../utils";
import DatabaseManager from "../db/database";

/** Cuántos días muestra /topdiario. La historia completa está en el calendario de la web. */
const ULTIMOS_TOPS = 10;

export class TopAntipala {
	private static instance: TopAntipala;

	private getDB() {
		return DatabaseManager.getInstance().getDB();
	}

	private constructor() {}

	public static getInstance(): TopAntipala {
		if (!TopAntipala.instance) {
			TopAntipala.instance = new TopAntipala();
		}
		return TopAntipala.instance;
	}

	/** `period`: "2026-1". Sin nada, el torneo en curso o el último que se jugó. */
	public async getTopAntipala(period?: string): Promise<string> {
		const db = this.getDB();
		const hoy = fechaDe(new Date());
		let torneo = torneoActual(db, hoy);
		if (period) {
			const [anio, cuatri] = period.split("-").map(Number);
			torneo = listarTorneos(db, hoy).filter((t) => t.anio === anio)[cuatri - 1] ?? null;
		}
		if (!torneo) throw new Error("❌ Ese cuatrimestre no está cargado en el calendario.");
		const titulo = `Top Antipala ${torneo.nombre} ${torneo.anio}`;
		const filas = tablaDelTorneo(db, torneo);
		if (filas.length === 0) return `📉 Todavía no hay tops en el ${titulo}.`;
		return [`🔝 ${titulo}:`, ...filas.map((f) => `${f.puesto}. ${toTitleCase(f.nombre)} (${f.puntos} pts)`)].join("\n");
	}

	public async validarUsuariosExistentes(nombres: string[]): Promise<Topero[]> {
		if (nombres.length === 0) {
			throw new Error("❌ No ha nadie en el top gil.");
		}
		const nombresLimpios = nombres.map((n) => n.trim());
		const db = this.getDB();
		const placeholders = nombresLimpios.map(() => "?").join(",");
		// COLLATE NOCASE: "juan", "Juan" y "JUAN" tienen que matchear el mismo topero
		// sin importar cómo esté guardado su nombre.
		const rows = db
			.prepare(`SELECT id, name FROM toperos WHERE name COLLATE NOCASE IN (${placeholders})`)
			.all(...nombresLimpios) as Array<{ id: number; name: string }>;

		const encontradosMap = new Map(rows.map((r) => [r.name.toLowerCase(), new Topero(r.id, r.name)]));
		const encontrados = nombresLimpios
			.map((n) => encontradosMap.get(n.toLowerCase()))
			.filter(Boolean) as Topero[];

		const faltantes = nombresLimpios.filter((n) => !encontradosMap.has(n.toLowerCase()));
		if (faltantes.length > 0) {
			throw new Error(
				`❌ Flasheaste cualquiera con: ${faltantes.join(", ")}.\nEscribi bien mogolico.`
			);
		}
		return encontrados;
	}

	public async getTopsList(): Promise<string> {
		const db = this.getDB();
		const rows = db
			.prepare(`
				SELECT d.date_top, dt.posicion, t.name
				FROM top_diario_toperos dt
				JOIN top_diarios d ON d.id = dt.top_diario_id
				JOIN toperos t ON t.id = dt.topero_id
				WHERE d.id IN (
					SELECT top_diario_id FROM top_diario_toperos p JOIN top_diarios u ON u.id = p.top_diario_id
					GROUP BY top_diario_id ORDER BY MAX(u.date_top) DESC LIMIT ?
				)
				ORDER BY d.date_top DESC, dt.posicion ASC
			`)
			.all(ULTIMOS_TOPS) as Array<{ date_top: string; posicion: number; name: string }>;

		if (rows.length === 0) {
			throw new Error("📉 No hay registros aún para el Top Antipala del día.");
		}

		const grouped: Record<string, Array<{ posicion: number; name: string }>> = {};
		for (const row of rows) {
			if (!grouped[row.date_top]) grouped[row.date_top] = [];
			grouped[row.date_top].push({ posicion: row.posicion, name: row.name });
		}

		const result = Object.entries(grouped).map(([date, entries]) => {
			const lines = entries.map((e) => `${e.posicion} ${toTitleCase(e.name)}`).join("\n");
			return `Top antipala del dia ${date}:\n${lines}`;
		});

		return result.join("\n\n");
	}
}
