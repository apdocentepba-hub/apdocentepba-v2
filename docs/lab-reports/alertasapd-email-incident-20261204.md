# Informe de incidente de correo AlertasAPD — revisión estática

## Fecha, base y commit revisado

- Fecha del informe: 2026-12-04 (ART).
- Incidente informado: ausencia de correos desde 2026-12-03 22:00 ART.
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de trabajo: `lab/alertasapd-frontend-review-20261203`, head al revisar `9e50ad4386832e8c49883592aae93c4dba2b26c7`.
- Base declarada: `integration/apd-stabilization-offline-20261127`, head `6b420267831d75f716daed0cda40ad789caa94ff`.
- La revisión cubrió principalmente `worker-live/worker_hotfix.js` (blob `95dad32d39decdf241400eee85484588eafb3559`), `wrangler.toml` (blob `59c176e1025eee8cb4c1b8b879933ef7b7723471`) y el baseline documentado `docs/APD_WORKER_APPROVED_LIVE_BASELINE_20261112.json`.

## Trabajo realizado

- Inspeccioné el disparador programado, el cursor y estado KV, la selección de destinatarios, elegibilidad/plan, deduplicación y reserva, la llamada a Brevo, el registro del acuse y la telemetría.
- No consulté valores de secretos, runtime live, logs de producción o cuentas; tampoco envié correo ni ejecuté pruebas.
- Consulté el baseline aprobado del Worker: al 2026-11-12 registraba versión activa `8d0d65d9-a338-45d2-b7e9-68879f35b6d8`, módulo `worker-cors-candidate.js`, tráfico 100% y los cuatro crons del manifiesto. Ese documento afirma expresamente que `worker-live/worker_hotfix.js` es una instantánea antigua y no debe desplegarse sin recaptura/verificación.
- El archivo `worker-live/worker-cors-candidate.js` citado por el baseline no está en esta rama (lectura GitHub devolvió 404). El baseline es histórico: no demuestra qué versión ni configuración estaban activas el 2026-12-03.

## Hallazgos e hipótesis priorizadas

1. **P1 — Paridad de runtime no confirmada; no se puede atribuir causa al código de esta rama.**  
   `wrangler.toml:2, 13, 20-24` declara como main `worker-live/worker_hotfix.js`, cuatro crons y binding `EMAIL_SWEEP_STATE`, pero sus propios comentarios señalan que no es una fuente de deploy directo. El baseline aprobado anterior documenta otro módulo activo. Primero hay que obtener metadata actual del Worker y comparar versión/hash, rutas y configuración con la hora del incidente.

2. **P1 — El scheduler puede salir antes de barrer.**  
   En la implementación inspeccionada, `worker-live/worker_hotfix.js:14760-14775` retorna si falta KV de estado o si `event.cron` no coincide con una de las tres expresiones principales o la de continuación. El cron principal `0 01 * * *` corresponde a 22:00 ART si la ejecución programada se expresa en UTC. Confirmar cron recibido, ejecuciones y presencia del binding en runtime; la configuración del TOML por sí sola no prueba que esté aplicada. La ruta de continuación sin slot activo solo revisa salud y retorna (`14780-14794`).

3. **P1 — La tanda puede procesar cero destinatarios o avanzar de a dos.**  
   `runEmailAlertsSweep` consulta preferencias con `alertas_activas=true` y `alertas_email=true`; usa cursor KV y tamaño predeterminado de 2 usuarios por ejecución (`5330-5418`, `5410-5470`). Luego exige usuario activo, email, plan vigente, refresh ABC exitoso y alertas almacenadas/visibles (`worker_hotfix.js:5650-5710`, `5710-5860`). Estos filtros pueden producir cero envíos sin error de proveedor. Revisar en `worker_runs` contadores agregados por etapa, `skip_reason_counts`, cursor y estado final del slot; evitar exportar emails, IDs o contenido de alertas.

4. **P1 — Reserva de deduplicación bloquea envíos repetidos; una reserva incompleta puede quedar como `sending`.**  
   La clave automática es `email_digest:<slot>:<user>` (`5330-5344`). Se inserta `sending_alert_digest` antes de llamar al proveedor y una colisión se trata como duplicado y se omite (`1085-1141`, `5874-5926`). El cierre cambia a `sent_alert_digest` o `failed_alert_digest` según el resultado de la llamada (`1148-1175`). Consultar conteos por slot/estado y edad de filas, fallos de reserva y restricciones de unicidad. El Documento Maestro ya registraba históricamente 6 filas `sending_alert_digest` >24 h; es una pista previa, no evidencia del incidente actual. Reconciliar esos casos con acuses del proveedor antes de cualquier reenvío; no borrar ni reenviar a ciegas.

5. **P1 — El resultado HTTP de Brevo no prueba entrega al buzón.**  
   `enviarMailBrevo` requiere una API key y configura remitente; llama a `POST https://api.brevo.com/v3/smtp/email` y devuelve `response.ok`, status y cuerpo (`1600-1650`). Un error de configuración devuelve 500. La ruta registra el `provider_message_id` cuando está disponible; HTTP 2xx solo acredita aceptación del request, no entrega final (`1148-1175`, `5926-6008`). Correlacionar conteos y IDs de mensaje (redactados/pseudonimizados) con eventos transaccionales de Brevo: accepted, delivered, bounce, blocked o deferred. No compartir API keys ni destinatarios.

6. **P2 — La telemetría del cron puede ser incompleta o retrasada.**  
   `recordObservedEmailCron` escribe `worker_runs` con slot, procesados, intentos, enviados, fallidos, omitidos y razones agregadas; también guarda hasta 10 muestras con identificadores en la implementación actual (`14204-14249`). El health check lee las últimas 50 ejecuciones y genera `system_errors` si no encuentra un slot finalizado y limpio (`14151-14196`). El scheduler agenda el registro con `ctx.waitUntil` (`14863-14894`). Obtener filas/logs en ventana temporal y compartir solo agregados; verificar también errores de telemetría/almacenamiento porque ausencia de fila no demuestra ausencia de invocación.

## Revisión del destinatario informado

La dirección informada, `ayegrz@gmail.com`, solo puede recibir el digest si se resuelve a un `user_id` de la aplicación. El flujo inspeccionado selecciona primero IDs desde `user_preferences` donde **ambas** columnas `alertas_activas` y `alertas_email` son true (`worker_hotfix.js:5409-5433`). Si una es false/null, no hay fila o el query falla, la cuenta queda fuera de la selección. En el caso de error de consulta, el catch convierte el resultado en lista vacía (`prefError` queda en el resultado); el sweep devuelve `ok: true` con cero procesados y puede marcar el slot terminado (`5433-5470). Esto es hipótesis de código, no un dato confirmado sobre esta cuenta.

Para los IDs seleccionados, el flujo requiere que el usuario resuelto esté activo y tenga email (`5650-5685); resolver plan fallido se convierte en null y se reporta con la misma razón agregada `plan_expired_or_inactive` que un plan no vigente (`resolverPlanUsuario(...).catch(() => null)`, `5687-5707). También se omite si el refresh ABC falla, si no quedan alertas activas en `user_offer_state`, o si tras normalizar no hay alerta visible (`worker_hotfix.js:5500-5580`, `5710-5860). La revisión del código no permite saber qué condición cumple este usuario.

En deduplicación, el KV puede omitir a un usuario ya marcado como enviado en ese slot (`email:slot:<slot>:user:<id>:sent`; `5615-5645`); además, la reserva única `email_digest:<slot>:<user>` produce skip si ya se reservó/envió para ese slot (`5330-5344`, `5874-5926). Una reserva que quedó en estado `sending_alert_digest` también merece correlación antes de concluir que el correo nunca fue aceptado.

**Comparación con Gmail:** la cuenta de aplicación no se puede verificar contra Gmail desde esta sesión: el inventario del conector Gmail disponible no incluye `ayegrz@gmail.com`. No consulté bandejas ni mensajes. El Worker envía por Brevo; Gmail no interviene en la selección ni en el envío del digest. La falta de conexión Gmail solo impide comprobar recepción, spam, pestañas o reglas del buzón mediante esa API; no demuestra que Brevo no haya aceptado el mensaje.

Para confirmar específicamente la exclusión/inclusión, hace falta una correlación protegida y temporal entre dirección y user ID realizada por quien tenga acceso autorizado a la base, y devolver solo: booleanos de `alertas_activas`/`alertas_email`, estado activo/email-presente, resultado/código agregado de plan, cantidad de alertas elegibles, skip reason, estado del slot, indicadores de dedupe y estado de reserva/acuse. No adjuntar dirección, user ID, payload, oferta ni claves de dedupe en el informe o canales compartidos.

## Comparación integración, PR y rama de laboratorio

- PR #361 está abierto como draft, base `main` en `97ca357b6a810f93b06e4079e4edce5b2dd494bb`, head `integration/apd-stabilization-offline-20261127` en `6b420267831d75f716daed0cda40ad789caa94ff`. La rama de laboratorio hereda ese head; el commit actual de rama solo agrega informes.
- En ambos refs, `worker-live/worker_hotfix.js` resuelve al mismo blob `95dad32d39decdf241400eee85484588eafb3559`. Por lo tanto, el código del digest revisado es idéntico entre integración y laboratorio. El PR #361 no lista `worker-live/worker_hotfix.js` ni `wrangler.toml` entre sus archivos cambiados; la presencia de scripts offline de auditoría no cambia por sí sola la ruta activa.
- Ruta de destinatarios en ese snapshot: `runEmailAlertsSweep` usa `user_preferences?alertas_activas=is.true&alertas_email=is.true`, ordena por `user_id` ascendente y pagina con cursor KV y límite por tanda (por defecto 2) (`worker_hotfix.js:5330-5344, 5379-5454`). Si la consulta falla, el catch produce una lista vacía y el resultado incluye `pref_error`; en el cron con cursor, cero filas marcan el slot como terminado (`5421-5454`).
- Después de la selección, descarta un ID ya marcado enviado en el slot; luego exige usuario activo y email presente, plan resuelto y activo, y refresh de ofertas ABC exitoso (`5644-5710`). El refresh revalida ambos flags, busca ofertas publicadas por distrito, deduplica ofertas de origen, y aplica las preferencias de distrito, cargo/materia, nivel/modalidad y turno antes de sincronizar `user_offer_state` (`worker_hotfix.js:5244-5289, 10709-10749`). La carga del digest toma filas `user_offer_state.is_active=true` y exige identidad de oferta reconocible (`5503-5525`); luego solo presenta alertas normalizadas/visibles. Las fechas de actividad/cierre se usan para ordenar (`5468-5498`), no como filtro de hora de envío.
- Horarios: las tres ventanas globales del digest son 14:00, 18:00 y 22:00 en `America/Argentina/Buenos_Aires` (`worker_hotfix.js:6091-6122)); el scheduler las corresponde a crons `0 17 * * *`, `0 21 * * *`, `0 01 * * *` UTC más continuación cada 2 minutos (`14760-14775`, `wrangler.toml:20-24`). En esta ruta no encontré una ventana horaria personalizada de envío por usuario. `matchTurno` compara el turno de la oferta con preferencia laboral del usuario; no es una restricción de horario del cron (`10615-10629`).
- En este digest no aparece una operación separada de queue claim: el avance es por cursor KV, se omite si existe la marca KV de usuario enviado, y la reserva en `notification_delivery_logs` inserta `sending_alert_digest` con clave única `email_digest:<slot>:<user>` antes de Brevo; conflicto duplicado omite la llamada y error de reserva la cuenta como fallo (`5649-5662, 5330-5344, 1085-1141, 5870-5926`).
- El PR también contiene `apd-alert-schedule-consistency-stage.mjs` y `apd-schedule-entitlement-audit-stage.mjs`, que generan candidatos separados para comparar horarios de ofertas en UI y auditar acceso a `/account/schedule`. No son filtros del digest programado y sus candidatos no certifican comportamiento live.
- Límite de atribución: la equivalencia de blobs demuestra qué código hay en esas refs, no cuál estaba desplegado. El baseline histórico del 2026-11-12 identifica un módulo activo distinto y ausente en esta rama; sin versión/módulo/runtime metadata de la ventana del incidente, no puede afirmarse que ninguno de estos gates fuera el ejecutado en producción.

## Evidencia concreta necesaria para diagnosticar

Ventana inicial: 2026-12-04 01:00 UTC en adelante (equivalente informado a 2026-12-03 22:00 ART), ampliada hacia atrás al menos 30 minutos para ver el cron anterior.

1. Cloudflare: versión y módulo activos en esa ventana, timestamp de publicación, porcentaje de tráfico, crons aplicados y ejecuciones/fallos del scheduler; confirmar presencia del binding KV y de los bindings de base/proveedor con valores siempre redactados.
2. Logs de Worker para `CRON EMAIL SLOT START`, `CRON EMAIL SWEEP RESULT`, `CRON EMAIL SLOT FINISHED`, `CRON EMAIL HEALTH`, `CRON EMAIL SWEEP UNHANDLED`, `EMAIL CRON TELEMETRY FAILED` y errores de expiración/background. Incluir timestamp, cron recibido, slot, versión y status, sin headers, secretos, email, IDs ni payload.
3. Supabase/telemetría: `worker_runs` del job `email_alerts_cron` y `system_errors` para la ventana, solo contadores por estado/etapa/razón; cursor/finished y cantidad/edad de reservas `sending_alert_digest` por slot. Evitar muestras con user_id/destination.
4. Configuración runtime: presencia booleana de una API key de Brevo válida y de sender configurado, binding KV presente, conectividad de telemetría/base y cron expressions aplicadas. No pedir ni registrar valores secretos.
5. Brevo: totales y eventos por hora/estado en la ventana y correlación de IDs de mensaje con los registros del Worker. El panel de proveedor es la evidencia necesaria para diferenciar aceptación de entrega/rebote.

## Pruebas, resultados y errores

- Pruebas ejecutadas: ninguna.
- Proveedor/email: ninguna llamada.
- Resultado: revisión estática terminada; no hay evidencia runtime suficiente para determinar causa raíz.
- Errores encontrados en la revisión: el baseline menciona un módulo activo que no existe en la rama revisada y el TOML/código inspeccionados no acreditan paridad con producción. No se observó evidencia del incidente live.

## Avance verificable

- 100% de la revisión de código acordada: scheduler, worker de digest, gates de elegibilidad, dedupe/reserva, acuse de proveedor y monitoreo inspeccionados.
- Diagnóstico causal: indeterminado hasta recibir los artefactos de runtime y proveedor indicados arriba. El porcentaje no mide resolución del incidente.

## Pendientes

- Obtener los cinco grupos de evidencia de la sección anterior, con datos sensibles redactados y en ventana UTC.
- Comparar módulo/version/config real activo contra la fuente que se confirme como vigente.
- Trazar una muestra controlada solo mediante revisión de eventos existentes, con autorización operativa separada si se decide cualquier envío; este informe no ejecutó ninguno.
- Correlacionar reservas en estado `sending` antes de considerar reintentos.

## Reversión

Este cambio añade únicamente este informe en la rama `lab/alertasapd-frontend-review-20261203`. Para revertirlo, eliminar `docs/lab-reports/alertasapd-email-incident-20261204.md` o revertir el commit de documentación correspondiente en esa rama. No aplicar reversión a `integration`, `main` ni producción.
