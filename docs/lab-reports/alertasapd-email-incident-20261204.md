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


## Ampliación: SELECT acotado por cuenta y franjas (2026-12-04)

### Alcance y minimización

Se consultó la cuenta indicada por el usuario mediante SELECT en el proyecto Supabase de APDocentePBA. Las consultas devolvieron únicamente conteos, flags, plan/estado y marcas de tiempo. No se seleccionaron ni leyeron hash de contraseña, nombre, UUID, email, dirección de destino, cuerpos de correo, payloads ni valores de `provider_response`; para estos últimos sólo se contó si la columna era NULL o no. No se leyeron filas de otros destinatarios. No hubo escrituras.

### Resultados

- La cuenta coincide con una fila activa. Existe una fila de preferencias y ambas banderas `alertas_activas` y `alertas_email` son `true`.
- La suscripción tiene una fila con `status=ACTIVE` en mayúsculas, `plan_code=INSIGNE`, `trial_ends_at=2026-05-03 14:22:37 UTC` y `current_period_ends_at=2100-05-31 22:50:34 UTC`. Se comprobó explícitamente: 1 fila con `ACTIVE`, 0 con `active` exacto en minúscula, 1 al comparar sin distinguir mayúsculas. La consulta final no filtró por minúsculas, evitando excluirla. La fila indica estado activo en la BD, pero `INSIGNE` es un código legado y no basta por sí solo para afirmar qué entitlement efectivo aplica en la lógica comercial vigente.
- En `notification_delivery_logs`, los registros agregados de `sent_alert_digest` suman 616 y los 616 tienen `provider_message_id` presente; su última marca es 2026-12-03 09:01:37.988767 UTC (06:01:37.988767 ART). Es evidencia de acuses/IDs históricos registrados, no confirmación de entrega al buzón. Hubo 3 filas históricas `sending_alert_digest` sin `provider_message_id`, la más reciente del 2026-10-30 21:00:35 UTC; ninguna cae en la ventana analizada. También hay 1 `sent_initial` histórico con ID de proveedor.
- En las ventanas locales 2026-12-03 18:00–19:00 ART, 22:00–23:00 ART y 2026-12-04 06:00–07:00 ART no hay filas email de `notification_delivery_logs` ni filas de `alert_notifications`. Tampoco hay filas email de `notification_delivery_logs` desde el inicio de la revisión ampliada (2026-12-03 18:00 ART) hasta 2026-12-04 11:25 ART.
- No hay filas de email para esta cuenta en `pending_notifications`, en ningún estado. Esto incluye cero pendientes y cero errores registrados en esa cola.
- `user_offer_state` tiene 525 filas asociadas; 7 figuran activas y las 7 tienen `first_emailed_at` y `last_emailed_at` nulos. No se consultó `offer_payload`. Es una señal para revisar el filtro de elegibilidad y el flujo de barrido, pero no prueba que las 7 ofertas debieran haber generado correos.
- El log unificado de Supabase mostró actividad agregada de proyecto en el intervalo, pero no es log de entrega de Brevo ni proporciona correlación segura por esta cuenta; no se leyó contenido de log con datos personales.

### Conclusión de cuenta

Se confirma **ausencia de un despacho registrado para esta cuenta** en las tres franjas, con preferencias de email activas y una suscripción que figura `ACTIVE`. Los registros disponibles muestran acuses históricos hasta las 06:01 ART del 03/12, antes del corte reportado. No hay cola pendiente/error ni acuse de proveedor posterior al corte en las tablas revisadas. Esto no prueba una falla del proveedor: no hay una solicitud de envío registrada para estas franjas que permita atribuirle un rechazo o rebote. La ausencia de fila tampoco descarta por sí sola una llamada que hubiera ocurrido sin registrarse.

No se confirma si la causa fue falta de ofertas elegibles, filtro comercial, cron omitido, interrupción antes de registrar el intento o instrumentación incompleta. Los flags no explican el faltante y el plan legado requiere validar la semántica del entitlement en el Worker activo.

### Consultas, pruebas y errores

- Solo consultas SELECT de agregación sobre `users`, `user_preferences`, `user_subscriptions`, `notification_delivery_logs`, `alert_notifications` y `pending_notifications`; SELECT agregado adicional sobre `user_offer_state`. No se ejecutaron tests, Actions, Worker/proveedor, ni envíos.
- Las franjas consultadas corresponden a 21:00–22:00 UTC del 03/12, 01:00–02:00 UTC del 04/12, y 09:00–10:00 UTC del 04/12.
- Un intento inicial de consultar metadatos del log unificado mediante `system.columns/currentDatabase()` fue rechazado por la superficie ClickHouse restringida. No accedió a filas de la cuenta ni modificó datos; se continuó con una consulta agregada permitida y sin valores personales.
- Avance: 100% de las consultas delimitadas a esta cuenta/franjas ejecutadas; 0% de atribución de causa raíz. Resultado verificable: ninguna fila de despacho/cola en las ventanas y flags de email habilitados.

### Pendientes y reversión de esta ampliación

Correlacionar el registro de cron Worker activo y los filtros de elegibilidad con la hora de corte; después revisar los eventos de proveedor sólo si existe un ID de mensaje de ese período. Mantener la revisión de cualquier proveedor en agregados, sin cuerpos, destinos ni respuestas crudas. No reencolar ni enviar hasta aclarar si existió intento previo y su idempotencia.

Esta ampliación sólo modifica el informe. Revertir el commit que la agrega a la rama lab o descartar la rama; no necesita rollback de datos ni infraestructura.


## Ampliación: Edge Functions y correlación de logs

### Inventario de despliegue disponible

- El proyecto Supabase de APDocente estaba `ACTIVE_HEALTHY`. `list_edge_functions` devolvió `functions: []`: no hay una Edge Function desplegada en este proyecto, ni versión o timestamp de deploy de función que inspeccionar.
- El árbol de la rama de laboratorio tenía 924 entradas y ninguna ruta `supabase/functions` ni función de digest bajo ese directorio. El código versionado de envío revisado está en los módulos `worker-live/worker_hotfix.js`, `worker-live/email_queue_hotfix.js` y `worker-live/worker_email_queue_hotfix.js`, que son fuente de Worker, no evidencia de despliegue Supabase Edge.
- El Documento Maestro conserva una lectura GET-only histórica del Worker Cloudflare: versión `8dd0369a-b6bc-4924-952c-d82ceeb05af1`, módulo SHA-256 `a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85`. Es evidencia anterior al corte, no una lectura fresca ni prueba de que ese módulo siguiera activo en los slots investigados.

### Logs y capacidad de correlación

- Para 2026-12-03 18:00 ART–2026-12-04 07:00 ART (2026-12-03 21:00–2026-12-04 10:00 UTC), los logs unificados del proyecto contienen 2.274 `edge_logs`, 264 `postgrest_logs`, 177 `postgres_logs` y 1 `supavisor_logs`; no hay filas `function_edge_logs` en ese intervalo.
- Son conteos de proyecto, no logs de ejecución del Worker Cloudflare ni eventos de Brevo. No se leyó valores de log attributes, paths crudos, secretos, destinatarios ni cuerpos. La sesión no dispone de inventario/logs de Cloudflare o consola de proveedor para este incidente.
- Sí es posible asociar las filas persistidas de preferencias, suscripción, estado de oferta y entrega al registro de la cuenta mediante un join acotado en SELECT, ya usado arriba. **No** se puede vincular de forma fiable esa cuenta con una decisión de selector/elegibilidad a partir de los logs disponibles: no hay logs `function_edge_logs`, decisión por oferta o descarte por usuario, ni log de barrido del Worker correlacionable. Los siete estados activos sin marca de email no son prueba de que el selector debiera elegirlos.

### Pruebas, errores, avance y pendientes

- Solo lectura: inventario de Edge Functions, estado de proyecto, árbol de fuente de la rama y conteos de logs agregados. No se ejecutaron tests, Actions, deploys, Worker, proveedor ni SQL mutante.
- Un primer intento de inspección del catálogo interno de columnas ClickHouse fue rechazado porque `currentDatabase()` está restringida; al retirar esa función, `system.columns` tampoco está expuesta. Se usó la consulta permitida sobre la tabla `logs`; no se inspeccionaron valores de logs.
- Avance de esta ampliación: **100% del inventario Supabase disponible consultado**; **0% de verificación de despliegue Worker/Cloudflare posterior al corte y de atribución a elegibilidad/selector**.
- Pendiente: lectura GET-only del Worker Cloudflare activo y su cron para las horas referidas, más logs sanitizados del barrido que incluyan conteos por motivo de inclusión/descarte. Para atribución de proveedor se requiere evento Brevo por IDs de mensaje ya registrados, si existe, siempre en agregados y sin exponer respuestas crudas o destinatarios.
- Reversión: revertir el commit que agrega esta sección al informe en la rama lab; no requiere cambios en datos ni infraestructura.
