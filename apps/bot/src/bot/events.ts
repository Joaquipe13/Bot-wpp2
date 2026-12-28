import { WASocket, proto, DisconnectReason } from "@whiskeysockets/baileys";
import qrcode from "qrcode-terminal";
import QRCode from "qrcode";
import fs from "fs/promises";
import path from "path";
import { banearHasta, esOwner, estaBaneado, leerConfig, LimiteComandos } from "@top/core";
import { topDiarioCommand, helpAudioCommand, helpImagenCommand, statsToperoCommand, cuentaCommand } from "../commands";
import { TopAntipala, Commands, ComandoUso } from "../classes";
import { handleCommand, normalizeJid, removeAccents } from "../utils";
import DatabaseManager, { DB_PATH } from "../db/database";

const topAntipala = TopAntipala.getInstance();
const limite = new LimiteComandos();
const QR_PATH = path.join(path.dirname(DB_PATH), "qr.png");

function getDisconnectCode(error: unknown): number | undefined {
	if (error == null || typeof error !== "object") return undefined;
	const output = (error as { output?: unknown }).output;
	if (output == null || typeof output !== "object") return undefined;
	const statusCode = (output as { statusCode?: unknown }).statusCode;
	return typeof statusCode === "number" ? statusCode : undefined;
}

function getMessageText(msg: proto.IWebMessageInfo): string {
	return (
		msg.message?.conversation ||
		msg.message?.extendedTextMessage?.text ||
		msg.message?.imageMessage?.caption ||
		msg.message?.videoMessage?.caption ||
		""
	).trim();
}

function getSenderId(msg: proto.IWebMessageInfo): string {
	return normalizeJid(msg.key?.participant || msg.key?.remoteJid);
}

// El id de WhatsApp puede ser un LID (no es el teléfono); el número viene aparte.
function getSenderPhone(msg: proto.IWebMessageInfo): string | null {
	const key = msg.key as { participant?: string; participantAlt?: string; remoteJid?: string; remoteJidAlt?: string };
	const jid = [key.participantAlt, key.participant, key.remoteJidAlt, key.remoteJid].find((j) =>
		j?.endsWith("@s.whatsapp.net")
	);
	return jid ? normalizeJid(jid) : null;
}

/** Banea si se pasó del límite de comandos. Devuelve el aviso, que se manda una sola vez. */
function controlarAbuso(userId: string): string | null {
	const db = DatabaseManager.getInstance().getDB();
	const { limiteComandos, ventanaMinutos, baneoMinutos } = leerConfig(db);
	const usuario = Commands.usuario(userId);
	if (usuario && esOwner(usuario)) return null;
	if (!limite.registrar(userId, limiteComandos, ventanaMinutos * 60_000)) return null;

	banearHasta(db, Commands.usuarioOCrear(userId).id, new Date(Date.now() + baneoMinutos * 60_000));
	return `🚫 Mandaste demasiados comandos. Quedás baneado por ${baneoMinutos} minutos y hasta entonces no te voy a responder.`;
}

type MensajeContenido = Parameters<WASocket["sendMessage"]>[1];
type MensajeOpciones = Parameters<WASocket["sendMessage"]>[2];

async function enviarMensaje(
	sock: WASocket,
	jid: string,
	content: MensajeContenido,
	options?: MensajeOpciones
): Promise<void> {
	await sock.sendMessage(jid, content, options);
}

export async function registerSocketEvents(
	sock: WASocket,
	reconnect: () => Promise<void>,
	clearAuthState: () => void
): Promise<void> {
	sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
		if (qr) {
			qrcode.generate(qr, { small: true });
			try {
				await QRCode.toFile(QR_PATH, qr);
				console.log(`📷 QR también guardado como imagen en: ${QR_PATH}`);
			} catch (error) {
				console.error("⚠️ No se pudo guardar el QR como imagen:", error);
			}
		}

		if (connection === "close") {
			const code = getDisconnectCode(lastDisconnect?.error);
			if (code === DisconnectReason.loggedOut) {
				console.error("❌ Sesión cerrada. Generando un QR nuevo para reautenticar...");
				clearAuthState();
			} else {
				console.warn(`⚠️ Conexión cerrada (código: ${code}). Intentando reconectar...`);
			}
			await reconnect();
		} else if (connection === "open") {
			console.log("🔐 Autenticado con éxito. Bot listo.");
			await fs.unlink(QR_PATH).catch(() => {});
		}
	});

	sock.ev.on("messages.upsert", async ({ messages, type }) => {
		if (type !== "notify") return;

		for (const msg of messages) {
			if (!msg.message || msg.key.fromMe) continue;

			const body = getMessageText(msg);
			if (!body) continue;

			const bodyLower = body.toLowerCase();
			// "top antipala del dia" también dispara con tilde ("día"); se compara
			// sin acentos para no tener que repetir el chequeo dos veces.
			const bodySinAcentos = removeAccents(bodyLower);
			const userId = getSenderId(msg);
			const replyJid = msg.key.remoteJid!;

			try {
				const esTop = bodySinAcentos.startsWith("top antipala del dia");
				if (!esTop && !bodyLower.startsWith("/")) continue;

				const usuario = Commands.usuario(userId);
				// A los baneados y desactivados no se les responde nada.
				if (usuario && (estaBaneado(usuario) || usuario.estado === "inactivo")) continue;

				const [primera, codigo] = bodyLower.split(/\s+/);
				const esCuenta = primera === "/login" || primera === "/register";
				const { soloRegistrados } = leerConfig(DatabaseManager.getInstance().getDB());
				if (soloRegistrados && usuario?.estado !== "activo" && !esCuenta) continue;

				const aviso = controlarAbuso(userId);
				if (aviso) {
					await enviarMensaje(sock, replyJid, { text: aviso }, { quoted: msg });
					continue;
				}

				if (esCuenta) {
					let respuesta: string;
					try {
						const { texto, privado } = cuentaCommand(codigo, {
							jid: userId,
							telefono: getSenderPhone(msg),
							nombre: msg.pushName,
						});
						respuesta = texto;
						if (privado && replyJid.endsWith("@g.us")) {
							await enviarMensaje(sock, msg.key.participant!, { text: texto });
							respuesta = "📩 Te mandé el link por privado.";
						}
					} catch (error: any) {
						respuesta = error.message || "❌ No se pudo completar. Probá de nuevo.";
					}
					await enviarMensaje(sock, replyJid, { text: respuesta }, { quoted: msg });
					continue;
				}

				if (esTop) {
					try {
						Commands.exigir(userId, "chat:topdiario.cargar");
						await topDiarioCommand(bodyLower, topAntipala);
						const reply = await topAntipala.getTopAntipala();
						console.log("📊 Top Antipala del día registrado.");
						await enviarMensaje(sock, replyJid, { text: reply }, { quoted: msg });
					} catch (error: any) {
						try {
							await enviarMensaje(
								sock,
								replyJid,
								{ text: error.message || "❌ Error al procesar el top." },
								{ quoted: msg }
							);
						} catch (sendError: any) {
							console.error("⚠️ No se pudo avisar el error (conexión caída):", sendError);
						}
					}
					continue;
				}

				if (bodyLower.startsWith("/")) {
					try {
						
						const commandArgs = bodyLower.trim().split(/\s+/);
						const command = Commands.resolveAlias(commandArgs[0].slice(1));
						if (command === "help") {
							ComandoUso.registrar(userId, replyJid, "help");
							let helpMessage: string;
							if (commandArgs[1] === "audio") {
								try {
									Commands.exigir(userId, "chat:audio.usar");
									helpMessage = await helpAudioCommand(commandArgs[2]);
								} catch (error: any) {
									helpMessage = error.message || "❌ Error al obtener la ayuda de /audio.";
								}
							} else if (commandArgs[1] === "imagen") {
								try {
									Commands.exigir(userId, "chat:imagen.usar");
									helpMessage = await helpImagenCommand(commandArgs[2]);
								} catch (error: any) {
									helpMessage = error.message || "❌ Error al obtener la ayuda de /imagen.";
								}
							} else if (commandArgs[1]) {
								const otroComando = Commands.resolveAlias(commandArgs[1]);
								try {
									Commands.exists(otroComando);
									helpMessage = Commands.getUsage(otroComando);
								} catch (error: any) {
									helpMessage = error.message || `❌ Error al obtener la ayuda de /${otroComando}.`;
								}
							} else {
								helpMessage = Commands.getInstance().help(userId);
							}
							await enviarMensaje(sock, replyJid, { text: helpMessage }, { quoted: msg });
							continue;
						}
						if (Commands.isRegistered(command)) {
							Commands.exigirComando(userId, command);
							const contextInfo = msg.message?.extendedTextMessage?.contextInfo;
							const quotedMessage = contextInfo?.quotedMessage;
							const quotedFromBot = normalizeJid(contextInfo?.participant) === normalizeJid(sock.user?.id);
							const mentionedJid = normalizeJid(contextInfo?.mentionedJid?.[0]);
							const result = await handleCommand(command, bodyLower, quotedMessage, quotedFromBot, userId, body, mentionedJid, msg.message, getSenderPhone(msg));
							ComandoUso.registrar(userId, replyJid, command);
							const ahora = new Date();
							const hora = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
							const nombreTopero = usuario ? Commands.nombreDe(usuario) : null;
							console.log(`${hora} ${userId}${nombreTopero ? ` [${nombreTopero}]` : ""} {${replyJid}}\n🔍 Comando ejecutado: ${command}`);
							try {
								if (result.type === "text") {
									await enviarMensaje(
										sock,
										replyJid,
										{ text: result.payload },
										{ quoted: msg }
									);
								} else if (result.type === "audio") {
									await enviarMensaje(
										sock,
										replyJid,
										{
											audio: result.payload.buffer,
											mimetype: "audio/ogg; codecs=opus",
											ptt: true,
										},
										{ quoted: msg }
									);
								} else if (result.type === "image") {
									await enviarMensaje(
										sock,
										replyJid,
										{
											image: result.payload.buffer,
											mimetype: result.payload.mimetype,
										},
										{ quoted: msg }
									);
								} else if (result.type === "sticker") {
									await enviarMensaje(
										sock,
										replyJid,
										{
											sticker: result.payload.webp,
											isAnimated: result.payload.animado,
											width: 512,
											height: 512,
											sound: result.payload.sonido,
										},
										{ quoted: msg }
									);
								}
							} catch (sendError: any) {
								console.error("⚠️ Falló el envío de audio/imagen (conexión inestable):", sendError);
							}
						} else {
							// No es un comando registrado: puede ser el nombre de un topero
							// (ej: /choco), consultando sus estadísticas de uso en este grupo.
							const stats = await statsToperoCommand(command, replyJid);
							if (stats === null) {
								Commands.exists(command);
							} else {
								Commands.exigir(userId, "chat:estadisticas.usar");
								await enviarMensaje(sock, replyJid, { text: stats }, { quoted: msg });
							}
						}
					} catch (error: any) {
						try {
							await enviarMensaje(
								sock,
								replyJid,
								{ text: error.message || "❌ Error al procesar el comando." },
								{ quoted: msg }
							);
						} catch (sendError: any) {
							console.error("⚠️ No se pudo avisar el error (conexión caída):", sendError);
						}
					}
				}
			} catch (error: any) {
				console.error("💥 Error no capturado:", error);
				console.error("Mensaje que causó el error:", body);
				try {
					await enviarMensaje(
						sock,
						replyJid,
						{ text: error.message || "❌ Ocurrió un error inesperado." },
						{ quoted: msg }
					);
				} catch {}
			}
		}
	});
}
