# Revisión funcional y regresiones AlertasAPD

- Fecha: 2026-12-04 (America/Argentina/Buenos_Aires).
- Rama: `lab/alertasapd-functional-regressions-20261204`.
- Base: `integration/apd-stabilization-offline-20261127`, commit `6b420267831d75f716daed0cda40ad789caa94ff`.
- PR de referencia: #361, draft y sin merge; head revisado `6b420267831d75f716daed0cda40ad789caa94ff`.
- Alcance: auditoría y cambios limitados a pruebas/QA. Sin cambios de implementación ni acceso a producción.

## Trabajo

- Inventarié las suites existentes para auth/logout, sesiones, permisos Telegram/WhatsApp, planes, fechas de vencimiento y entregas de email.
- Agregué una prueba sintética offline que extrae y ejecuta solo el helper puro de slot horario desde el Worker fuente. Comprueba el mapeo UTC→ART, el cambio de fecha para el slot de las 22 ART, minutos de continuación y horas fuera de ventana.
- Conecté `test-apd-alert-schedule-consistency.mjs` y la nueva prueba de timezone al workflow offline de composición del Worker. Amplié `paths` para que cambios en esos tests y en sus fuentes relevantes activen el workflow por PR.
- No modifiqué los builders ni pruebas de canal privado que el coordinador reservó, ni el helper de QA de email que está corrigiendo en otra rama.

## Archivos modificados

- `scripts/test-apd-email-cron-timezone.mjs` — nueva suite offline de zona horaria del digest.
- `.github/workflows/apd-worker-composition.yml` — invocación de suites existentes/nueva y filtros de paths para activación por PR.
- `docs/lab-reports/alertasapd-functional-regressions-20261204.md` — este informe.

## Decisiones y cobertura revisada

- Auth/logout tiene cobertura sintética existente para sesión inválida/vencida, aislamiento por cuenta, revocación de sesión actual, segunda sesión concurrente, errores de persistencia y logout frontend con bearer anterior, timeout/fallo y clic duplicado. No cambié esa cobertura.
- Telegram/WhatsApp tienen pruebas de permisos por plan y estado, ownership y rechazo de casos vencidos, pausados o ambiguos. El helper de entitlement revisado solo cubre esos dos canales.
- La consistencia del cronograma tenía una prueba existente que no estaba invocada por el workflow revisado; ahora queda en la lista del workflow.
- La nueva prueba cubre el cálculo del slot de digest en ART sin importar módulos con efectos secundarios ni realizar llamadas de red.
- Email tiene pruebas existentes de expiración/reserva y del runtime QA, incluida elegibilidad activa e inactiva y opt-out. No encontré una matriz equivalente que afirme explícitamente los permisos de email para FREE/COMPLETO/TRIAL. Ese punto queda pendiente; no alteré el helper `scripts/apd-core-email-runtime-qa.mjs`, reservado al coordinador.
- La suite de email/runtime y las suites añadidas aquí no deben considerarse aprobadas por esta revisión: no se ejecutaron.

## Pruebas y resultados

- Tests ejecutados durante esta tarea: **0**. No ejecuté suites locales ni workflows hospedados.
- El workflow editado usa runner estándar Ubuntu, Node 22, checkout sin persistencia de credenciales y modo snapshot/offline; el YAML incluye tests y comandos `--snapshot-only`. No se creó PR ni run nuevo para esta rama.
- Evidencia CI preexistente en el head de PR #361 (no valida estos cambios posteriores):
  - Logout frontend candidato: run [47244800365](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800365), éxito.
  - Auth session regression: run [47244800870](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800870), éxito.
  - Web preference summary regression: run [47244800856](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800856), éxito.
  - ABC expiry audit offline: run [47244800846](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800846), éxito (11/11 según el registro previo).
  - Commercial consolidation policy: run [47244800837](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800837), falló después de 44/44 tests unitarios al expirar el timeout de Chrome. El timeout es un fallo separado del resultado unitario.
  - Inspección GET-only del Worker activo: run [47244800883](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800883), skipped. Verificación core de fuente activa: run [47244800346](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800346), skipped.
- No atribuyo a estas suites nuevas el resultado de otros workflows o de una revisión anterior.

## Errores y limitaciones

- No hay resultado de ejecución para los cambios de esta rama. La comprobación de CI queda pendiente por la instrucción de no reintentar workflows hospedados ni incurrir en gastos.
- El timeout de Chrome indicado arriba no invalida el resultado 44/44 unitario, y tampoco valida las modificaciones de esta rama.
- El harness de email tuvo una falla previa por helper ausente; su corrección pertenece a la rama del coordinador y no se incorporó ni verificó aquí.
- No se revisaron servicios activos ni sesiones reales. Los workflows de inspección de Worker activo estaban skipped en el head consultado.

## Avance verificable

- **Cambios autorizados: 100%** — las dos modificaciones de QA descritas están comprometidas en la rama y este informe registra alcance y límites.
- **Validación de ejecución de los cambios: 0%** — no se ejecutaron pruebas ni existe un run posterior que confirme los commits de esta rama.
- **Cobertura de permisos de email por plan: pendiente** — no cubierta por la matriz de Telegram/WhatsApp; requiere una prueba QA aislada y revisión coordinada del harness antes de declarar cobertura.

## Pendientes

- Ejecutar el workflow offline en una futura revisión autorizada, sin reintentos de los checks hospedados que el auto-review rechazó.
- Completar cobertura sintética de permisos de email para FREE/COMPLETO/TRIAL y opt-out, con el harness de email ya corregido en la rama del coordinador.
- Obtener evidencia comparable de Worker activo solo mediante un flujo autorizado; los checks existentes estaban skipped y no prueban la fuente activa.

## Reversión

Revertir los commits de esta rama en orden inverso elimina el cableado del workflow, la prueba de timezone y este informe. No se modificaron producción, datos, secretos, servicios ni el Documento Maestro.
