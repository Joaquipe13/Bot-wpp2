# Top Antipala

Bot de WhatsApp y web para el top antipala.

```
apps/bot        bot de WhatsApp (Baileys)
apps/web        web y su API (Nuxt)
packages/core   base de datos, permisos y reglas, compartidos por los dos
```

El bot y la web son dos contenedores que usan la misma base SQLite (`data/data.db`). No se llaman entre sí: los dos usan las funciones de `core`.

## Dónde va cada cosa

- **Cambios en la base:** agregar una migración al final de `packages/core/src/db.ts`. Nunca editar una ya desplegada.
- **Permisos:** cada uno es una acción sobre una pantalla (`web:usuarios.banear`) o sobre un comando (`chat:guardar.audio`). Los que existen se declaran en `CATALOGO`, en `packages/core/src/permisos.ts`. Los pide cada endpoint con `endpoint('web:usuarios.ver', ...)` y cada comando en `apps/bot/src/classes/commands.ts`. Qué rol tiene cada uno está en la base (`roles`, `permisos` y `rol_permisos`) y se elige en la web. Una persona puede tener varios roles (`usuario_roles`).
- **Permiso nuevo:** agregarlo a `CATALOGO` con los roles que lo tienen de entrada (`para`). Aparece solo en la base y en la pantalla, sin tocar lo ya elegido. Los roles creados por el owner arrancan sin él. Para sacar uno, quitarlo de ahí y borrarlo de la tabla `permisos` con una migración.
- **Reglas del top:** `packages/core/src/calcularTop.ts`.
- **Audios, imágenes y stickers (Drive y disco):** `packages/core/src/archivos/`.
- **Opciones de configuración:** `packages/core/src/config.ts`. La pantalla se arma sola a partir de ahí.

## Desarrollo

La web necesita Node 22.22.3 o más.

```bash
pnpm install --production=false
pnpm test
pnpm dev:bot
DB_PATH=/ruta/absoluta/data/data.db pnpm dev:web
```

Para entrar a la web sin el bot, con la misma `DB_PATH`. Crea un usuario owner y muestra su contraseña:

```bash
DB_PATH=/ruta/absoluta/dev.db pnpm dev:login
```

Usar siempre una base de prueba. No correr el bot en dos lugares con la misma sesión de WhatsApp.

- [Comandos del bot](COMMANDS.md)
- [Deploy](DEPLOY.md)
- [Plan de la web](PLAN.md)
