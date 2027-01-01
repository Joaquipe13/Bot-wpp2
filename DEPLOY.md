# Deploy — Bot WPP

Pensado para correr directamente en el host de destino (VPS en la nube, otra PC, etc.), que buildea su propia imagen.

## Requisitos en el host

- Docker Engine + Docker Compose plugin instalados

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# cerrar sesión y volver a entrar para que tome efecto el grupo
docker --version
docker compose version
```

## 1. Clonar el repo y configurar

```bash
git clone <url-del-repo> bot-wpp
cd bot-wpp
cp .env.example .env
# editar .env: DB_PATH ya apunta a /app/data/data.db; completar DRIVE_FOLDER_ID si se usa Drive
```

### Google Drive

Drive es la fuente de verdad: al arrancar, y sin dejar de contestar, el bot descarga a `./data` lo que falte o haya cambiado y borra lo que se haya sacado de Drive. Los audios van en `audios/<carpeta>/` y las imágenes en `memes/<carpeta>/`; lo que quede suelto se ignora. `/guardar`, `/crear` y `/editar` escriben en Drive y en el disco. Si Drive no responde al arrancar, sigue con lo que ya tenía descargado. Desde la web, la pestaña Archivos hace lo mismo. Los cambios hechos a mano en Drive se toman con su botón "Sincronizar con Drive" o al reiniciar (`bot reiniciar`); usá nombres en minúscula y sin espacios, si no los comandos no los encuentran.

Lo que adjunta la gente en la web va a las carpetas `finales`, `clases` y `pokemon`. Entra primero a la base y el bot lo pasa en menos de un minuto; sin Drive configurado, queda en la base. No mover ni borrar esos archivos a mano: la web los busca por su id.

1. En Google Cloud: habilitar la Google Drive API, publicar la app ("En producción", si no el permiso vence a los 7 días) y crear un cliente OAuth de tipo "App de escritorio". Guardar el JSON como `data/google-oauth.json`.
2. En una PC con navegador, con `DRIVE_FOLDER_ID` en `.env`: `pnpm install --production=false --ignore-scripts && pnpm drive:auth`. Genera `data/google-token.json`.
3. Copiar los dos archivos al VPS y dejar `data/` a nombre del usuario del contenedor (uid 1001):

```bash
# en el VPS
mkdir -p data
# en la PC
scp data/google-oauth.json data/google-token.json usuario@vps:bot-wpp/data/
# en el VPS
sudo chown -R 1001:1001 data
```

Esos archivos dan acceso a todo el Drive de la cuenta: no subirlos a git ni compartirlos. Para revocar el acceso: https://myaccount.google.com/connections

## 2. Buildear y levantar

```bash
docker compose up -d --build
```

Esto construye la imagen (compila TypeScript y el addon nativo `better-sqlite3`) y arranca el contenedor. `./data` persiste la base SQLite (incluye la sesión de WhatsApp y los memes guardados con `/guardar`) y, con Drive configurado, el espejo de los audios. `./audios` solo se usa cuando Drive está desactivado. Ambos sobreviven reinicios/actualizaciones/migraciones de host.

## 3. Primera autenticación (escanear QR)

```bash
docker compose logs -f
```

Buscá el bloque con el QR, abrí WhatsApp en el celular → Dispositivos vinculados → Vincular dispositivo → escaneá.

## 4. Comandos en el VPS

Una sola vez, para tener el comando `bot` en cualquier carpeta:

```bash
bash ~/bot-wpp/scripts/bot.sh instalar
```

```bash
bot levantar      # prende el bot
bot actualizar    # backup + git pull + rebuild
bot reiniciar     # también vuelve a sincronizar Drive
bot parar
bot logs          # logs en vivo y QR (Ctrl+C para salir)
bot estado
bot backup        # copia de la base en data/backups
```

La sesión y la base no se pierden al actualizar: viven en `data/`, fuera de la imagen. Si el build falla, sigue andando la versión anterior.

### Web

Son dos contenedores más, `web` y `proxy` (HTTPS automático con Caddy), con la misma base que el bot. Se activan una sola vez, agregando esto al `.env` del VPS:

```bash
COMPOSE_PROFILES=web
WEB_DOMINIO=el-dominio-de-la-web
```

El dominio tiene que apuntar al VPS y los puertos 80 y 443 tienen que estar abiertos. Desde ahí, `bot actualizar` también actualiza la web. El proxy se configura en `apps/web/Caddyfile`; si se edita, hay que correr `docker compose up -d --force-recreate proxy`. Para cambiar de dominio, editar `WEB_DOMINIO` y correr `bot levantar`; todos tienen que volver a iniciar sesión.

La base se migra sola al arrancar. `bot actualizar` hace un backup antes.

## 5. Deploy automático desde GitHub

`.github/workflows/deploy.yml` ejecuta `bot actualizar` en el VPS con cada push a `main` (salvo que solo cambien archivos `.md`) o a mano desde Actions → Deploy al VPS → Run workflow.

Usa una llave SSH propia que solo puede ejecutar ese comando. En `~/.ssh/authorized_keys` del VPS va así, en una línea:

```
command="/root/bot-wpp/scripts/bot.sh actualizar",restrict ssh-ed25519 AAAA... github-deploy
```

Secretos del repo (Settings → Secrets and variables → Actions):

- `VPS_DESTINO`: `ssh://usuario@ip:puerto`
- `VPS_LLAVE`: la llave privada completa
- `VPS_HUELLA`: la línea `ssh-ed25519` del VPS en `known_hosts`

El repo es público y los logs de Actions también: `bot.sh actualizar` no tiene que mostrar los logs del bot, que pueden incluir el QR.

Alternativa sin GitHub Actions: `scripts/auto-deploy.sh` por cron. Usar una sola de las dos.

## 6. Auditoría de recursos (para dimensionar el VPS)

`scripts/resource-monitor.sh` toma una foto de `docker stats` (CPU, memoria, red, disco) y la agrega a un CSV. Corriéndolo por cron cada 1-5 minutos durante unos días de uso real (con gente mandando audios/imágenes, no solo en reposo), queda un historial que sirve para decidir si el plan de VPS que elegiste alcanza o se queda corto.

```bash
chmod +x scripts/resource-monitor.sh
crontab -e
```

Agregá (junto a la línea de auto-deploy si ya la tenés):

```
*/5 * * * * /home/tu_usuario/bot-wpp/scripts/resource-monitor.sh
```

Los datos quedan en `logs/resource-usage.csv` (columnas: timestamp, cpu_perc, mem_usage, mem_perc, net_io, block_io, pids). Para ver las 5 muestras con mayor % de memoria usada:

```bash
sort -t',' -k4 -n -r logs/resource-usage.csv | head -5
```

O simplemente abrí el CSV en una planilla (Excel, Google Sheets) para graficarlo. Si ves que el `mem_perc` anda cerca del 100% seguido, es momento de subir el `mem_limit` en `docker-compose.yml` o de pasar a un plan de VPS con más RAM.

## Comandos útiles

```bash
docker compose logs -f          # logs en tiempo real
docker compose restart          # reiniciar
docker compose stop             # detener
docker stats bot-wpp            # uso de recursos
docker exec -it bot-wpp sh      # entrar al contenedor
docker compose ps               # estado
```

## Backup de datos

El bot hace una copia por día en `data/backups`, a partir de las 5, y guarda las de la última semana (`diario-AAAA-MM-DD.db.gz`). Además, `bot backup` y `bot actualizar` hacen otra en el momento (`auto-…`), de las que quedan las últimas tres. Se pueden hacer con el bot prendido. Incluyen la sesión de WhatsApp y las API keys, así que no hay que compartirlas.

Para volver a una: `bot parar`, descomprimirla con `gunzip -c data/backups/<copia>.db.gz > data/data.db`, borrar `data/data.db-wal` y `data/data.db-shm`, `chown 1001:1001 data/data.db` y `bot levantar`.

Todas están en el mismo disco que la base. Con "Guardar también una copia en Drive" (apagado hasta que el owner lo prenda) sube además una por semana, sin las sesiones ni las API keys, y quedan las últimas cuatro.

No copiar solo `data.db`: los últimos datos pueden estar todavía en `data.db-wal`.

## Resultados de los awards

La web no los muestra hasta que el owner los publica. Con la votación cerrada, esto da los ternados de cada categoría con sus puntos:

```bash
docker exec bot-wpp node -e 'const c=require("/app/packages/core");console.log(JSON.stringify(c.resultadosDeAwards(c.abrirBase(process.env.DB_PATH),c.fechaDe(new Date())),null,2))'
```

Para abrir los votos a mano: la tabla `awards` tiene la clave de cada edición en `clave` y cómo se descifran en `metodo`. Los votos están en `award_votos`.

## Sesión de WhatsApp

Las credenciales de Baileys se guardan en la tabla `auth_state` de la misma base SQLite (no en archivos sueltos). Al arrancar, el bot intenta reconectar con la sesión guardada en `./data/data.db`; si no hay sesión válida (primera vez, o si cerraste la sesión desde el celular), vuelve a mostrar el QR en `docker compose logs -f` automáticamente — no hace falta borrar nada a mano.

Si la conexión se corta, el bot espera cada vez más entre intentos, hasta cinco minutos. Si WhatsApp baneó o bloqueó el número, no insiste: queda detenido, la web lo muestra en Administrar → WhatsApp y hay que mirar el teléfono antes de correr `bot reiniciar`. No reiniciarlo muchas veces seguidas: insistir puede alargar el baneo.

## Notas

- Límite de memoria del contenedor: 950 MB (configurable en `docker-compose.yml`).
- Si el host no tiene recursos suficientes para buildear (CPU/RAM muy limitados), se puede buildear en otra máquina con `docker build --platform linux/amd64 -t bot-wpp .`, exportar con `docker save bot-wpp | gzip > bot-wpp.tar.gz`, transferir y cargar con `docker load < bot-wpp.tar.gz` en el destino — ahí sí usar `docker compose up -d` sin `--build`.
