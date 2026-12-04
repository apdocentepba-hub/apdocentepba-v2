# AlertasAPD — vínculo seguro de Telegram (candidato aislado)

- **Fecha:** 2026-12-04
- **Rama:** `lab/alertasapd-telegram-secure-link-20261204`
- **Base:** `integration/apd-stabilization-offline-20261127`
- **Commit base verificado:** `6b420267831d75f716daed0cda40ad789caa94ff`
- **Objetivo:** montar el protocolo de vínculo de un solo uso en un wrapper de Worker candidato separado del Worker live. Sin deploy, migración, cambios frontend, producción, servicios reales ni Actions.
- **Estado:** candidato offline; no listo para integración en runtime ni deploy.

## Trabajo y archivos

En esta rama, respecto de la base, hay cinco archivos añadidos:

- `scripts/apd-telegram-secure-link-worker-candidate.mjs` — wrapper candidato de autenticación, entitlement, RPC allowlist y delegación. No importa ni exporta un Worker raw por defecto; exige `baseWorker.privateChannelsHardened === true` por inyección.
- `scripts/build-apd-telegram-secure-link-candidate.mjs` — adapter de endpoints `POST /api/telegram/link` y `POST /api/telegram/webhook`; status sanitizado y delegación de rutas restantes.
- `scripts/test-apd-telegram-secure-link-worker-candidate.mjs` — pruebas offline del wrapper, autorización, gate de plan, consumo y estado KV.
- `scripts/test-apd-telegram-secure-link-integration.mjs` — pruebas offline de integración y base candidate hash-pinned.
- `docs/lab-reports/alertasapd-telegram-secure-link-20261204.md` — este informe.

Sin cambios a `worker-live`, frontend, SQL candidato, Worker base, secretos, base/integration ni producción. No se aplicó SQL.

## Decisiones y límites de seguridad

- `POST /api/telegram/link` requiere `Authorization: Bearer <token>`. El wrapper busca una sesión exacta con `activo=true`, exige `expires_at` futuro, y verifica que el usuario asociado exista con `users.activo=true`. El UUID del usuario siempre se toma de la sesión consultada, nunca del body.
- Las lecturas usan `SUPABASE_SERVICE_ROLE_KEY` en backend. La superficie PostgREST está restringida por código a leer `sessions` y `users`, y a invocar exactamente `apd_telegram_issue_link` y `apd_telegram_consume_link`. Los argumentos de ambos RPC se validan con allowlist de campos y formatos. La llave no se imprime ni devuelve.
- `GET /api/telegram/status` se protege también en el wrapper: verifica una sesión activa antes de delegar, rechaza query `user_id` distinto al usuario autenticado y rechaza una respuesta del Worker base cuyo `user_id` (o `state.user_id`) no corresponda. Así el fallback histórico del Worker base que interpretaba un UUID como bearer no es accesible desde este candidato.
- Antes de emitir, consulta el status del Worker base con la autorización recibida y exige `allowed_by_plan === true`; ante status no disponible falla cerrado. El helper produce token aleatorio de 32 bytes y entrega sólo SHA-256 al RPC de emisión.
- En webhook, el helper verifica el secret configurado, el chat privado y la relación entre `from.id` y `chat.id`; el RPC consume digest/chat. El wrapper sólo crea el update interno `/start <UUID>` y lo reenvía al Worker base después de respuesta RPC `ok` verificada y de un `verifiedUserId` UUID. Copia los headers originales, preservando `X-Telegram-Bot-Api-Secret-Token`, y reemplaza el cuerpo con el comando interno.
- Un `/start <UUID>` externo no es aceptado como vínculo y no se delega. Los demás updates/rutas continúan delegándose al base candidate. El status elimina `bot_link` heredado y ofrece `link_endpoint`.
- El wrapper usa el mismo KV del Worker base; la fixture y la prueba con `worker_telegram_hotfix.js` verifican persistencia de `telegram:user:<UUID>`. No se modificó el Worker base.

## SQL y privilegios pendientes

El código sólo llama RPCs candidatos; no prueba ni aplica `docs/sql/APD_TELEGRAM_VERIFIED_LINK_CANDIDATE.sql`. La función de consumo incluye `SELECT … FOR UPDATE` sobre `public.users`. Sigue sin verificarse que los grants efectivos de `service_role` permitan ese row lock con `SECURITY INVOKER`, ni que RLS/PostgREST/RPC, unicidad, consumo atómico, replay y carreras funcionen en PostgreSQL 17. El stage requerido es una instancia aislada PostgreSQL 17/Supabase local con fixtures, antes de cualquier uso real. No se hizo consulta ni escritura a una DB real.

## Pruebas y evidencia

- TDD: el test inicial del wrapper primero falló por módulo ausente (`ERR_MODULE_NOT_FOUND`). Para esta corrección, agregué primero regresiones de status y de base hardenizada: la ejecución antes del fix dio 7 pasadas y 2 fallidas, mostrando bearer UUID aceptado por status y ausencia de rechazo al base Worker raw. Después del fix ambas regresiones pasaron. Durante el desarrollo también se corrigieron fixtures que omitían KV y consumían un cuerpo de Request.
- La suite offline se ejecutó con Node `v24.14.0` en un **espejo temporal de archivos obtenidos de la rama**, no en un checkout Git exacto. El entorno de esta sesión no tenía checkout del repositorio; por eso el resultado no se presenta como prueba del checkout exacto.
- El espejo contenía los scripts de la rama y el cierre de imports del Worker base de integración. La suite existente verifica los 14 Git blob SHA-1 de ese cierre contra el commit base `6b420267831d75f716daed0cda40ad789caa94ff`.
- Resultado del espejo: `node --check` en ambos tests y `node --test` para `test-apd-telegram-secure-link-worker-candidate.mjs`, `test-apd-telegram-secure-link-integration.mjs` y `test-apd-telegram-link-candidate.mjs`: **26 tests, 26 pasaron, 0 fallaron**. Esto es resultado del espejo, no validación del checkout exacto.
- Las llamadas PostgREST están stubbed a host `.invalid`; en la prueba con el Worker base, `globalThis.fetch` rechaza cualquier host fuera de la fixture y se observaron cero intentos externos. KV es una Map sintética. No hubo DB, proveedor, Telegram, envío de mensajes ni cuenta real.
- Una prueba con Worker base reportó el error capturado `Falta TELEGRAM_BOT_TOKEN` al procesar confirmación; el test no tenía token real ni efectuó llamadas externas. El estado KV de vínculo se comprobó antes de que esa ruta de confirmación intente notificar.
- No se ejecutaron SQL, Actions/workflows, CI ni deploy.

## Hallazgos, riesgos y pendientes

1. **Checkout exacto pendiente:** repetir `node --check` y la suite en un checkout Git exacto de esta rama, con los mismos SHA base, antes de atribuir PASS a la rama.
2. **PostgreSQL pendiente:** validar grants mínimos de `service_role`, `FOR UPDATE` y atomicidad en stage PostgreSQL 17 aislado; revisar la migración candidata antes de aplicarla en cualquier entorno.
3. **Runtime pendiente:** integrar el wrapper sólo sobre el resultado del candidato de hardening de canales privados (`scripts/build-private-channel-status-candidate.mjs`). El candidato existente es un builder de código basado en el snapshot live, no una composición runtime importable ya montada. No hay composición final comprobada que ponga el marcador `privateChannelsHardened`; no se debe integrar el wrapper standalone ni marcar como hardened una base raw. Confirmar también bindings/env para KV, nombres de secretos, rutas y status.
4. **Frontend pendiente:** apuntar la UI a `POST /api/telegram/link`; no debe consumir `bot_link`. Validar UX de expiración y errores 401/403/503.
5. **Confirmación Telegram pendiente:** validar configuración del webhook secret y entrega del mensaje en un entorno de prueba autorizado; no se hicieron llamadas live.
6. No hay evidencia aquí de exposición del Worker actualmente desplegado: el cambio sólo añade archivos candidate y no toca `worker-live`.

## Avance verificable

Wrapper y adapter candidate compuestos; cobertura offline reportada como 26/26 en espejo de archivos. Autorización, entitlement, RPC allowlist, secret check, status sin fallback UUID, consulta de otro usuario, consumo previo a reenvío y escritura KV tienen pruebas sintéticas. La composición con el builder de hardening de canales sigue pendiente. Checkout exacto, PostgreSQL 17, runtime candidate y frontend siguen pendientes. **Revisión de integración candidate: 75%** (criterio: código wrapper+adapter y pruebas sintéticas completados; los cuatro puntos pendientes arriba impiden validar despliegue).

## Reversión

Esta rama añade cinco archivos y no altera runtime, DB ni despliegue. Para revertir el candidate, eliminar esos cinco archivos o revertir los commits de laboratorio de esta rama; no hay migración aplicada ni estado externo que revertir.
