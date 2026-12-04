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
