#!/usr/bin/env bash
# Comandos del bot en el VPS. Uso: bot <comando>
# Con "bot instalar" queda disponible desde cualquier carpeta.
set -euo pipefail

REPO="$(cd "$(dirname "$(readlink -f "$0")")/.." && pwd)"
cd "$REPO"

ayuda() {
	cat <<'FIN'
Uso: bot <comando>

  levantar     prende el bot (y la web, si está activada)
  actualizar   hace un backup, baja lo último de GitHub y lo vuelve a levantar
  reiniciar    reinicia el bot (también vuelve a sincronizar Drive)
  parar        apaga el bot
  logs         muestra los logs en vivo (se sale con Ctrl+C) y el QR si hace falta
  estado       muestra si está prendido, la versión y el espacio en disco
  backup       guarda una copia de la base en data/backups
FIN
}

backup() {
	[ -f data/data.db ] || { echo "Todavía no hay base, no hay nada que copiar."; return; }
	local archivo
	archivo="auto-$(date +%F-%H%M%S).db"
	mkdir -p data/backups
	chown 1001:1001 data/backups
	chmod 700 data/backups
	# .backup y no cp: los últimos datos pueden estar todavía en data.db-wal
	docker compose run --rm -T --no-deps --entrypoint sqlite3 bot-wpp \
		/app/data/data.db ".backup '/app/data/backups/$archivo'" </dev/null
	[ -s "data/backups/$archivo" ] || { echo "❌ No se pudo hacer el backup."; return 1; }
	gzip "data/backups/$archivo"
	chown 1001:1001 "data/backups/$archivo.gz"
	# Quedan los últimos 3. Además, el bot hace uno por día y guarda los de la última semana.
	ls -1t data/backups/auto-*.db* | tail -n +4 | xargs -r rm --
	echo "✅ Backup: data/backups/$archivo.gz"
}

# No muestra los logs del bot: esta salida también se ve en GitHub Actions, que es
# pública, y los logs pueden tener el QR para vincular WhatsApp.
verificar() {
	# Si en este rato se reinició solo, es que se está cayendo.
	local reinicios
	reinicios="$(docker inspect -f '{{.RestartCount}}' bot-wpp)"
	echo "Esperando a que arranque..."
	sleep 15
	if [ "$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' bot-wpp)" != "running $reinicios" ]; then
		echo "❌ El bot no quedó andando. Mirá el error con: bot logs"
		return 1
	fi
	if docker compose ps --services | grep -qx web; then
		if ! docker compose exec -T web wget -qO /dev/null http://127.0.0.1:3000/login </dev/null; then
			echo "❌ La web no responde. Mirá el error con: docker compose logs web"
			return 1
		fi
		echo "✅ Web andando"
	fi
	echo "✅ Bot andando, versión $(git log -1 --format='%h %s')"
}

actualizar() {
	mkdir -p logs
	exec 9>logs/deploy.lock
	flock -n 9 || { echo "Ya hay una actualización en curso."; exit 1; }

	if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
		echo "❌ Hay archivos del repo modificados a mano en el VPS. No actualizo para no pisarlos:"
		git status --short --untracked-files=no
		exit 1
	fi

	backup
	git pull --ff-only origin main
	# Si el build falla, el bot anterior sigue andando.
	docker compose up -d --build
	verificar
	docker image prune -f >/dev/null
	# Lo que guarda para compilar más rápido la próxima vez, hasta 1 GB
	docker builder prune -f --max-used-space 1GB >/dev/null
}

estado() {
	docker compose ps
	echo
	echo "Versión: $(git log -1 --format='%h %s')"
	df -h / | tail -1 | awk '{print "Disco: " $3 " usados de " $2 " (" $5 ")"}'
}

# Dentro de main() para que bash lea el archivo entero antes de que git pull lo cambie.
main() {
	case "${1:-}" in
		levantar) docker compose up -d && verificar ;;
		actualizar) actualizar ;;
		reiniciar) docker compose restart bot-wpp && verificar ;;
		parar) docker compose stop bot-wpp ;;
		logs) docker compose logs -f --tail 100 bot-wpp ;;
		estado) estado ;;
		backup) backup ;;
		instalar) ln -sfn "$REPO/scripts/bot.sh" /usr/local/bin/bot && echo "✅ Listo, ya podés usar: bot estado" ;;
		*) ayuda ;;
	esac
	exit
}

main "$@"
