# AlertasAPD — port del vínculo seguro de Telegram sobre HEAD agregado

- **Fecha:** 2026-12-04
- **Rama:** `lab/alertasapd-telegram-secure-link-port-20261204`
- **Base:** `1c68c1a1f4a597b1d5ea192f398ed6db24967b21`
- **Objetivo:** portar el adapter Telegram corregido y wrapper candidate al HEAD agregado, preservando la suite de 16 pruebas de integración y 7 pruebas del helper. Agregar pruebas del wrapper en archivo separado.
- **Estado:** candidato de laboratorio; no habilitado en runtime ni listo para deploy.

## Archivos

- `scripts/build-apd-telegram-secure-link-candidate.mjs` — se preservó el hardening ya presente en el HEAD agregado para status, preferencias y firma del webhook de WhatsApp; se añadió el gate de entitlement Telegram, reenvío interno luego de consumo exitoso y sanitización de enlaces legacy anidados.
- `scripts/test-apd-telegram-secure-link-integration.mjs` — conserva los 16 casos. Se actualizó el fixture para el status de plan y para comprobar la persistencia KV después del webhook interno.
- `scripts/apd-telegram-secure-link-worker-candidate.mjs` — wrapper candidate con validación estricta de sesión y usuario activo, RPC allowlist y protección de status.
- `scripts/test-apd-telegram-secure-link-worker-candidate.mjs` — archivo nuevo con 9 regresiones del wrapper.
- `docs/lab-reports/alertasapd-telegram-secure-link-port-20261204.md` — este informe.

Los 7 tests helper existentes y `scripts/apd-telegram-link-candidate.mjs` se preservaron sin cambios. No se modificaron `worker-live`, frontend, SQL, DB, Actions, integration/main ni producción.

## Decisiones de seguridad e integración

- `POST /api/telegram/link` autentica una sesión existente con `activo=true`, exige expiración futura y valida `users.activo=true`. El propietario sale de la sesión; no se toma un UUID del request.
- La emisión consulta status con `allowed_by_plan === true`; ante fallo de status, responde fail-closed. El adapter valida que `p_user_id` del RPC coincida con el usuario autenticado.
- El wrapper protege `GET /api/telegram/status` con autenticación estricta antes de delegar. Rechaza bearer UUID sin sesión, rechaza `user_id` de consulta distinto antes de llamar al base y verifica la identidad de la respuesta del Worker base.
- El webhook valida secret, chat privado y correspondencia de IDs mediante el helper. Sólo después de respuesta de consume RPC exitosa y `verifiedUserId` UUID válido reescribe el update a `/start <UUID>`. Conserva los headers del request, incluido el secret, y quita headers de longitud/codificación del cuerpo antes de delegar. Una orden externa `/start <UUID>` se rechaza y no llega al Worker base.
- El wrapper **no importa ni exporta un Worker raw por defecto**. La factory requiere inyección de `baseWorker` con `privateChannelsHardened === true`. Este marker expresa el contrato que debe cumplir la composición; no es una prueba criptográfica del origen de la base.
- **No existe aún una composición runtime importable** del resultado de `scripts/build-private-channel-status-candidate.mjs` con este wrapper. Ese script es un builder aislado basado en el snapshot live, no un runtime candidate ensamblado aquí. Por eso no se marca ninguna habilitación ni se debe usar el wrapper standalone o etiquetar un Worker raw como hardened.

## Pruebas y resultados

- Preservación de conteos: 16 tests de integración agregados + 7 tests del helper + 9 tests separados del wrapper = **32 tests**.
- Ejecutados en Node `v24.14.0` en un espejo temporal. Los scripts de esta rama se copiaron desde GitHub al espejo; la suite de integración verifica el cierre de imports del Worker contra sus Git blob pins. No se afirma que esto sea ejecución en un checkout Git exacto.
- `rtk node --check` en `scripts/apd-telegram-secure-link-worker-candidate.mjs`, `scripts/build-apd-telegram-secure-link-candidate.mjs`, y ambos archivos de test: **4/4 correctos**.
- `rtk node --test scripts/test-apd-telegram-secure-link-integration.mjs scripts/test-apd-telegram-link-candidate.mjs scripts/test-apd-telegram-secure-link-worker-candidate.mjs`: **32/32 pasaron, 0 fallaron**.
- Durante el port, la primera ejecución con handoff interno dio 31/32 porque el fixture antiguo no proporcionaba KV al Worker base. Se extendió el mismo caso de integración (sin quitar casos) con KV en memoria y stub PostgREST a `.invalid`; luego pasaron los 32.
- El Worker de fixture no tenía `TELEGRAM_BOT_TOKEN`; al confirmar vínculo, la ruta registra el error de envío esperado y capturado. No hubo llamada de red fuera del stub, mensaje a un destinatario ni proveedor.
- No se accedió a secretos reales ni se usaron DB, SQL, Actions, CI, Telegram live o deploy.

## Hallazgos y pendientes

1. La composición importable del Worker con hardening de canales privados aún debe implementarse y revisarse; el requisito de marker evita que esta factory use accidentalmente una base raw sin inyección explícita, pero no sustituye validar la composición.
2. El test se ejecutó en espejo de archivos; queda correrlo en checkout Git exacto del branch port antes de atribuir PASS al checkout.
3. No se validaron grants, `SELECT … FOR UPDATE`, RLS, RPC, atomicidad o concurrencia en PostgreSQL 17. Requiere stage aislado; no se ejecutó SQL.
4. UI para `POST /api/telegram/link`, contrato de bindings/secret del runtime y validación de entrega Telegram siguen pendientes.
5. No hay evidencia de cambio ni exposición del Worker desplegado: este port sólo agrega/edita archivos candidate y tests de laboratorio.

## Avance verificable

Adapter y wrapper candidate portados; 32 tests offline del espejo pasan y 4 verificaciones de sintaxis son correctas. El caso del Worker base verifica escritura KV luego de consumo validado. La composición real, checkout exacto, PostgreSQL 17 y UI quedan pendientes. **Avance del port: 70%** (criterio: código y regresiones offline listos; runtime importable y validaciones externas del candidate siguen sin cubrir).

## Reversión

Revertir los commits de esta rama. Esto elimina los dos archivos nuevos y revierte los cambios a adapter y fixture de integración; no hay migraciones, escrituras externas ni despliegues que revertir.
