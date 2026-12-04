# Extensión del incidente: evidencia agregada de correo

- Fecha: 2026-12-04 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama: `lab/alertasapd-tests-review-20261203`.
- Base de referencia: `integration/apd-stabilization-offline-20261127`, SHA `6b420267831d75f716daed0cda40ad789caa94ff`.
- Intervalo solicitado: desde 2026-12-03 18:00 ART (2026-12-03 21:00 UTC).
- Alcance: revisión de solo lectura de metadatos públicos de Actions y archivos de cron versionados en la rama lab.
- Privacidad: no se consultaron ni guardaron otros destinatarios, contenido de mensajes ni IDs de proveedor. El destinatario afectado no se copia en este informe.
- Archivo agregado en esta extensión: este informe solamente.

## Resultado de disponibilidad de datos

No encontré un registro de entregas de correo en la evidencia pública consultada de GitHub Actions. Los endpoints consultados listan workflows y sus estados; no contienen filas por mensaje para contar entregas. La API pública de artifacts revisada no presentó artifact de email en su primera página. Por ello, “no observable” abajo significa que la fuente no permite determinar el valor; no significa cero entregas.

## Conteos que pueden verificarse

En el intervalo se revisaron **508 ejecuciones de Actions** en seis páginas: **500** con evento `pull_request`, **8** con evento `push`, **0** con evento `schedule`. La consulta está acotada por fecha de creación, no por hora de entrega.

Doce ejecuciones coincidieron con “email” por nombre o ruta. Las doce pertenecen a `.github/workflows/panel-email-visual-guard.yml`; finalizaron exitosamente como guardas visuales de PR y no son entregas. Evidencia representativa: [47205390769](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47205390769) y [47244800407](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800407). La consulta programada desde el comienzo del intervalo devolvió cero eventos `schedule`: [Actions con event=schedule](https://api.github.com/repos/apdocentepba-hub/apdocentepba-v2/actions/runs?event=schedule&created=2026-12-03T21%3A00%3A00Z..*&per_page=100).

## Matriz de entregas solicitada

| Campo | Resultado verificable en Actions | Interpretación |
| --- | --- | --- |
| Total de entregas | No observable | Actions no ofrece un registro por mensaje. No afirmar cero. |
| Entregas por slot | No observable | Los 12 matches de Actions son pruebas visuales, no ejecuciones del Worker. |
| Por estado (enviado, fallido, pendiente) | No observable | No hay eventos de entrega ni estados del proveedor en la fuente consultada. |
| Por plantilla | No observable | Los guardas visuales no acreditan qué template se usó en mensajes enviados. |
| Provider ID presente/ausente | No observable | Ningún run/artifact revisado aporta IDs por entrega. |
| Fallos o pendientes de entrega | No cuantificables | No se encontraron fallas/pending de workflow de envío, pero eso no es evidencia de entrega exitosa o ausencia de fallos en el proveedor. |

## Cron configurado y relación temporal

La [configuración wrangler.toml](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-tests-review-20261203/wrangler.toml) de la rama lab declara `0 17 * * *`, `0 21 * * *`, `0 01 * * *` y `1-59/2 * * * *`. Los tres slots diarios equivalen a 14:00, 18:00 y 22:00 ART. El inicio del intervalo coincide con el slot de 18:00 ART; el slot de 22:00 ART también coincide con la hora de inicio reportada en el incidente anterior. La ausencia de eventos `schedule` de GitHub no confirma ni descarta invocaciones de Cloudflare Worker: ese cron no es un workflow de Actions.

## Decisión, pruebas y límites

- Se mantuvo la lectura sobre GitHub Actions público y los archivos de laboratorio.
- Pruebas ejecutadas: 0. No hubo reruns, envíos, mutaciones ni llamadas a servicios live.
- Se registraron valores como “no observable” en vez de asignarles cero.
- Avance verificable: 100% de la revisión de fuentes públicas autorizadas, medido por las 508 ejecuciones listadas en el intervalo, la consulta de eventos programados y la lectura estática de la configuración de cron. La causa/volumen real de entregas permanece sin determinar.

## Pendientes

Para completar la matriz de entregas se necesitan logs operativos de la cola/Worker y del proveedor para el intervalo, procesados con salida agregada y minimización de datos personales. Esa fuente no fue consultada bajo el alcance de Actions público y sin servicios live.

## Reversión

Este commit agrega solo este informe. Para revertirlo, eliminar únicamente `docs/lab-reports/alertasapd-email-deliveries-aggregate-20261204.md` o revertir el commit en esta misma rama de laboratorio.


## Seguimiento: workflows, cron del Worker, selección y deduplicación

Fecha de consulta: 2026-12-04. Se escanearon los **150 workflows** de la rama de integración para localizar disparadores `schedule`, `workflow_dispatch` y referencias a email/digest. La ventana de esta sección comienza el 2026-12-03 18:00 ART (21:00 UTC).

### Inventario de disparadores

- Encontré cuatro workflows GitHub programados: `apd-abc-coverage-diagnostic.yml` (16:10 UTC días hábiles), `auth-production-smoke.yml` (08:17 UTC), `guard-private-data-access.yml` (11:31 UTC) y `smoke-live-worker-contracts.yml` (11:15 UTC). Ninguno es un cron de entrega de correo. La consulta de Actions desde el inicio de la ventana mostró 508 ejecuciones: 500 PR, 8 push, 0 schedule y 0 workflow_dispatch.
- Los controles de email que admiten dispatch manual son `apd-email-live-hotfix-once.yml`, `apd-live-email-forensic-once.yml`, `audit-email-renderer-live.yml`, `build-email-format-candidate.yml`, `deploy-apd-email-fix-681.yml`, `deploy-email-format-candidate.yml` y `run-apd-email-fix-candidate.yml`. Algunos leen la versión desplegada, otros suben candidatos y dos workflows pueden promover un Worker a tráfico completo. No hay disparos de dispatch de esos workflows en la ventana. `apd-daily-summary.yml` y `apd-summary-pilot.yml` son pruebas de historial/DB y piloto sin deploy, no entrega de email. `test-email-cron-stale-slot.yml` no tiene schedule ni dispatch: corre en push de su rama de prueba y PR con cambios pertinentes.
- El cron efectivo versionado está en [wrangler.toml](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/integration/apd-stabilization-offline-20261127/wrangler.toml#L18-L24): `0 01`, `0 17`, `0 21` UTC diarios y `1-59/2 * * * *` como continuación cada dos minutos. En ART los slots diarios son 22:00, 14:00 y 18:00. Esto es un trigger del Worker Cloudflare, distinto de GitHub Actions.
- La attestación GET-only previa [run 47004303343](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47004303343) reportó una versión/module `worker-diary-candidate.js` (versión `8dd0369a…`, hash `a8591683…`) el 2026-12-03 00:33:59Z, fuera de la ventana y anterior al incidente. No coincide por nombre con el módulo de cron `worker-live/worker_hotfix.js`. En el head revisado de PR #361, el workflow [APD authorized active Worker inspection](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800883) figura `skipped`. Por tanto no hay una attestación exitosa del módulo de cron en la ventana que permita afirmar qué bytes estaban activos entonces.

### Cambios relevantes desde 18:00 ART

- No aparecen commits de la ventana que modifiquen `wrangler.toml`, `worker-live/worker_hotfix.js` o `scripts/test-email-cron-stale-slot.mjs`; los filtros de historial por esos paths devuelven cero.
- [Commit 0ba1361](https://github.com/apdocentepba-hub/apdocentepba-v2/commit/0ba13610ce102fa410d9c8e5572590bf006cc7b0) agregó `scripts/apd-core-email-runtime-qa.mjs`, que ejecuta el sweep exacto aislado con proveedor/DB/ABC sintéticos. El propio harness indica `fullModuleExecuted:false`, `externalNetwork:false` y `productionWrites:0` (líneas 25, 29–58 y 73).
- [Commit 8912fe2](https://github.com/apdocentepba-hub/apdocentepba-v2/commit/8912fe25a201c6e391814df21342e349e9c7b9a1) conectó ese harness al workflow de verificación de source, después de una lectura GET-only y composición aislada. [Run 47236950578](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47236950578) falló en el paso “Execute exact email sweep with synthetic provider and database”. Los commits [84ab6a3](https://github.com/apdocentepba-hub/apdocentepba-v2/commit/84ab6a360eb600519000fa5aec007bd51a75a9b0) y [105eb3b](https://github.com/apdocentepba-hub/apdocentepba-v2/commit/105eb3bada596b0b3b8054fcdd5ba6ccefae4d6d) ajustaron fixture/helper y repitieron la QA, pero el check asociado [47241674760](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47241674760) también reporta fallo del paso de email antes de que la ejecución completa quedara cancelada. Las ejecuciones PR posteriores consultadas fueron skipped, no aprobaciones de esa QA. No descargué logs ni repetí checks.
- [Commit 9bc5e74](https://github.com/apdocentepba-hub/apdocentepba-v2/commit/9bc5e741e5427c13cc644ec76089cc1e87f390d9) añadió `scripts/apd-alert-schedule-consistency-stage.mjs` y `scripts/test-apd-alert-schedule-consistency.mjs`, una prueba frontend de horarios contradictorios/equivalentes y elegibilidad Gratis/Completo/trial. La etapa devuelve `approvedForDeploy:false`; tras revisar los 150 YAML no encontré el test referenciado por ningún workflow. No declaro aprobada su cobertura ni la confundo con el cron del Worker.

### Flujo estático y límites comprobables

- En [worker-live/worker_hotfix.js](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/integration/apd-stabilization-offline-20261127/worker-live/worker_hotfix.js): el handler clasifica slots en 14760–14774; administra slot activo/cursor/recuperación en 14796–14860; llama al sweep y registra resultado en 14863–14894. Los slots se reconocen por hora local 14/18/22 en 6091–6121. Si `getChannelStateStore(env)` no está disponible, el handler retorna antes del sweep y antes de escribir telemetría (14763–14766).
- La selección del sweep usa cursor por slot y marca slots ya terminados en 5379–5418; limita por defecto a dos usuarios por invocación (5360–5372). La selección por cuenta revisa usuario activo/email/plan, refresco ABC y preferencias antes de recorrer alertas almacenadas (5642–5733); muestra hasta cinco alertas recientes (5745–5764). No hay una prueba de integración del handler `scheduled(event,...)` con varios ticks, bindings KV y ciclo entero de usuarios.
- La dedupe combina una marca KV por usuario/slot (5649–5663) y una clave persistente por usuario/slot (5330–5344). Hallazgo estático que coincide con huecos de la suite: `reserveEmailDigestDeliveryLog` devuelve `ok:true,reserved:true` incluso si la inserción no devuelve fila; en ese caso el `id` es null (1085–1120). El sweep solo bloquea por `duplicate` o `!reservation.ok` (5882–5917), así que puede llegar a `enviarMailBrevo` sin confirmación de ID y luego intentar un insert de log posterior (5926–5964). El fixture del runtime QA modela reserva vacía en 48 y exige que el proveedor no sea llamado en 66; la ejecución CI de email falló, aunque no se inspeccionaron los logs para atribuirle la causa. El candidato offline `scripts/apd-email-delivery-audit-stage.mjs` sí requiere una reserva confirmada con ID/clave (23–24, 34–42), y su test lo cubre en `scripts/test-apd-email-delivery-audit.mjs` (18–24 y 40–50), pero el candidato marca `deployable:false` y no equivale al código activo.
- El source actual filtra alertas almacenadas por presencia de identificadores/campos y las ordena por fecha (5503–5523, 5745–5759), pero no invoca el filtro de vigencia por deadline/estado añadido por el candidato offline. La prueba del candidato cubre estado, deadlines faltantes/conflictivos y vencidos (test líneas 8–16). Esto deja un hueco de selección del Worker activo; no prueba que ese hueco explique la falta de correo.
- Telemetría persiste conteos, pero también hasta diez muestras por usuario y cursor (14204–14242); el log `CRON EMAIL SWEEP RESULT` serializa el objeto de resultado completo (14887), que puede incluir destino y respuesta de proveedor desde los samples del sweep. No consulté esos logs ni reproduzco datos personales aquí. El esquema de observabilidad merece revisión de minimización antes de usarlo para un informe agregado.

### Matriz de pruebas existentes y huecos

- `scripts/test-email-cron-stale-slot.mjs` líneas 10–24 comprueba estáticamente que limpiar un slot terminado no consume la ejecución actual y que se adopte el slot pendiente. El workflow solo lo conecta a cambios de Worker/script en PR y push de rama específica; no observé ejecución desde el corte.
- `scripts/test-live-email-cron-isolation.mjs` líneas 8–30 y `scripts/test-live-email-observability.mjs` líneas 18–40 comprueban estructura/telemetría por inspección estática; `scripts/test-live-manual-email-dedupe.mjs` líneas 72–89 comprueba claves manuales/cron. Se enlazan desde `smoke-live-worker-contracts.yml` (4–6, 23–26, 280–295), que lee el source activo y hace smoke read-only; no cuenta entregas del runtime.
- `scripts/test-apd-email-delivery-audit.mjs` y `scripts/test-apd-digest-pg17-concurrency.sh` se enlazan desde `apd-abc-expiry-audit.yml` (3–15, 31–51): tests sintéticos/offline más Postgres 17 efímero para unicidad concurrente. No hablan con el proveedor real ni validan aceptación/entrega ni el retry operativo.
- Los huecos principales son: verificar en runtime la versión activa, cron y KV binding; simular varios ticks/cursor/recovery y pérdida de KV; exigir reserva durable confirmada antes de llamar al proveedor; definir reconciliación de estado enviado/fallido/pending y reintento sin duplicar; y sustituir muestras con identificadores/destinos por telemetría agregada/redactada. Actions y fixtures no sustituyen esos datos de ejecución real.

### Restricciones de esta revisión

Pruebas ejecutadas: 0. No se accedió al runtime, base, proveedor, secretos ni payloads. No se reejecutaron workflows, no se enviaron mensajes ni se modificó lógica; solo se actualiza este informe en la rama de laboratorio.
