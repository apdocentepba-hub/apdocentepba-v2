# AlertasAPD — auditoría estática de calidad y seguridad

- **Fecha:** 2026-12-04
- **Rama de revisión:** `lab/alertasapd-security-review-20261204`
- **Base:** `integration/apd-stabilization-offline-20261127`
- **Commit base:** `6b420267831d75f716daed0cda40ad789caa94ff`
- **PR de referencia:** #361, borrador hacia `main`; head de integración `6b420267831d75f716daed0cda40ad789caa94ff`.
- **Fuente de requisitos:** Documento Maestro (última edición consultada: 2026-12-04 15:19:33 UTC).
- **Tipo:** revisión estática de código, scripts, SQL candidato y workflows. Sin cambios de implementación, pruebas ni servicios.

## Trabajo realizado

Revisé los requisitos e historial del Documento Maestro, el estado y alcance de PR #361, los hallazgos previos, los candidatos de vinculación de Telegram y entitlements de WhatsApp, rutas de registro/autenticación/logout, despacho y horarios, referencias de planes, permisos SQL, workflows de backup, observación read-only y release.

Comparé la evidencia de código con la atestación de Worker registrada en el Documento Maestro. La atestación identifica el Worker `ancient-wildflower-cd37`, versión `8dd0369a-b6bc-4924-952c-d82ceeb05af1`, con SHA-256 `a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85`, 100% de tráfico, 29 bindings y cuatro crons en la observación de la fecha indicada allí. El blob de `worker-live/worker_hotfix.js` en esta base es `95dad32d39decdf241400eee85484588eafb3559`; no coincide con la fuente atestada. Por eso los defectos observados en los snapshots se atribuyen a esos archivos/versiones del repositorio, no al Worker actualmente desplegado. La atestación posterior al corte acredita metadatos de versión, no el contenido del código en ejecución.

PR #361 sigue siendo borrador/no integrado según la evidencia consultada. Sus candidatos y resultados sintéticos no prueban que esas rutas estén instaladas en producción.

## Archivos y evidencia revisados

- `worker-live/worker_hotfix.js`: autenticación por `user_id`, registro, dispatcher, WhatsApp de prueba y sweep, Telegram legado, correo, horarios.
- `worker_telegram_hotfix.js`: resolución de identidad, vinculación Telegram, webhook WhatsApp, estado de canales y entitlement.
- `worker_whatsapp_link_hotfix.js`: enlace de WhatsApp desde cliente.
- `scripts/apd-telegram-link-candidate.mjs`, `docs/sql/APD_TELEGRAM_VERIFIED_LINK_CANDIDATE.sql`, `scripts/test-apd-telegram-link-candidate.mjs`.
- `scripts/build-whatsapp-entitlement-candidate.mjs`, `scripts/test-whatsapp-entitlement-candidate.mjs`.
- `scripts/apd-alert-schedule-consistency-stage.mjs`, `scripts/test-apd-alert-schedule-consistency.mjs`, `scripts/apd-schedule-entitlement-audit-stage.mjs`.
- `scripts/apd-commercial-policy.mjs`, `scripts/apd-insigne-planner-entitlement.mjs`, `scripts/apd-core-logout-stage.mjs`, `scripts/apd-core-register-redaction.mjs`.
- `docs/sql/APD_PRIVATE_TABLE_ACL_CANDIDATE_20261127.sql`, `docs/sql/APD_SECURITY_PHASE2_ONLY_AFTER_STAGING.sql`.
- `docs/APD_RESPALDO_GITHUB_ACTIONS_CIFRADO_20261102.md`, `scripts/apd-worker-private-backup.mjs`.
- `.github/workflows/apd-authorized-active-readonly.yml`, `.github/workflows/apd-core-v2-active-readonly.yml`, `.github/workflows/apd-cloud-backup.yml`, `.github/workflows/apd-private-table-acl-audit.yml`, `.github/workflows/whatsapp-entitlement-candidate.yml`, `.github/workflows/release-live-messaging-auth.yml`; scripts de release y sus pruebas.
- Documento Maestro: secciones 219–220, 243–250, 291–303, además del estado del PR #361.

## Hallazgos priorizados

### P1 — WhatsApp `test-send` permite disparar mensajes sin autenticar

En el snapshot de `worker-live/worker_hotfix.js`, el dispatcher enruta POST `/api/whatsapp/test-send` directo a `handleWhatsAppTestSend` (aprox. líneas 3248–3260), sin exigir sesión en ese branch. El handler (aprox. líneas 4721–4785) toma `user_id` y un `phone` opcional del cuerpo y llama al proveedor sin autenticar al llamante ni comprobar entitlement. También devuelve datos de respuesta del proveedor al cliente.

**Impacto potencial:** envío no autorizado y uso de cuota del proveedor; un usuario no autenticado puede intentar dirigir el envío a un número arbitrario. **Límite:** hallazgo demostrado en el snapshot de repositorio, no en la versión desplegada.

### P1 — Identidad controlada por el cliente en rutas del snapshot

`pdGetAuthedUserId` devuelve el bearer si existe, pero en su ausencia acepta `body.user_id` o `?user_id=` (aprox. líneas 72–79 de `worker-live/worker_hotfix.js`). La función aparece en handlers que consultan/escriben mediante el cliente privilegiado del Worker. Esto no prueba acceso a filas concretas, pero deja el límite de autenticación apoyado en un identificador público, no en una sesión validada.

El módulo `worker_telegram_hotfix.js` contiene otro caso: `resolveAuthUser` busca sesión y, si no existe, trata el bearer como ID de usuario (líneas 154–165). El alcance encontrado para este helper incluye endpoints de estado de canal.

### P1 — El flujo Telegram legado permite vincular una cuenta sin prueba independiente

El snapshot `worker-live/worker_hotfix.js` genera un enlace de bot usando UUID de usuario como payload `/start` (aprox. líneas 12136–12141) y su webhook asocia el chat con esa identidad. El módulo `worker_telegram_hotfix.js` conserva el mismo patrón (líneas 263 y 566–633). Conocer/obtener el UUID no demuestra control de la cuenta APD.

El candidato nuevo mejora el protocolo: secreto aleatorio de 32 bytes, digest almacenado, expiración de cinco minutos, sesión al emitir, webhook privado y secreto obligatorio, consumo único y unicidad de chat/usuario. Sin embargo, sigue siendo candidato no montado en el dispatcher. El SQL candidate no se ejecutó contra PostgreSQL 17; su comentario reconoce que el lock `FOR UPDATE` sobre `users` necesita verificar el contrato de privilegios `service_role`. El Documento Maestro registra 7/7 mocks, no integración real.

### P1 — Webhook WhatsApp sin autenticación de origen en el módulo legado

En `worker_telegram_hotfix.js`, el GET de verificación cae a token literal `apdocente_token` cuando no existe configuración (líneas 668–686). El POST de webhook (aprox. líneas 791–883) procesa JSON sin verificar firma/HMAC de Meta. Si el endpoint está expuesto, un tercero puede falsificar eventos entrantes. No se confirmó la configuración remota ni que este archivo sea el módulo desplegado.

### P2 — Registro devuelve la fila recién insertada, incluido el hash

`handleRegister` responde con `data: nuevoUsuario` después de insertar `password_hash` (aprox. líneas 1284–1317 de `worker-live/worker_hotfix.js`). La etapa de redacción candidata crea una allowlist, pero no está instalada según PR #361. El hash que se observa es de la cuenta recién creada por esa misma solicitud; el riesgo principal es exponer innecesariamente el hash y columnas internas al cliente. No encontré evidencia de lectura del hash de otra cuenta en esta ruta.

### P2 — Gate de WhatsApp no prueba autorización por canal/plan

El sweep del snapshot `worker-live/worker_hotfix.js` (aprox. líneas 6497–6558) selecciona por preferencias activas y estado/teléfono, sin invocar resolver de entitlement de WhatsApp. El candidato `build-whatsapp-entitlement-candidate.mjs` valida existencia y actividad del plan; sus cuatro mocks cubren activo, expirado, error y configuración ausente, pero no un plan activo que no habilita WhatsApp ni la nueva matriz Free/Completo. Riesgo de conceder envíos fuera de la política comercial prevista. La policy candidata y el sweep no están integrados aquí.

### P2 — Identificación de teléfono entrante puede ser ambigua

`findUserByWhatsAppPhone` en `worker_telegram_hotfix.js` toma la primera coincidencia exacta/sufijo con `limit=1`. No falla cerrado ante más de una coincidencia ni se demuestra unicidad global del teléfono. Si hay duplicados normalizados, el mensaje puede asociarse a una cuenta incorrecta. Falta probarlo contra esquema y datos sintéticos; no consulté datos productivos.

### P2 — Concesiones directas amplias en tablas privadas

El Documento Maestro registra privilegios directos a `anon` y `authenticated` en siete tablas sensibles, con RLS habilitado y sin policies. La metadata descrita no prueba exposición efectiva de filas: RLS sin policies no permite acceso normal a filas; aun así, el grant ensancha la superficie y debería retirarse con el candidato de ACL después de validar stage. La SQL candidate no se ejecutó ni se aplicó en esta revisión.

### P2 — Datos de entrega y respuesta del proveedor almacenados/expuestos en snapshots

El flujo de prueba de WhatsApp inserta `destination`, `payload` y `provider_response` en logs y devuelve `provider_response` al caller (aprox. líneas 4760–4785 de `worker-live/worker_hotfix.js`). El sweep de correo del snapshot también persiste payload/respuesta de proveedor. Confirmar minimización, retención y control de lectura de esos logs; no se leyeron cuerpos ni respuestas reales.

### P2 — La corrección de horarios y planes está en stages, no acreditada en runtime

El stage de consistencia documenta una discrepancia entre `dias_horarios` y `horario` y un resultado sintético de 5/5 tras la corrección, según Documento Maestro. El maestro señala que el test de consistencia no está incluido en el workflow observado. No se ejecutó test ni se confirmó navegador/cron real. Revisar además referencias legacy a Insigne: el nuevo flujo comercial lo excluye como identidad de alta, mientras planner/UI y referencias antiguas aún contemplan Insigne/Signature. La validación del plan debe residir en servidor y coincidir con la matriz Free/Completo/Trial/eliminación de Insigne.

### P2 — La recuperación cubre solo parte de la plataforma

El workflow manual `apd-cloud-backup.yml` verifica y sube artefacto cifrado con retención de 30 días; el Documento Maestro registra dump público cifrado y restore local sintético/exitoso. La documentación limita el alcance: no cubre Auth, Storage, secretos, Cloudflare Workers/KV ni custodia externa privada completa. El módulo de backup local marca `configurationBackedUp:false`, `databaseBackedUp:false` y `remoteRollbackTested:false`. Esto es una brecha de recuperación de plataforma, no evidencia de pérdida de datos.

## Controles y decisiones

- Los workflows de inspección de Worker declaran GET-only, validación de repo/PR/ref/commit, permisos mínimos `contents: read`, sin exportar fuente como artifact y sin deploy. El workflow de integración revisado todavía está fijado a un `event.before` y checkout de hashes específicos; no se asumió que corrió para la cabeza actual.
- Los tests de backup en PR usan PostgreSQL local/sintético. El job de backup real requiere `workflow_dispatch` en `main` y confirmación exacta; no se ejecutó.
- `release-live-messaging-auth.yml` corre pruebas en PR, y su job de producción se activa en push a `main`, con environment `production`. El script exige igualdad exacta del patch y bindings, smoke checks, verifica versión activa y revierte si falla el smoke después de promover. Es una vía mutante automatizada al integrar en main; no se evaluó la protección/configuración del environment ni se invocó.
- El candidate Telegram y los gates de entitlement/logout no se consideran integrados ni aptos para despliegue solo por sus tests offline documentados.
- No edité Documento Maestro ni archivos de implementación/tests. No accedí a secretos, credenciales, datos personales o logs con destinatarios; no hice SQL, llamadas a proveedores, envíos, deploy ni ejecuciones de Actions.

## Pruebas y resultados

- **Pruebas ejecutadas por esta auditoría:** ninguna; revisión estática únicamente.
- **Tests existentes:** los resultados 7/7 de mocks de Telegram, 4/4 de mocks de WhatsApp, 5/5 del stage horario y pruebas sintéticas de backup se citan solo como evidencia registrada en Documento Maestro o workflows; no se re-ejecutaron ni se consideran prueba de producción.
- **Prueba live:** no realizada.
- **Errores de revisión:** la rama de laboratorio inicialmente coincide con la base (sin commits propios). No se modificó código ni se dispararon workflows. En la integración el gate del workflow read-only está amarrado a un `event.before` anterior a la base examinada, por lo que esta revisión no infiere ejecución para este SHA.

## Cobertura verificable

**10/10 grupos de alcance revisados estáticamente (100% de inventario):** Telegram; WhatsApp entrada/salida/permisos; email; auth/registro/sesiones/logout; horarios; planes y legado Insigne; secretos y permisos; backup/recuperación; workflows/deploy; evidencia de fuente activa y PR.

**Cobertura operativa validada: 0/10 (0%).** No hubo prueba live, ejecución de tests, acceso al proveedor, inspección de secretos ni validación contra un Worker cuya fuente coincida con el snapshot. Por la discrepancia del hash, no se puede atribuir automáticamente los hallazgos del snapshot a la instancia desplegada.

## Pendientes

1. Comparar el módulo exacto actualmente desplegado con una fuente de laboratorio autorizada antes de convertir hallazgos de snapshot en incidente activo.
2. Montar el flujo Telegram candidate, validar privilegios/RLS y ejecutarlo en stage PostgreSQL 17 aislado antes de considerarlo apto.
3. Proteger `test-send`, exigir verificación de firma del webhook WhatsApp y quitar defaults de tokens; comprobar con regresiones offline.
4. Alinear entitlement de WhatsApp y matriz Free/Completo/Trial; probar planes activos sin permiso de canal y vencimientos.
5. Corregir allowlist de registro, identidad por sesión para todas las rutas privilegiadas y logout server-side; verificar flujo completo de login/logout.
6. Asegurar unicidad y resolución inequívoca de teléfonos.
7. Añadir el test de horarios al workflow offline de integración y alinear referencias Insigne.
8. Revisar ACL de tablas y minimización/retención de logs de entrega sin leer contenido real.
9. Completar custodia externa cifrada y ensayo de recuperación integral (Auth, Storage, Workers/KV/configuración/secretos) mediante procedimiento aprobado.

## Reversión

**N/A:** auditoría de solo lectura; el único cambio es este informe. Para revertirlo, eliminar `docs/lab-reports/alertasapd-security-20261204.md` del branch de laboratorio.
