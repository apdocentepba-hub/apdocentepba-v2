# AlertasAPD — vínculo seguro de Telegram (candidato)

- **Fecha:** 2026-12-04
- **Rama:** `lab/alertasapd-telegram-secure-link-20261204`
- **Base:** `integration/apd-stabilization-offline-20261127`
- **Commit base:** `6b420267831d75f716daed0cda40ad789caa94ff`
- **Objetivo:** componer helpers y SQL candidate existentes en un adapter aislado para `POST /api/telegram/link` y consumo del webhook; no instalar ni desplegar.
- **Estado:** candidato de laboratorio; no conectado a frontend, a runtime activo ni a servicios reales.

## Trabajo y archivos

Archivos añadidos/modificados únicamente en esta rama:

- `scripts/build-apd-telegram-secure-link-candidate.mjs` — factory de adapter candidate que compone los helpers, intercepta emisión/webhook, y elimina del status el enlace legacy por UUID.
- `scripts/test-apd-telegram-secure-link-integration.mjs` — pruebas de integración offline del endpoint, webhook y wrapper/base Worker hash-pinned.
- `docs/lab-reports/alertasapd-telegram-secure-link-20261204.md` — este informe.

Sin cambios a `worker-live/worker_hotfix.js`, frontend, SQL, los helpers unitarios preexistentes ni otros branches. El adapter no invoca red: delega `rpc`, autenticación, secreto, nombre del bot y `baseFetch` que debe inyectar quien lo integre.

## Decisiones de integración

- **Endpoint propuesto para frontend:** `POST /api/telegram/link`. El caller debe enviar su sesión en `Authorization: Bearer …`; el factory delega a un autenticador inyectado. El integrador debe conectarlo a la comprobación server-side de sesión activa (por ejemplo `getSessionUserByBearer`), no a un UUID suministrado por cliente.
- La respuesta entrega el link y expiración de 300 segundos, con `Cache-Control: private, no-store`. Los helpers generan 32 bytes aleatorios y mandan al RPC sólo el SHA-256 hexadecimal. Se agregó preflight OPTIONS y CORS para autorización/header JSON.
- El status `GET /api/telegram/status` sigue consultando el Worker base para conservar estado, pero el adapter elimina siempre `bot_link` heredado y devuelve `link_endpoint: /api/telegram/link`. Esto evita ofrecer un nuevo vínculo con UUID mientras la UI se migra.
- El webhook propuesto es `POST /api/telegram/webhook`. Si el mensaje es un comando `/start` (incluye variante `/start@bot`), el adapter lo intercepta antes de delegar: valida secreto, chat privado y correspondencia `from.id === chat.id`; el helper acepta sólo token opaco de 43 caracteres y envía digest/chat ID al RPC. Así un UUID heredado nunca cae en el handler de vinculación legacy.
- Actualizaciones que no sean `/start` siguen delegándose al `baseFetch` inyectado. Las demás rutas también se delegan sin cambios.
- `GET` a `/api/telegram/link` responde 405. La composición está marcada explícitamente candidate-only y no actualiza automáticamente el Worker.

## SQL y límites de privilegios

Se conserva sin cambios `docs/sql/APD_TELEGRAM_VERIFIED_LINK_CANDIDATE.sql`. Su consumo se apoya en RPC transaccional, lock por usuario, challenge con expiración y borrado/consumo, y claves únicas para evitar reasignación de chat/cuenta. Las funciones usan `SECURITY INVOKER`, `search_path=''` y ejecución acotada a `service_role`; las tablas candidate revocan permisos públicos/cliente y conceden sólo operaciones necesarias a `service_role`.

**Bloqueo previo a cualquier uso real:** la función hace `SELECT … FOR UPDATE` sobre `public.users`. En PostgreSQL, el rol que ejecuta necesita permisos suficientes sobre esa tabla (el SQL ya lo advierte). No validé que el privilegio efectivo de `service_role` incluya el permiso requerido, ni probé RLS, PostgREST/RPC, transacciones, concurrencia o grants en PostgreSQL 17. No se aplicó la migración. Revisar también que el wrapper RPC use la llave de backend sólo del lado servidor y mantenga el `user_id` ligado a la sesión autenticada.

## Pruebas y resultados

TDD aplicado al adapter:

1. Agregué primero el test de integración y lo ejecuté antes de crear el factory: falló con `ERR_MODULE_NOT_FOUND` para `build-apd-telegram-secure-link-candidate.mjs`, como se esperaba.
2. La primera ejecución posterior a la composición reveló un import con nombre de factory incorrecto en el test; corregí el test, tras lo cual pasaron los seis tests existentes.
3. Agregué prueba de preflight antes de ajustar el adapter. Falló correctamente: `OPTIONS` retornaba 405, esperado 204. Añadí respuesta CORS OPTIONS y el test quedó verde.
4. Extendí la prueba para importar el wrapper candidate real `worker_telegram_hotfix.js` y llamar su base real a través del adapter. La suite verifica los 14 Git blob SHA-1 del cierre de imports (wrapper, base y módulos transitivos) contra los valores del commit base de integración `6b420267831d75f716daed0cda40ad789caa94ff`.
5. La integración usa `GET /api/pid-listados`, handler determinista del Worker base que no toca DB ni proveedor. En esa prueba se reemplaza `globalThis.fetch` por una función que falla; llamadas de red observadas: 0. Emisión y consumo usan sólo el RPC en memoria de la fixture.
6. Añadí regresión de status con `worker_telegram_hotfix.js` real. Falló porque devolvía `https://t.me/fixture_bot?start=<UUID>`. Ajusté adapter para quitar `bot_link` y ofrecer sólo `link_endpoint`. El test entrega respuestas PostgREST sintéticas por un fetch stub a URLs `.invalid`; ninguna llamada llegó a red ni a DB real.
7. La primera ejecución de la extensión detectó sintaxis inválida en la fixture de `baseFetch`, luego una codificación incorrecta del separador NUL al verificar Git blob hash; corregí el test. La primera corrección del adapter de status dejó el helper sin insertar y falló con `ReferenceError`; agregué el helper y revalidé. No requirió cambios a SQL ni runtime.
8. Ejecución offline final con Node `v24.14.0`:
   - `rtk node --check build-apd-telegram-secure-link-candidate.mjs` — PASS.
   - `rtk node --check test-apd-telegram-secure-link-integration.mjs` — PASS.
   - `rtk node --test test-apd-telegram-secure-link-integration.mjs test-apd-telegram-link-candidate.mjs` — **17/17 PASS** (7 helpers, 7 adapter, 2 base/hash, 1 sanitización status).
   - La fixture de RPC es memoria local; no prueba atomicidad real ni concurrencia PostgreSQL.
- No ejecuté SQL, browser, workflows/Actions, llamadas a Telegram/Supabase, envío de mensajes, deploy ni pruebas contra cuenta/recipient real. No accedí a secretos.
- La base ejecutada es el grafo de módulos candidato de la rama integration, no el snapshot `worker-live/worker_hotfix.js` ni una instancia desplegada.

## Riesgos y pendientes

1. Montar el adapter en la composición candidata de runtime, sin tocar ni desplegar `worker-live`; la UI debe dejar de usar `bot_link` de status y solicitar `/api/telegram/link`.
2. En la composición candidata, inyectar sólo validador de sesión activa y RPC server-side; probar sesión ausente, vencida e inactiva en el wrapper final. El handler de status base aún conserva su lógica auth existente; esta tarea no la modificó.
3. Ejecutar el SQL candidate en stage aislado PostgreSQL 17/Supabase local: permisos de `service_role` para row lock en `users`, grants/RLS, persistencia, atomicidad, replay y carreras de consumo/emisión.
4. Confirmar configuración obligatoria del webhook secret en el entorno destino sin imprimir ni compartir su valor.
5. Añadir prueba de integración al workflow offline autorizado cuando el coordinador determine el stage correspondiente. No se dispararon Actions.
6. Verificar con el frontend el manejo de CORS, expiración, errores 401/503 y la instrucción de abrir Telegram.

## Cobertura verificable

- **Protocolo/helper + adapter + base Worker candidate hash-pinned + sanitización status: 17/17 tests PASS.**
- **Regresión del bypass legacy:** probada; `/start <UUID>` devuelve 400 y no llama RPC ni base Worker. El status candidate ya no publica el enlace legacy con UUID y anuncia `/api/telegram/link`.
- **Delegación:** probada contra `worker_telegram_hotfix.js` y su dependencia base en ruta estática; el test bloquea `fetch` y confirma cero llamadas de red.
- **RPC/SQL real, Telegram, UI y Worker activo: sin validar.** Los stubs no certifican privilegios, atomicidad real ni despliegue.
- **Avance verificable:** integración offline del adapter alrededor del wrapper/base candidate terminada; falta montar el adapter en runtime candidate, validar SQL en stage y alinear frontend. No está listo para deploy.

## Reversión

Eliminar los archivos añadidos `scripts/build-apd-telegram-secure-link-candidate.mjs`, `scripts/test-apd-telegram-secure-link-integration.mjs` y este informe de esta rama. No hay cambio de runtime/DB que revertir.
