# Informe de incidente: correos no recibidos desde 2026-12-03 22:00 ART

## Identificación

- Fecha de revisión: 2026-12-04 (ART).
- Ventana reportada: desde 2026-12-03 22:00 ART (2026-12-04 01:00 UTC); fin no indicado.
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de laboratorio: `lab/alertasapd-security-review-20261203`.
- Base del trabajo: `integration/apd-stabilization-offline-20261127`, head documentado `6b420267831d75f716daed0cda40ad789caa94ff`.
- Head de la rama al iniciar: `f89ee48703a68b96aa95062f71558a06e3949d2b`.
- Alcance: lectura de documentación, código/configuración versionados y disponibilidad de herramientas para telemetría. No se ejecutaron Actions ni pruebas, no se llamaron Worker/proveedor, y no se consultó ni modificó la base de datos.

## Resumen

La falta de correos desde las 22:00 ART es un reporte del usuario; no encontré telemetría posterior al corte que lo corrobore o identifique causa. La cadena versionada apunta a Brevo y muestra un cron declarado para 01:00 UTC, que coincide con el comienzo reportado. El archivo fuente local del repositorio no está acreditado como la versión que estaba desplegada en ese momento. Por eso, la coincidencia horaria y los defectos potenciales del código son pistas, no una causa confirmada.

## Evidencia revisada

- El Documento Maestro conserva evidencia histórica de una inspección GET-only del Worker: versión `8dd0369a-b6bc-4924-952c-d82ceeb05af1`, SHA-256 de módulo `a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85`. Esa evidencia es anterior al corte reportado y no confirma qué versión corría el 2026-12-04 01:00 UTC ni sus resultados de envío.
- En la rama de laboratorio, `wrangler.toml` (blob `59c176e1025eee8cb4c1b8b879933ef7b7723471`, líneas 20–21) declara cron `0 01 * * *`, `0 17 * * *`, `0 21 * * *` y continuación `1-59/2 * * * *`. `worker-live/worker_hotfix.js` (blob `95dad32d39decdf241400eee85484588eafb3559`, líneas 14771–14774) reconoce las mismas expresiones. La línea 01:00 UTC coincide con 22:00 ART. No hay un evento de cron, log de inicio/cierre, conteo de errores ni hash del Worker activo posterior al corte para confirmar que esa configuración se ejecutó.
- El snapshot versionado de `worker-live/email_queue_hotfix.js` (blob `4230a164e9e31f9ca08ebe49620a9e1ff52a8834`) configura el endpoint transaccional `https://api.brevo.com/v3/smtp/email` (líneas 115–155), carga hasta 250 notificaciones email con estado pending (líneas 242–247 y 276–277), y cambia filas a `sent` si el proveedor responde éxito o a `failed_send` si falla (líneas 335–346). La respuesta de proveedor se captura en código, pero no se obtuvo ningún registro de esa ejecución. La aceptación del envío por el endpoint no demuestra entrega al buzón ni ausencia de rebote.
- El mismo código devuelve `brevo_not_configured` si faltan credenciales o remitente y captura el estado/cuerpo de respuestas fallidas. Sin registros de ejecución, no es posible comprobar secreto ausente/rotado, error de autenticación, rate limit (por ejemplo HTTP 429), error transitorio ni respuesta de aceptación.
- El módulo de cola no presenta reintento dentro de `processPendingEmailQueue`: ante una falla marca las filas `failed_send`. No determiné si una ruta de recuperación externa las vuelve a poner en cola. Esto es un riesgo estático de ese snapshot, no evidencia de que haya ocurrido ni de que el snapshot esté desplegado.
- `worker-live/worker_email_queue_hotfix.js` (blob `fe30f65282536346dd57023170a9afe34041c0bd`, líneas 63–70) delega los eventos programados al Worker base y luego inicia el procesador de cola. La revisión no establece que ese wrapper estuviera instalado/activo durante la ventana.
- Las herramientas de esta sesión no ofrecen una conexión Cloudflare Worker ni Brevo. La única área Render visible se identifica como FLUYNOVA, ajena a APDocentePBA; no consulté sus servicios. GitHub permite revisar fuentes y ejecuciones existentes, pero eso no aporta logs de cron o entrega del Worker para la ventana indicada. No consulté tablas de cola/logs ni secretos.

## Evaluación por hipótesis

| Área | Evidencia disponible | Estado |
| --- | --- | --- |
| Cola / reservas | Contrato estático del snapshot: toma filas pending y marca éxito/falla; sin conteos de filas posteriores al corte | Causa no determinada |
| Autenticación / configuración de Brevo | El código exige API key y remitente; no hay estado de configuración ni respuesta del proveedor para la ventana | Causa no determinada |
| Rate limits / bounces / entrega | No hay eventos de proveedor, IDs de mensaje, eventos de entrega/rebote ni métricas disponibles | Sin evidencia; no equivale a cero bounces |
| Cron | Horario declarado en un snapshot incluye 01:00 UTC; no hay ejecución observada de ese cron ni fuente activa correlacionada | Coincidencia temporal; ejecución no verificada |

No confirmo una falla de cola, secreto, límite, rebote ni cron. Tampoco puedo concluir que el proveedor no recibió solicitudes.

## Acciones realizadas, pruebas y resultados

- Solo lectura de Documento Maestro y archivos versionados listados arriba; se conservaron hashes de blobs y referencias de línea para reproducir la revisión.
- Se inventariaron los conectores de observabilidad disponibles. No se encontró acceso de sesión a logs de Cloudflare/Brevo/APD; no se consultó el workspace Render ajeno.
- No se ejecutaron tests, SQL, endpoints, workflow/Actions, envío ni reenvío de mensajes.
- Resultado causal: inconcluso por falta de telemetría runtime posterior al corte.

## Avance verificable

- **100% de la revisión de las fuentes y herramientas accesibles en esta sesión**: cron declarado, integración de cola/proveedor y disponibilidad de logs fueron inspeccionados.
- **0% de atribución causal**: no se obtuvieron registros post-corte de ejecución del Worker, estados de cola o proveedor. Este porcentaje no mide el estado del servicio.

## Pendientes para cerrar el incidente

Obtener, con acceso de solo lectura y sin exponer destinatarios, el intervalo desde 2026-12-04 01:00 UTC:

1. Versión/hash activo del Worker y cron configurado en ese momento; eventos de cron iniciados/finalizados, duración, conteos y errores sanitizados.
2. Conteos agregados de `pending_notifications` y `notification_delivery_logs` por estado/canal/hora, junto a reservas y fallas, sin exportar emails, user IDs ni payloads.
3. En Brevo, resumen transaccional por hora/tag: aceptados, entregados, diferidos, hard/soft bounce, bloqueados, rate limits y errores de autenticación; correlación solo por IDs técnicos minimizados.
4. Si el proveedor aceptó mensajes pero no hay entrega, revisar eventos de rebote/dominio/remitente y confirmar con uno o más destinatarios de control autorizados, sin reenvío masivo.
5. Correlacionar las evidencias antes de decidir reencolar. No reejecutar el cron ni reenviar hasta confirmar idempotencia y estado del proveedor.

## Reversión

El único archivo nuevo de esta actualización es este informe. Revertir el commit que lo agrega en `lab/alertasapd-security-review-20261203` o descartar esa rama. No requiere cambios de código, base de datos, proveedor, Worker, Actions, integración ni producción.
