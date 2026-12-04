# AlertasAPD — revalidación de seguridad de pendientes

- **Fecha:** 2026-12-04 (America/Argentina/Buenos_Aires)
- **Rama:** `lab/alertasapd-security-refresh-20261204`
- **Base exacta:** `lab/alertasapd-v2-integration-20261204`
- **HEAD inicial verificado:** `bfac5098655df4d08349ad121971c524b5d24fb3`
- **Alcance:** revisión estática de ocho pendientes del informe anterior. Sin cambios de implementación/pruebas, SQL, datos, secretos, proveedores, servicios, deploy ni Actions.
- **Limitación de despliegue:** `wrangler.toml` configura `main = "worker-live/worker_hotfix.js"`; el informe anterior registra discrepancia entre el hash de ese snapshot y la atestación de Worker. Eso impide atribuir automáticamente los hallazgos de archivos a la instancia desplegada. No consulté runtime.

## Resultado por pendiente

| Pendiente | Clasificación | Evidencia y alcance |
|---|---|---|
| WhatsApp test-send | **Confirmado en snapshot; runtime no verificable** | En `worker-live/worker_hotfix.js`, dispatcher (líneas ~3248–3260) delega POST `/api/whatsapp/test-send` sin gate visible. El handler (líneas ~4721–4785) usa `body.user_id`, permite `body.phone`, llama al proveedor y persiste/devolver datos `payload` y `provider_response`. El builder `scripts/build-private-channel-status-candidate.mjs` agrega sesión + admin, máscara de destino y omisión de la respuesta cruda; el test sintético cubre esas condiciones. No hay evidencia de integración ni de ejecución de esos tests en esta revisión. |
| Firma y token de verificación WhatsApp | **Confirmado en módulo legado; mitigación candidate; runtime no verificable** | `worker_telegram_hotfix.js` usa fallback literal `apdocente_token` en `handleWhatsAppWebhookVerify` (líneas ~668–686); `handleWhatsAppWebhook` procesa JSON sin validación HMAC (líneas ~791–883). El builder candidato añade validación de firma y falla cerrado cuando falta `WHATSAPP_VERIFY_TOKEN`; `scripts/test-private-channel-status-candidate.mjs` incluye tests sintéticos de HMAC, tampering y ausencia de token. No se acreditó montaje del stage. |
| Defaults de tokens | **Confirmado en módulo legado; no verificable en runtime** | El default está en la expresión `env.WHATSAPP_VERIFY_TOKEN || "apdocente_token"` de `worker_telegram_hotfix.js`. El builder candidato sustituye ese comportamiento por fallo cerrado (503); el test mencionado comprueba ausencia de token. Ningún secreto/configuración remota fue consultado. |
| Registro, sesión y logout | **Mixto: confirmado / mitigación candidata / integración no verificable** | `worker-live/worker_hotfix.js` inserta `password_hash` y devuelve `data: nuevoUsuario` en `handleRegister` (aprox. líneas 1284–1317). `scripts/apd-core-register-redaction.mjs` genera una allowlist, pero solo para huellas de candidatos aprobadas. El `worker_hotfix.js` raíz contiene `handleLoginSecure`, que crea sesión aleatoria pero devuelve también `token: String(user.id)` junto a `session_token`; ese archivo no es el `main` de Wrangler. El módulo `worker_telegram_hotfix.js` acepta UUID como bearer cuando no encuentra sesión (líneas 154–165). `scripts/apd-core-logout-stage.mjs` añade revocación de sesión en un candidato exacto, pero no hallé evidencia de ruta integrada en el Worker configurado. El ciclo completo registro/login/logout no está probado aquí. |
| Identidad en rutas privilegiadas | **Confirmado en snapshot; runtime no verificable** | `pdGetAuthedUserId` en `worker-live/worker_hotfix.js` (líneas 72–85) toma `body.user_id` o query `user_id` cuando falta bearer; un bearer presente no se valida como sesión en esa función. El builder candidato reemplaza el helper/call sites con lookup de sesión; los tests sintéticos inspeccionan la identidad. No se ejecutaron. |
| Unicidad de teléfono / selección de usuario | **Selección ambigua confirmada en código; existencia de duplicados no verificable** | `findUserByWhatsAppPhone` en `worker_telegram_hotfix.js` (líneas 344–362) consulta variantes exactas con `limit=1` y sufijo con `limit=5`, luego devuelve la primera coincidencia normalizada. No se consultaron esquema ni filas; no afirmo que existan duplicados. No apliqué un cambio: el módulo es un componente separado del bundle configurado, y la unicidad/precedencia de formatos necesita contrato de datos y regresión aislada antes de cambiar selección de destinatario. |
| Logs y RLS | **Registro de datos confirmado en snapshot; ACL vigente no verificable** | El test-send persiste `destination`, `payload` y `provider_response` y devuelve respuesta del proveedor. No leí contenido de logs reales ni destinatarios. `docs/sql/APD_PRIVATE_TABLE_ACL_CANDIDATE_20261127.sql` es una transacción candidata que revoca grants directos sobre siete tablas y verifica estado esperado; no se ejecutó. La existencia de grants/RLS actual no puede confirmarse con el archivo SQL candidato. |
| Backups y recuperación | **Brecha de alcance documentada; recuperación real no verificable** | `docs/APD_RESPALDO_GITHUB_ACTIONS_CIFRADO_20261102.md` declara que no hay constancia de primer backup restaurable real y excluye Auth/Storage, Cloudflare, secretos y servicios externos. `scripts/apd-worker-private-backup.mjs` devuelve `remoteRollbackTested:false`, `configurationBackedUp:false`, `databaseBackedUp:false`. La documentación describe pruebas con datos ficticios, no una restauración integral real. No ejecuté el workflow manual. |

## Decisiones y cambios

- Revisé el informe precedente y los archivos indicados arriba en la base exacta.
- Se creó esta rama de laboratorio desde el HEAD indicado. No modifiqué `lab/alertasapd-v2-integration-20261204`.
- **Archivos modificados:** solo este informe.
- No dupliqué mitigaciones existentes: los builders de WhatsApp/identidad y stages de registro/logout son candidatos hash-pinned, no una integración demostrada. No edité el bundle configurado ni el componente de teléfono sin contrato de datos y prueba ejecutable aislada.
- No consulté secretos, tablas/filas, logs reales, proveedores, Workers live ni servicios externos. No escribí datos, envié mensajes, ejecuté SQL, deploys o Actions.

## Pruebas y evidencias

- Revisión estática de contenido en el commit base `bfac5098655df4d08349ad121971c524b5d24fb3`, incluyendo `wrangler.toml`, bundle `worker-live/worker_hotfix.js`, módulo `worker_telegram_hotfix.js`, builders/tests candidatos, SQL ACL y documentación de backup.
- **Tests ejecutados por esta revisión:** ninguno. Los tests candidatos fueron inspeccionados, no corridos; sus resultados no se declaran PASS en este informe.
- **Prueba live / base de datos / PostgreSQL 17:** no realizadas.
- **Error de revisión:** ninguno. No se cambió código, por lo tanto no hay resultado de regresión post-cambio.

## Avance verificable

- **8/8 pendientes** clasificados con evidencia estática (100% del inventario solicitado).
- **0/8** validados contra runtime, datos de producción, ACL actual o restauración integral (0% operativo).
- El hallazgo del snapshot no demuestra vulnerabilidad de la versión desplegada; la atestación/hash y el código deben correlacionarse antes de afirmar exposición actual.

## Pendientes

1. Verificar, mediante fuente autorizada y sin asumir por `wrangler.toml`, el hash/contenido exacto de la versión desplegada antes de trasladar hallazgos a un incidente activo.
2. Integrar los stages candidatos de test-send, firma/token y sesiones en una composición de Worker revisada; correr sus tests offline desde el checkout exacto.
3. Alinear contrato de login para que UUID de usuario no funcione como bearer, y probar registro, login, expiración/revocación y logout de extremo a extremo con fixtures.
4. Definir contrato de unicidad/canonicalización del teléfono; probar duplicados sintéticos y hacer que la selección sea inequívoca antes de cambiar componente.
5. Obtener snapshot aprobado de ACL/RLS sin leer datos personales y validar SQL candidata solo en PostgreSQL aislado.
6. Completar respaldo externo cifrado y evidencia de restauración integral aprobada; esto requiere cuentas/servicios y queda fuera de esta revisión.

## Reversión

No hay cambios de implementación ni pruebas. Para revertir este trabajo, eliminar `docs/lab-reports/alertasapd-security-refresh-20261204.md` de esta rama de laboratorio.
