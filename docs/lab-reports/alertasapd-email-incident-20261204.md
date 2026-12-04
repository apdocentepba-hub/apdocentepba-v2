# Incidente: interrupción de correos de AlertasAPD

- Fecha del diagnóstico: 2026-12-04 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de laboratorio: `lab/alertasapd-tests-review-20261203`.
- Base revisada: `integration/apd-stabilization-offline-20261127`, SHA `6b420267831d75f716daed0cda40ad789caa94ff`.
- Corte informado: 2026-12-03 22:00 ART = 2026-12-04 01:00 UTC.
- Alcance: solo lectura de configuración versionada y metadatos públicos de GitHub Actions. No se consultaron secretos, Cloudflare, proveedor de correo ni servicios live; no se reejecutaron workflows ni se enviaron mensajes.
- Archivo agregado: este informe únicamente.

## Hallazgos

La configuración versionada de [wrangler.toml](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-tests-review-20261203/wrangler.toml) declara crons Worker `0 01 * * *`, `0 17 * * *`, `0 21 * * *` y `1-59/2 * * * *`. El manejador `scheduled` en [worker-live/worker_hotfix.js](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-tests-review-20261203/worker-live/worker_hotfix.js) reconoce los tres horarios diarios como crons primarios y el cron de minutos pares como continuación del slot. En horario ART (UTC−3), los primarios corresponden a 22:00, 14:00 y 18:00. Por lo tanto, el primer slot indicado coincide exactamente con el inicio reportado del incidente.

GitHub Actions no aporta una traza de esas invocaciones: la consulta pública filtrada por `event=schedule` desde el corte devolvió **0 ejecuciones** ([consulta de Actions](https://api.github.com/repos/apdocentepba-hub/apdocentepba-v2/actions/runs?event=schedule&created=2026-12-04T01%3A00%3A00Z..*&per_page=100)). Esta ausencia solo describe ejecuciones de workflows de GitHub Actions; el cron configurado en `wrangler.toml` es del Worker y no se prueba ni se observa con esa consulta.

Desde el corte, la lista de Actions devolvió 130 ejecuciones: 129 eventos `pull_request` y un `push`, sin eventos `schedule` ([página 1](https://api.github.com/repos/apdocentepba-hub/apdocentepba-v2/actions/runs?created=2026-12-04T01%3A00%3A00Z..*&per_page=100&page=1), [página 2](https://api.github.com/repos/apdocentepba-hub/apdocentepba-v2/actions/runs?created=2026-12-04T01%3A00:00Z..*&per_page=100&page=2)). Entre nombres/rutas relacionados con email, solo se encontraron estas tres ejecuciones exitosas de `panel-email-visual-guard.yml`, todas disparadas por PR y sin envío de correo:

- [47242050113](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47242050113), 2026-12-04 01:16:54Z.
- [47244391320](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244391320), 2026-12-04 01:32:50Z.
- [47244800407](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800407), 2026-12-04 01:35:52Z.

La última ejecución pública de tipo `schedule` previa al corte que aparece en Actions fue [47169482792](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47169482792), workflow “APD ABC vs APDocente - aggregate coverage diagnostic”, el 2026-12-03 18:03:44Z (15:03:44 ART), completada con éxito. No es un workflow de correo y antecede al corte.

## Línea temporal comprobable

| Hora ART | Hora UTC | Evidencia |
| --- | --- | --- |
| 2026-12-03 15:03:44 | 2026-12-03 18:03:44 | Último workflow `schedule` público anterior al corte; diagnóstico de cobertura ABC, éxito, no correo ([run 47169482792](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47169482792)). |
| 2026-12-03 22:00 | 2026-12-04 01:00 | Corte informado por el usuario y hora configurada para el cron primario `0 01 * * *` según `wrangler.toml`. No hay evidencia pública consultada de ejecución del Worker a esa hora. |
| Desde 2026-12-03 22:00 | Desde 2026-12-04 01:00 | 130 Actions consultadas; 0 `schedule`. Solo tres guardas visuales de email en PR tuvieron coincidencia por nombre/ruta; las tres terminaron en éxito y no realizan entregas. |

## Conclusión y límites

El corte de correos coincide temporalmente con un slot diario configurado en el Worker, pero la evidencia consultada no demuestra que el Worker haya omitido ese cron, que una entrega haya fallado, ni que el proveedor haya aceptado o entregado mensajes. No hay en la evidencia pública de Actions posterior al corte un fallo de workflow de envío de email; tampoco hay un workflow programado de GitHub que represente ese cron. Para distinguir entre invocación ausente, falla de selección/cola, rechazo del proveedor o entrega/rebote harían falta logs operativos del Worker y del proveedor, que quedaron fuera del alcance de solo lectura pública indicado.

## Errores, pruebas y avance

- Pruebas ejecutadas: 0. Solo se consultaron metadatos públicos y archivos versionados.
- Error de envío confirmado por Actions: ninguno.
- Ejecución programada de GitHub Actions después del corte: 0 observadas.
- Avance verificable: 100% de la revisión asignada, medido por consulta de las dos páginas completas de ejecuciones desde el corte, filtro por `schedule`, revisión de coincidencias de email y lectura estática de cron y manejador en la rama de laboratorio. No representa diagnóstico definitivo del plano de ejecución del Worker ni del servicio de correo.

## Pendientes

- Comparar los logs del Worker alrededor de 2026-12-04 01:00 UTC con las ejecuciones de continuación del slot.
- Verificar, por un canal operativo autorizado, el estado de cola y los resultados/errores del proveedor en ese intervalo.
- Correlacionar un mensaje omitido con estado de suscripción, elegibilidad, deduplicación y destinatario sin exponer datos sensibles.

## Reversión

El commit agrega únicamente este informe en la rama de laboratorio. Revertir el commit de creación del archivo o eliminar únicamente `docs/lab-reports/alertasapd-email-incident-20261204.md` en esa misma rama.
