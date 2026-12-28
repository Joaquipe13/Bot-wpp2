import path from "path";
import { abrirBase, Db } from "@top/core";
import { RAIZ } from "../utils/raiz";

export const DB_PATH = process.env.DB_PATH || path.join(RAIZ, "data", "data.db");

// El esquema y las migraciones están en packages/core, compartidos con la web.
class DatabaseManager {
	private static instance: DatabaseManager;
	private db: Db;

	private constructor() {
		this.db = abrirBase(DB_PATH);
		console.log(`✅ SQLite conectado: ${DB_PATH}`);
	}

	public static getInstance(): DatabaseManager {
		if (!DatabaseManager.instance) {
			DatabaseManager.instance = new DatabaseManager();
		}
		return DatabaseManager.instance;
	}

	public getDB(): Db {
		return this.db;
	}
}

export default DatabaseManager;
