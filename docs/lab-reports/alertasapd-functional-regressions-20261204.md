# Revisión funcional y regresiones AlertasAPD

- Fecha: 2026-12-04 (America/Argentina/Buenos_Aires).
- Rama: `lab/alertasapd-functional-regressions-20261204`.
- Base: `integration/apd-stabilization-offline-20261127`, commit `6b420267831d75f716daed0cda40ad789caa94ff`.
- PR de referencia: #361, draft y sin merge; head revisado `6b420267831d75f716daed0cda40ad789caa94ff`.
- Alcance: auditoría y cambios limitados a pruebas/QA. Sin cambios de implementación ni acceso a producción.

## Trabajo

- Inventarié las suites existentes para auth/logout, sesiones, permisos Telegram/WhatsApp, planes, fechas de vencimiento y entregas de email.
- Agregué una prueba sintética offline que extrae y ejecuta solo el helper puro de slot horario desde el Worker fuente. Comprueba el mapeo UTC→ART, el cambio de fecha para el slot de las 22 ART, minutos de continuación y horas fuera de ventana.
- Agregué una matriz offline que extrae `runEmailAlertsSweep` y `isPlanActivo` del candidato `worker-live/worker_hotfix.js` (blob revisado `95dad32d39decdf241400eee85484588eafb3559`). Con dependencias sintéticas, caracteriza FREE, COMPLETO, TRIAL_7D, planes vencidos, error de resolución y opt-out en el barrido regular (el filtro de preferencias excluye al usuario antes del provider).
- Conecté `test-apd-alert-schedule-consistency.mjs` y la nueva prueba de timezone al workflow offline de composición del Worker. Amplié `paths` para que cambios en esos tests y en sus fuentes relevantes activen el workflow por PR.
- No modifiqué los builders ni pruebas de canal privado que el coordinador reservó, ni el helper de QA de email que está corrigiendo en otra rama.

## Archivos modificados

- `scripts/test-apd-email-cron-timezone.mjs` — nueva suite offline de zona horaria del digest.
- `scripts/test-apd-email-entitlement-matrix.mjs` — caracterización offline de la compuerta de plan/email y opt-out del candidato.
- `scripts/test-apd-alert-schedule-consistency.mjs` — caso sintético que atraviesa el filtro hash-pinned con módulos M1/T0.
- `.github/workflows/apd-worker-composition.yml` — invocación de suites existentes/nueva y filtros de paths para activación por PR.
- `docs/lab-reports/alertasapd-functional-regressions-20261204.md` — este informe.

## Decisiones y cobertura revisada

- Auth/logout tiene cobertura sintética existente para sesión inválida/vencida, aislamiento por cuenta, revocación de sesión actual, segunda sesión concurrente, errores de persistencia y logout frontend con bearer anterior, timeout/fallo y clic duplicado. No cambié esa cobertura.
- Telegram/WhatsApp tienen pruebas de permisos por plan y estado, ownership y rechazo de casos vencidos, pausados o ambiguos. El helper de entitlement revisado solo cubre esos dos canales.
- La consistencia del cronograma tenía una prueba existente que no estaba invocada por el workflow revisado; ahora queda en la lista del workflow.
- La nueva prueba cubre el cálculo del slot de digest en ART sin importar módulos con efectos secundarios ni realizar llamadas de red.
- Email tiene pruebas existentes de expiración/reserva y del runtime QA, incluida elegibilidad activa/inactiva y opt-out. La nueva matriz observa el contrato del candidato: la compuerta llama a `isPlanActivo`, y las tres fixtures con estado activo y fecha futura (FREE, COMPLETO, TRIAL_7D) pasan la compuerta genérica `isPlanActivo`; las expiradas y el error de resolución no llegan al proveedor; el opt-out queda fuera por la selección normal de `alertas_email=is.true`. Esto caracteriza el código actual y no establece una política comercial: la implementación no discrimina FREE de COMPLETO en esta compuerta. No alteré `scripts/apd-core-email-runtime-qa.mjs`, reservado al coordinador.
- La suite de email/runtime y las suites añadidas aquí no deben considerarse aprobadas por esta revisión: no se ejecutaron.
- El test deriva el sweep y `isPlanActivo` del candidato versionado en `worker-live/worker_hotfix.js` (blob `95dad32d39decdf241400eee85484588eafb3559`). No se obtuvo la versión del Worker activo. El guard targeted de opt-out agregado por `stageEmailRefreshGuard` no está en ese source raw y no se afirma cobertura de ese candidato staged ni de comportamiento live.

## Pruebas y resultados

- No ejecuté pruebas desde esta sesión ni workflows hospedados. El coordinador reportó en un snapshot temporal corregido una ejecución offline de `test-apd-email-cron-timezone.mjs` y `test-apd-email-entitlement-matrix.mjs`: **7/7 PASS**, tras corregir tres escapes de extracción en la matriz. Es evidencia del snapshot corregido; no es un run hospedado.
- Para `test-apd-alert-schedule-consistency.mjs`, el coordinador reportó **8/8 PASS** en ejecución local sintética contra el blob exacto del stage y módulos sintéticos. El primer intento falló por un newline extra al materializar el comparador; tras recrear el archivo desde el blob exacto, la suite pasó. Esto valida el snapshot temporal exacto informado, no un Worker activo ni un workflow hospedado.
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

- Los resultados locales sintéticos fueron reportados por el coordinador y no tienen un run de Actions asociado. La comprobación de CI queda pendiente por la instrucción de no reintentar workflows hospedados ni incurrir en gastos.
- El timeout de Chrome indicado arriba no invalida el resultado 44/44 unitario, y tampoco valida las modificaciones de esta rama.
- El harness de email tuvo una falla previa por helper ausente; su corrección pertenece a la rama del coordinador y no se incorporó ni verificó aquí.
- No se revisaron servicios activos ni sesiones reales. Los workflows de inspección de Worker activo estaban skipped en el head consultado.

## Avance verificable

- **Cambios autorizados: 100%** — los tests de timezone y matriz email, su integración al workflow offline y este informe están comprometidos en la rama.
- **Validación automatizada reportada: 100% de las suites nuevas/afectadas** — 15/15 casos combinados en ejecuciones locales sintéticas reportadas por el coordinador (7/7 timezone/email y 8/8 filtro de horarios). **Validación de workflow hospedado: 0%** — no hay run posterior que confirme los commits de esta rama.
- **Caracterización sintética: 100% ejecutada según resultados reportados** — la matriz cubre FREE/COMPLETO/TRIAL_7D, expiración, error de plan y filtro regular de opt-out. La intención de negocio sobre permiso de email para FREE no está especificada por el código revisado; no la infiero ni convierto el comportamiento observado en aprobación.

## Pendientes

- Ejecutar el workflow offline en una futura revisión autorizada, sin reintentos de los checks hospedados que el auto-review rechazó.
- Confirmar con el dueño de producto si FREE debe recibir email: el candidato revisado deja pasar cualquier plan con estado activo y fecha vigente, pero no define la política comercial esperada.
- Si se requiere, repetir la validación offline desde un checkout de la rama; no lanzar workflow hospedado como parte de esta tarea.
- Obtener el candidato staged/activo exacto para probar su guard targeted de opt-out; la versión activa no estuvo disponible en esta revisión.
- Obtener evidencia comparable de Worker activo solo mediante un flujo autorizado; los checks existentes estaban skipped y no prueban la fuente activa.

## Reversión

Revertir los commits de esta rama en orden inverso elimina el cableado del workflow, la prueba de timezone y este informe. No se modificaron producción, datos, secretos, servicios ni el Documento Maestro.


## Desalineación de trial en snapshot Core V2

- El builder `scripts/apd-core-v2-composition.mjs` compone solamente `stageSessionAdminAudit` y `stageChannelEntitlementAudit`. El test `scripts/test-apd-core-v2-composition.mjs` fija esa lista y el output histórico `bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106`; no incorpora etapas comerciales ni etapas de trial.
- El source candidato conserva `ensureTrialIfNoSubscriptions`: si no encuentra historial inserta `plan_code: "TRIAL_7D"` y `trial_ends_at` a 7 días. `resolverPlanUsuario` también cae a `TRIAL_7D` si no resuelve suscripción vigente. Por eso un registro nuevo en ese snapshot produce/expone el plan legado de 7 días; no es una conversión del nuevo trial comercial.
- El Documento Maestro registra el caso sintético previo 15/16: registro/login/logout materializó `TRIAL_7D` y falló la expectativa de trial comercial. Es evidencia del snapshot probado, no del Worker activo ni de producción.
- La política comercial define para cuentas nuevas sin historial `TRIAL_14D`, con 14 días y claim atómico. La composición requerida, una vez que exista un input/output íntegro y aprobado, es: mantener las etapas de Core V2 ya fijadas; aplicar `stageCommercialAccess` para insertar `apdCommercialCoreV1` y los wrappers de plan/resolución; luego `stageTrialHelpers` para que los helpers de registro deleguen a `apdClaimCompleteTrialV1` cuando el catálogo comercial está completo. El orden access → trial está afirmado por el test fixture `access and trial stage compose in dependency order`.
- La prueba fixture de `scripts/test-apd-commercial-access.mjs` comprueba reversible, sintaxis y dependencia de orden, pero usa funciones sintéticas, no la cadena real sobre el candidato Core V2. `scripts/test-apd-commercial-trial-adapter.mjs` prueba el adapter contra RPC sintético, incluido éxito `TRIAL_14D`, historial existente y fallo seguro. `scripts/apd-commercial-runtime-qa.mjs` valida escenarios del runtime preparado, también con servicios sintéticos.
- No modifiqué el builder ni agregué un stage a la composición: los pins actuales de Core V2 aprueban únicamente sus dos outputs; no hay fingerprint aprobado para el output combinado Core V2 + access + trial. Añadir etapas sin ese fingerprint convertiría el artefacto en candidato no fijado. Aunque los archivos faltantes del snapshot parcial citado por el Maestro están presentes en esta rama, no ejecuté una composición ni tests locales en esta revisión.
- Pendiente: construir el input completo desde una fuente exacta aprobada, registrar hashes de cada eslabón (incluido el candidato final), y ejecutar QA sintética offline sobre el candidato íntegro: cuenta sin historial crea una sola vez `TRIAL_14D` con 14 días; historial existente no concede otro trial; catálogo pausado/no verificable falla sin fallback de 7 días; resolver y login muestran la misma suscripción. No atribuir el resultado al Worker activo hasta comparar su fingerprint exacto.


## Horarios según carga docente: dispatcher y filtro

- Source exacto revisado en esta rama: `worker-live/worker_hotfix.js`, Git blob `95dad32d39decdf241400eee85484588eafb3559`. No contiene `/api/account/schedule`, `user_module_schedule` ni `handleAccountScheduleSecureV1`. El route inventory del snapshot tampoco incluye ese dispatcher. `scripts/apd-core-v2-composition.mjs` preserva route inventory y compone dos etapas de sesión/canales; no puede añadir una ruta que no existe.
- `scripts/build-account-schedule-worker-candidate.mjs` crea una ruta y handler aislados sobre el source capturado, con anchors y reversibilidad, pero no exige SHA-256 de entrada ni fija SHA-256 de salida. `scripts/apd-schedule-entitlement-audit-stage.mjs` parchea sólo un handler y una ruta exactos ya presentes; su test usa fragmento sintético del builder, no el snapshot Core V2 completo. Por falta de fingerprint no integré esta ruta al builder Core V2.
- El candidato schedule expone GET/PUT de módulos propios con autenticación, CAS por revisión y validación estricta de IDs `M1..M5/T0..T5`. La suite core cubre anonimato, ownership, escritura premium, lectura propia, CAS, limpieza vacía, fallo de DB y cliente vinculado a sesión. La suite full-worker construye primero un artefacto temporal y luego simula sesiones/PostgREST; no prueba un dispatcher del snapshot raw. La suite autenticada opera sobre un preview dedicado y no fue ejecutada.
- La gate de escritura del handler base del builder es legacy Insigne. `stageScheduleEntitlementAudit` la reemplaza sólo si encuentra la expresión exacta; permite COMPLETO/TRIAL_14D con propietario, status y fechas válidos, preserva acceso legacy y permite borrar con selección vacía. Esto es comportamiento del candidato stageado, no autorización del snapshot raw. El alcance comercial debe seguir el contrato del Maestro; no inferí permisos extra para FREE ni lectura/escritura después de vencimiento más allá del código revisado.
- El comparador local `APD_filterAlertsBySchedule` requiere entitlement de presentación y un perfil guardado local. Mantiene ofertas con estado `no-overlap`; no calcula elegibilidad legal, nombramiento, prioridad ni probabilidad. El núcleo convierte módulos de mañana `M1..M5` en bloques de una hora desde 07:20; módulos de tarde `T0..T5` quedan sin hora confirmada y pueden producir `unverified` en días coincidentes. Esa limitación está explícita en comentarios y tests; no supuse horarios oficiales de tarde.
- El stage frontend `stageAlertScheduleConsistency` está fijado al blob exacto `b884bb087501579cfce2976513ece166c45d7ff1`, cambia sólo el import y el predicate, exige campos de horario coherentes cuando ambos están informados y rechaza mismatches/horas desconocidas. El test de filtro existente cubría carga por bloques, COMPLETO/TRIAL_14D y planes no habilitados, pero no atravesaba el filtro con `moduleSchedule`. Añadí un escenario sintético de perfil `M1-1` + `T0-2` que espera sólo ofertas sin superposición verificada para COMPLETO y TRIAL_14D. El coordinador reportó **8/8 PASS** en un snapshot local temporal recreado desde el blob exacto después de corregir un newline extra de materialización; esto no prueba elegibilidad legal, horario docente oficial ni el Worker activo.
- Estado de verificación: revisión estática y resultado local sintético **8/8 PASS** reportado para el filtro; no se ejecutó Actions. Las ejecuciones históricas del Maestro no se atribuyen a este commit, y el resultado local no comprueba la ruta del Worker activo.
- Plan offline pendiente: (1) obtener/pinear un source exacto autorizado y su hash; (2) construir endpoint y stages con SHA encadenados, conservar inventario original y afirmar una sola ruta; (3) ejecutar VM con sesiones, planes, CAS y PostgREST simulados para GET propio, escritura autorizada, FREE, expiración, input inválido, conflicto y DB caída; (4) atravesar el filtro frontend con carga por bloques y M/T, campos duplicados equivalentes/contradictorios, módulos de tarde sin reloj confirmado y estados de plan según contrato Maestro; (5) mantener sin conclusión cualquier caso cuyo reloj o regla de elegibilidad no esté documentado. No usar preview/Workers ni inventar una ruta live.
