# Top Antipala

Bot de WhatsApp y web para el top antipala.

```
apps/bot        bot de WhatsApp (Baileys)
apps/web        web y su API (Nuxt)
packages/core   base de datos, permisos y reglas, compartidos por los dos
```

El bot y la web son dos contenedores que usan la misma base SQLite (`data/data.db`). No se llaman entre sí: los dos usan las funciones de `core`.

## Dónde va cada cosa

- **Reglas:** en `packages/core/src`, por tema: `personas`, `facultad`, `top`, `juntadas`, `whatsapp`, `ia`, `archivos`, `eventos`, `chat` y `servidor`. El bot y la web solo reciben, llaman a una función de `core` y muestran.
- **Cambios en la base:** agregar una migración al final de `packages/core/src/base/migraciones.ts`. Nunca editar una ya desplegada.
- **Permisos:** cada uno es una acción sobre una pantalla (`web:usuarios.banear`) o sobre un comando (`chat:guardar.audio`). Los que existen se declaran en `CATALOGO`, en `packages/core/src/personas/permisos.ts`. En la web son siempre `ver`, `crear`, `editar` y `borrar`, más alguno suelto (`banear`, `sincaptura`). Cuando lo propio y lo ajeno se controlan aparte son dos recursos: `misfinales` y `finales`. Los pide cada endpoint con `endpoint('web:usuarios.ver', ...)`, o con una lista si alcanza con uno, y cada comando en su declaración. Qué rol tiene cada uno está en la base (`roles`, `permisos` y `rol_permisos`) y se elige en la web. Una persona puede tener varios roles (`usuario_roles`).
- **Permiso nuevo:** agregarlo a `CATALOGO` con los roles que lo tienen de entrada (`para`). Aparece solo en la base y en la pantalla, sin tocar lo ya elegido. Con `en` se dice adentro de qué otra pantalla está, y también pide poder verla. Los roles creados por el owner arrancan sin él. Para sacar uno, quitarlo de ahí y borrarlo de la tabla `permisos` con una migración.
- **Comando nuevo:** agregarlo en `apps/bot/src/comandos/`, con su permiso, su ayuda y lo que hace. Devuelve la respuesta; no la manda. `/help` lo muestra solo.
- **Mandar mensajes:** siempre con `Emisor` (`apps/bot/src/whatsapp/emisor.ts`), que cuida los límites. Nunca escribir por privado a quien no escribió antes.
- **Avisos desde la web:** la web no le habla al bot. Deja el aviso en la tabla `avisos` y él lo manda cuando el riesgo está en verde.
- **Asistencia:** `packages/core/src/facultad/asistencia.ts`. En la base está solo lo que se marcó (`asistencias`). Las clases de cada día salen del horario, que guarda una versión por cada cambio, y lo que nadie marcó a tiempo se calcula como falta al leer. Para una estadística nueva, partir de `registroDeAsistencia`.
- **Archivos que sube la gente:** con `adjuntar` (`packages/core/src/archivos/adjuntos.ts`), en la misma transacción que guarda su id en la tabla de lo que prueban. El bot los pasa a Drive y borra los que ninguna tabla nombra: una tabla nueva hay que sumarla a `SUELTOS`. Se muestran con `enviarAdjunto`.
- **Awards, FIM y Pokémon:** `packages/core/src/eventos`, uno por archivo. Lo que cada uno tiene para hacer sale en el inicio desde `pendientes.ts`.
- **Estadísticas del chat:** `packages/core/src/chat`. `mensajes.ts` guarda lo que llega, `texto.ts` lo desarma en palabras y emojis, `estadisticas.ts` y `podios.ts` son las consultas. Se guarda lo de todos, por número (`chat_numeros`), y se muestra solo lo de los toperos: para eso las consultas leen de `MENSAJES`, `HORAS`, `CUENTAS` y `REACCIONES`, no de las tablas. `chat_horas` tiene los totales de cada hora y se mantiene sola, con triggers. Un podio nuevo es una línea en `podiosDelChat`: aparece solo en la pantalla. Lo que manda WhatsApp se lee en `apps/bot/src/whatsapp/estadisticas.ts`. Un chat exportado se carga con `apps/bot/src/chatExportado.ts`, que explica los pasos arriba de todo.
- **Inteligencia artificial:** `packages/core/src/ia`. `consultar.ts` es lo único que habla con los proveedores, `datos.ts` arma lo que se les cuenta y `locutor.ts` tiene el personaje y las instrucciones. Las claves se cargan en la web y están en la base (`ia_modelos`), no en `.env`. Nunca se muestran ni se registran en los logs. Para sumar un proveedor: `PROVEEDORES`, `LLAMAR` y una migración que lo acepte en la tabla.
- **Opciones de configuración:** `packages/core/src/base/config.ts`. La pantalla se arma sola a partir de ahí, menos la sección `servidor`, que se cambia en Administrar → Servidor.
- **Copias de la base:** `packages/core/src/servidor/backups.ts`. Si se agrega una tabla con claves o sesiones, sumarla a `sinSesiones`: es lo que no sale del servidor.
- **Menú:** en `apps/web/app/layouts/default.vue`. En el celular las secciones van abajo, con el dibujo que tengan en `Icono.vue`.

## Desarrollo

La web necesita Node 22.22.3 o más.

```bash
pnpm install --production=false
pnpm test
pnpm dev:bot
DB_PATH=/ruta/absoluta/data/data.db pnpm dev:web
```

`pnpm test` corre solo las pruebas que usan algo que cambió desde la última vez que pasaron, y revisa los tipos del bot y de la web si hace falta. Con un nombre (`pnpm test juntadas`) corre esas, y `pnpm test:todo` corre todas: conviene antes de publicar. Una prueba nueva se agrega sola con llamarla `algo.test.ts` en la carpeta `test`. Cómo elige está explicado en `scripts/probar.js`. Se corren en la PC: la Action de GitHub solo actualiza el VPS.

Para entrar a la web sin el bot, con la misma `DB_PATH`. Crea un usuario owner y muestra su contraseña:

```bash
DB_PATH=/ruta/absoluta/dev.db pnpm dev:login
```

Usar siempre una base de prueba. No correr el bot en dos lugares con la misma sesión de WhatsApp.

- [Comandos del bot](COMMANDS.md)
- [Deploy](DEPLOY.md)
- [Plan](PLAN.md)
- [Bitácora: qué se cambió y por qué](BITACORA.md)
