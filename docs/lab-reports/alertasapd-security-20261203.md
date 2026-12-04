# Informe de revisión de seguridad de AlertasAPD

## Identificación

- Fecha: 2026-12-03 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de trabajo: `lab/alertasapd-security-review-20261203`.
- Base: `integration/apd-stabilization-offline-20261127`.
- Commit inspeccionado: `6b420267831d75f716daed0c0da40ad789caa94ff`.
- Alcance: revalidación estática del hallazgo P1 sobre autenticación de rutas de perfil, listados y alertas; no es una auditoría integral del producto.

## Trabajo realizado

Se inspeccionó la fuente versionada del Worker de la rama base y la documentación de cobertura asociada. El hallazgo P1 sigue presente:

- [`pdGetAuthedUserId`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L72-L79) toma la identidad de `body.user_id` o `?user_id=` y devuelve ese valor cuando falta el Bearer; no valida una sesión.
- [`handleProfileMe`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L599-L612) consulta el perfil de identidad y listados por ese ID; la respuesta del perfil incluye el DNI.
- [`handleSaveDni`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L634-L660) escribe el perfil usando el ID indicado en el cuerpo.
- [`handleMisListados`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L666-L685) lee filas con `select=*` usando ese ID.
- [`handleEligibilityList`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L945-L952) lee alertas por el ID indicado.
- [El router](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L960-L990) conecta estas rutas al helper. El dispatcher las invoca directamente en [las líneas 14710–14714](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L14710-L14714).
- Las llamadas a Supabase del módulo usan `SUPABASE_SERVICE_ROLE_KEY` ([líneas 87–108](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L87-L108)), por lo que el control de identidad debe aplicarse antes de consultar o escribir.

Un usuario anónimo que conozca un `user_id` puede intentar leer perfil, listados y alertas ajenos, y las rutas de escritura aceptan el mismo ID indicado por el cliente. Esto es un defecto de autorización en la fuente versionada. No acredita que el Worker actualmente desplegado tenga ese código ni que haya ocurrido una exposición.

## Documento Maestro y PR #361

El [Documento Maestro](https://docs.google.com/document/d/100RjagN7V8OKMp9g9N7cejstCQ1i617eXkCamgtPWEM) identifica el commit `6b420267...` como head de integración. Registra que la reconciliación dejó `worker-live` intacto y que las pruebas recientes corresponden a candidatos aislados con datos o servicios ficticios; el registro no certifica el comportamiento live de estas rutas. La última entrada de ese head trata el protocolo candidato de vinculación de Telegram y aclara que no demuestra explotación productiva.

El [PR #361](https://github.com/apdocentepba-hub/apdocentepba-v2/pull/361) está abierto, en borrador y mergeable al momento de la revisión; apunta desde `integration/apd-stabilization-offline-20261127` (`6b420267...`) hacia `main` (`97ca357b...`). Sus gates y pruebas de candidato no deben interpretarse como corrección de este hallazgo ni como autorización de publicación.

## Decisiones

- No se corrigió código ni se cambió el Documento Maestro.
- No se abrió PR, no se desplegó y no se accedió a datos de usuarios ni a servicios live.
- Se registra el hallazgo para que la integración decida el tratamiento. La corrección debe derivar el propietario de una sesión validada y rechazar identidades aportadas por el cliente.

## Pruebas y resultados

- No se ejecutaron pruebas, según la instrucción recibida.
- Inspección estática de la rama y del dispatcher: helper, rutas de lectura y escritura, y llamada del router confirmados.
- No hubo prueba live ni verificación independiente del hash del Worker desplegado.

## Hallazgos y errores

**P1 — Autorización ausente para perfil, listados y alertas.** El helper acepta un `user_id` no autenticado de query/body. Las rutas `/api/profile/*`, `/api/listados/*` y `/api/eligibility/*` dependen de ese helper y son despachadas directamente. El impacto potencial incluye lectura de DNI, listados y alertas de otro usuario, además de escrituras en el perfil y datos de listados ajenos. Estado: confirmado en el código de la rama; exposición en el Worker desplegado: no verificada.

## Avance de la revisión

**100% del alcance puntual solicitado.** Criterio: se revalidaron el helper de identidad, el dispatcher, rutas representativas de lectura de perfil/listados/alertas y una ruta de escritura de perfil en el commit base indicado. Este porcentaje no representa una auditoría integral ni una evaluación del entorno desplegado.

## Pendientes

- Corregir la autorización en una rama de laboratorio y añadir regresiones de solicitudes anónimas y de IDs ajenos para lecturas y escrituras.
- Revisar toda ruta que use `pdGetAuthedUserId` para comprobar que derive la identidad de una sesión vigente.
- Si se requiere afirmar el estado desplegado, verificar su hash mediante un procedimiento de solo lectura autorizado y contrastarlo con la fuente; este trabajo no lo hizo.
- Reejecutar la cobertura pertinente una vez implementada la corrección. No correr estas pruebas en esta revisión.

## Reversión

El único cambio de esta rama es este informe. Se revierte revirtiendo el commit que lo agrega en `lab/alertasapd-security-review-20261203` o descartando esa rama. No requiere reversión de aplicación, Worker, base de datos ni Documento Maestro.

# Ampliación backend V2 — 2026-12-03

## Fuente central y alcance

Se tomó como referencia el [Documento Maestro](https://docs.google.com/document/d/100RjagN7V8OKMp9g9N7cejstCQ1i617eXkCamgtPWEM) y el head `6b420267831d75f716daed0c0da40ad789caa94ff` de `integration/apd-stabilization-offline-20261127`. El [PR #361](https://github.com/apdocentepba-hub/apdocentepba-v2/pull/361) sigue abierto y en draft. La documentación registra que `worker-live` quedó intacto y que la composición activa histórica corresponde a source SHA-256 `a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85`, core candidate SHA-256 `53207124e186821f42748701ab6fc6341d87a36c13ea5b1196ac5f9f5ebf7667`. La rama contiene un snapshot distinto.

## Evidencia y resultado

### Telegram: candidato seguro probado en aislamiento, integración pendiente

- `scripts/test-apd-telegram-link-candidate.mjs`: 7/7 PASS offline. Casos: emisión autenticada de código opaco de 43 caracteres, almacenamiento del digest, rechazo anónimo/inactivo, consumo único, rechazo UUID/código falso, secreto de webhook y emisor privado, expiración/rotación, no reasignación de cuenta/chat.
- `docs/sql/APD_TELEGRAM_VERIFIED_LINK_CANDIDATE.sql` define los RPC, tablas, RLS y ACL candidatos, pero no se ejecutó contra PostgreSQL. El Documento Maestro mantiene pendiente una fixture aislada PostgreSQL 17, incluida la confirmación de UPDATE de `service_role` sobre `users` para el lock de fila.
- La lógica probada no está montada en el dispatcher Worker de esta rama. El snapshot sigue produciendo el deep link con el ID del usuario en `buildTelegramBotLink` y el webhook puede omitir el secreto cuando no está configurado. Esto confirma que la integración candidata no está completa en el snapshot; no demuestra qué código ejecuta el Worker desplegado.
- No se integró un dispatcher nuevo porque el snapshot versionado no coincide con la fuente del candidato activo registrada en el Documento Maestro. Montar el stage contra una base distinta no validaría la composición vigente.

### WhatsApp: gates offline aprobados sobre el snapshot versionado

- `scripts/build-whatsapp-entitlement-candidate.mjs`: generó el stage en el directorio temporal local; no modificó `worker-live`.
- `scripts/test-whatsapp-entitlement-candidate.mjs`: 4/4 PASS. Verifica que los planes vencidos y los errores de resolución no envíen, que los activos elegibles conserven el canal y que la falta de configuración no inicie envíos.
- `scripts/test-apd-channel-entitlement-audit.mjs` y `scripts/test-apd-channel-query-audit.mjs`, incluidos en la suite conjunta: 4 casos PASS sobre owner/plan activo, expiración, fuentes no verificadas, números ambiguos/truncados y guardas de canales.
- Solo se ejecutó con fixtures sintéticos y transporte simulado; no hubo destinatarios, DB ni entrega real. El resultado valida el stage respecto del snapshot fijado, no la fuente activa histórica de SHA `a8591683...`.

### Registro, login, logout y el P1 anterior

- La suite offline de composición, Telegram y canales ejecutó 13 tests PASS; la suite WhatsApp ejecutó 4 tests PASS: **17/17 tests seleccionados aprobados**.
- La composición local reproducible del `worker-live` versionado tiene source SHA-256 `335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c` y produce el candidato histórico `bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106`. Por eso `stageRegistrationResponse` rechaza la entrada con `Unknown input fingerprint`: ese stage requiere `53207124...`, derivado de la fuente activa distinta.
- La ejecución local de `scripts/apd-core-account-runtime-qa.mjs ... --logout` terminó en `APD_CORE_RUNTIME_BLOCKED (sanitized)`; no se pudo volver a ejecutar aquí la aceptación de registro/login/logout sobre el candidato del Documento Maestro. El Documento Maestro sí conserva una ejecución previa de ese otro candidato: 16/16 escenarios PASS en el run 47209846166; se cita como evidencia histórica documentada, no como repetición local.
- El P1 anterior **sigue en el snapshot/candidato histórico**: el candidato `bb499...` conserva `pdGetAuthedUserId`, su fallback a `hinted`, y las rutas profile/listados/eligibility. No se extrapola al candidato activo de SHA `53207124...`, porque sus bytes no están en la rama y no se hicieron lecturas live para obtenerlos.
- El builder de estado de canales se detuvo con `Channel authorization anchor missing or duplicated: async function handleTelegramStatus(request, env) { 1 !== 2`. En el snapshot actual ambos handlers de estado ya muestran validación de sesión. El candidato no se generó y la prueba pareada no pudo ejecutarse (artefacto inexistente); se evitó duplicar una guarda que ya está en el source.

## Decisiones y archivos

- No se modificó código, SQL, frontend, `worker-live` ni el Documento Maestro; no se abrieron PRs ni se lanzaron Actions.
- El único archivo editado en esta rama sigue siendo este informe.
- No se ejecutaron llamadas a Worker/Cloudflare/Supabase ni se enviaron mensajes.

## Pruebas, errores y avance

- Pruebas offline seleccionadas: 17/17 PASS, con los límites de fixtures descritos arriba.
- Integración Telegram activa y QA de registro/login/logout contra la composición activa quedaron bloqueadas por falta de los bytes exactos de la composición `53207124...` en la rama. SQL no se validó porque requiere PostgreSQL 17 aislado y no se ejecutó.
- Error no funcional del builder de estado: esperaba dos anchors legacy, pero encontró uno; el snapshot ya tiene ambas rutas de estado protegidas. Sin artefacto, la prueba siguiente devolvió ENOENT.
- **Avance de esta ampliación: 67%** (promedio verificable y ponderado por partes iguales): Telegram 50% — suite unitaria offline aprobada, dispatcher/RPC no integrados ni SQL probado; WhatsApp 100% — stage y contratos offline aprobados sobre el snapshot; auth/composición 50% — source candidate revisado y P1 clasificado, pero QA de registro/login/logout no ejecutable contra el candidate activo en esta rama.

## Pendientes y reversión

- Para completar la integración Telegram sobre la composición vigente, proporcionar o hacer disponible en rama de laboratorio el source exacto `a8591683...` o el artefacto candidato `53207124...`; luego montar los RPC existentes en una ruta POST con sesión validada, rechazar el `/start <UUID>` legado y probar ambos caminos con fixtures. No reutilizar el snapshot `335a62e1...` como sustituto.
- Ejecutar la fixture PostgreSQL 17 del SQL candidato y verificar sus ACL/locks sin tocar la DB real.
- Repetir la suite de registro/login/logout y la regresión P1 contra los bytes exactos del candidato activo.
- Reversión: revertir el commit de esta actualización del informe en `lab/alertasapd-security-review-20261203` o descartar esa rama; no requiere rollback de código ni infraestructura.
