# Revalidación independiente del snapshot bfac509

- Fecha: 2026-12-04 (America/Argentina/Buenos_Aires).
- Rama de documentación QA: `lab/alertasapd-functional-regressions-20261204`; HEAD antes de este apéndice `77f37bf8bb5a14af163b451a488205a2d290bb04`.
- Código exacto revisado: `lab/alertasapd-v2-integration-20261204` en commit `bfac5098655df4d08349ad121971c524b5d24fb3`. Todo lo reportado aquí viene de un espejo temporal reconstruido con `github_fetch_file` para ese SHA. No reutilicé PASS de commits/snapshots previos.
- Reproducibilidad del mirror: `rtk git hash-object` sobre **82 archivos** dio **82/82 SHA idénticos** a los blobs de bfac509. Pines clave: panel `apd_comparador_panel.mjs` `3ee08ae60f1e96132fea6441c0815563c3252920`; horario `apd-account-schedule-core.mjs` `806dc641bee6791a57c23856d987acf05c6752fe`; source raw fijado `worker-live/worker_hotfix.js` `95dad32d39decdf241400eee85484588eafb3559` + manifest `245b7083f82dd815f3331a68ebae45045cd39b61`; Telegram Worker `worker_telegram_hotfix.js` `b0e29b7116f96950356638a60b2b87366114b3e3`; auth frontend `auth_session_patch.js` `6152e6ef386a6dc75d6a0c2dfb77d1f38e6cef52`; `index.html` `777fdfffd2434d601761df62feb02aa36a997308`.
- `rtk node --check` pasó para 25 scripts de prueba y para los tres candidatos generados (schedule, private-channel y WhatsApp).
- Builders locales: `rtk node scripts/build-account-schedule-worker-candidate.mjs`, `rtk node scripts/build-private-channel-status-candidate.mjs` y `rtk node scripts/build-whatsapp-entitlement-candidate.mjs` **PASS**; outputs solo bajo `tmp/`. `rtk node scripts/build-authenticated-dashboard-candidate.mjs` falló por anchor obsoleto/ambiguo (`const select = includePassword ...`; actual 1, esperado 2). `rtk node scripts/build-marketing-preferences-candidate.mjs` falló con `Endpoint already in captured Worker`. No ejecuté sus suites dependientes ni fabriqué candidatos alternativos.
- Todas las pruebas de abajo son de fixtures o análisis puro local; ningún test alcanzó Actions, DB, preview, Worker activo, provider ni deploy. El test full-worker de schedule sustituye `globalThis.fetch` y rechaza otro origen que no sea `fixture.invalid`. La suite auth-preferences fija `unit-test.supabase.co` y sustituye global fetch con un stub que valida el host; su builder exacto no compiló y esa suite quedó sin ejecutar. Telegram reemplaza fetch por fixtures que validan `offline.supabase.invalid`. El preview smoke de schedule se omitió, aunque su test tenga fixtures: el source contiene el Worker URL de preview. También omití suites de release/despliegue real y pruebas de pago/sandbox ajenas al flujo solicitado.
- Resultados `rtk node --test`:
  - Horario/carga: `test-apd-account-schedule.mjs` **10/10**, `test-apd-account-schedule-full-worker.mjs` **1/1**, `test-apd-alert-schedule-consistency.mjs` **8/8**, `test-apd-alert-schedule-controls.mjs` **3/3**, `test-apd-preferences-schedule-placement.mjs` **3/3**, `test-apd-schedule-entitlement-audit.mjs` **4/4**. Total **29/29**. El control existente verifica la switch accesible que activa el filtro de alertas (“campanita”); el buscador de código no encontró un test identificado literalmente como `campanita`.
  - Preferencias/alertas guardadas: `test-apd-commercial-effective-preferences.mjs` **5/5**, `test-apd-commercial-persist-preferences.mjs` **3/3**, `test-apd-commercial-preserve-preferences.mjs` **4/4**, `test-apd-commercial-stored-alerts.mjs` **5/5**, `test-apd-web-preferences-summary.mjs` **8/8**. Total **25/25**.
  - Canales: `test-private-channel-status-candidate.mjs` **18/18**, `test-whatsapp-entitlement-candidate.mjs` **4/4**, `test-private-channel-release-guard.mjs` **1/1**, `test-apd-telegram-link-candidate.mjs` **7/7**, `test-apd-telegram-secure-link-integration.mjs` **16/16**, `test-apd-telegram-secure-link-worker-candidate.mjs` **10/10**, `test-apd-telegram-link-ui-contract.mjs` **6/6**. Total **62/62**.
  - Sesión/logout: `test-apd-session-admin-audit.mjs` **3/3**; `test-auth-session-regression.mjs` imprimió `auth session regression contract: OK`; `test-worker-session-required.mjs` imprimió `worker session-required contract: OK`. `test-apd-core-logout-frontend.mjs` **falló antes de las pruebas** con `Unreviewed auth/index assets`: el stage `apd-core-logout-frontend-stage.mjs` no acepta el blob actual de index `777fdfffd2434d601761df62feb02aa36a997308` junto con auth `6152e6ef386a6dc75d6a0c2dfb77d1f38e6cef52`. No cambié el harness.
- Balance verificable: **119/120 casos de node:test PASS** (29 horario + 25 preferencias + 62 canales + 3 admin session; 1 guard de logout falló por el pin); dos contratos de sesión/logout adicionales pasaron por comando directo. De 20 comandos `node --test`, 19 terminaron PASS y uno en FAIL. El resultado del guard no certifica logout en este snapshot. Los builders fallidos y suites omitidas se cuentan como pendientes, no como PASS.
- Warnings/errores: en Telegram aparecen el warning no bloqueante de Node `MODULE_TYPELESS_PACKAGE_JSON` y logs fixture `Falta TELEGRAM_BOT_TOKEN`; las suites aprobaron. El fallo de logout y los dos fallos de builder se detallan arriba y abajo no se presentan como fallos de producto confirmado: son bloqueos de harness/anchor exacto.
- Archivos auditados: schedule `test-apd-account-schedule.mjs` `cdf965bb0595da2030f46f355ec1ab274164922f`, full-worker `34a42140798df719403a38a7d9d73a2639672339`, consistencia `6d0bc1237aa400cf7e53a87ab451aceeabdb74d0`, controles `243d5cd5e8f5b86f751053cf88e2bb0e83d586be`, colocación `0bf45fb4e572ae4a564f49a12af5c6b8aa6ca562`; preferencias efectivas `f412ea349b918e058ecc3d437d1b604ac246e666`, persistencia `8ee0bc392b3039824e656704ae4cf14090eda7ba`, preservación `54b0243fbd832d85e3a8648d8251721fe45c18fb`, alertas guardadas `305f5f87f7adc8b42e1607fd9cc4be5f3da90c52`, resumen web `907cb753e71cf7af9e9a8163086cc3d60db0e967`; private-channel `2caed61aba34f804e8d8b1b78b04b603aa419b52`, WhatsApp `541a6021342684404f7359f77a435b8523114819`, Telegram integración `9dc9afda0e1d285949bc412bb8ea05cca27a4c30`, wrapper `e466e86746fbe9d501bceddb7e68892c4ab04d50`, UI `9d8fcb57bb1728963766e865726705aea69fddbe`; logout `a9134ad623448180f44149241ce238b39c48495f`, auth-session `70b91521cf26a780d4b234dc833bd7bda76897b8`, session-admin `c423dbd4eda10d88760772aca598451c88d85445`.
- Pendientes: resolver fingerprints del stage logout con revisión autorizada; corregir/actualizar pins o anchors de los builders de preferencias solo en su rama de dueño; si se requiere, probar esos candidatos contra el snapshot exacto una vez que build sea reproducible; revisar el preview smoke solo con autorización aparte; confirmar versión de Worker activo. No hay Actions ni servicios live en esta validación.
- Solo actualizo este informe en mi rama QA; el mirror de `work/alertasapd-bfac509-exact` es temporal y no es cambio del producto/agregado.
- Rollback: revertir el commit documental de este apéndice. No hay cambios frontend/backend, datos, workflows, snapshots canónicos ni Worker que revertir.

---

# Revalidación del test compuesto Telegram + canales privados

- Fecha: 2026-12-04 (America/Argentina/Buenos_Aires).
- Rama documental QA: `lab/alertasapd-functional-regressions-20261204`; HEAD previo a esta anotación: `f20489e54160aca4f4c0cc5fdad662a04c9b07bb`.
- Snapshot agregado probado: rama `lab/alertasapd-v2-integration-20261204`, commit `110e3277bc44828ee7c6e88f9b7facdff9fc27d8`.
- El test compuesto `scripts/test-apd-telegram-secure-link-worker-candidate.mjs` fue obtenido con `github_fetch_file` para ese commit; SHA esperado y local: `e466e86746fbe9d501bceddb7e68892c4ab04d50`. Las 14 dependencias pinneadas de la closure Telegram conservaron sus hashes; por ejemplo `worker_telegram_hotfix.js` `b0e29b7116f96950356638a60b2b87366114b3e3`, `worker_hotfix.js` `43722a7c470d0fd9bf5f20af762c45e1a22237bc`, `worker.js` `9eed9a96fca798f6652dc49114c32d63afb3318c`.
- Para la composición offline se copiaron al espejo local los blobs actuales: `scripts/build-private-channel-status-candidate.mjs` `24000bb30bfa1c88b22b7cc290130b57e7508431`, `scripts/test-private-channel-status-candidate.mjs` `2caed61aba34f804e8d8b1b78b04b603aa419b52`, `worker-live/worker_hotfix.js` `95dad32d39decdf241400eee85484588eafb3559` y `worker-live/manifest.json` `245b7083f82dd815f3331a68ebae45045cd39b61`. El builder comprobó la coincidencia del source con el manifest y generó solamente el candidato bajo `tmp/apd-private-channel-status-candidate/`.
- Sintaxis PASS: `rtk node --check` para wrapper compuesto, integración Telegram, helper Telegram, builder privado y test privado.
- Ejecuciones PASS en `work/telegram-status-exact-aggregate`: `rtk node --test scripts/test-apd-telegram-secure-link-integration.mjs` (**16/16**); `rtk node --test scripts/test-apd-telegram-link-candidate.mjs` (**7/7**); `rtk node --test scripts/test-apd-telegram-secure-link-worker-candidate.mjs` (**10/10**, incluye el caso de composición); `rtk node scripts/build-private-channel-status-candidate.mjs` (PASS); `rtk node --test scripts/test-private-channel-status-candidate.mjs` (**18/18**). Total de casos de suites: **51/51 PASS**. El wrapper compuesto también invocó el builder y la suite privada de forma anidada.
- Accesos: cero Actions/workflows, cero DB y cero red real. El test de composición reemplaza `globalThis.fetch` con un fixture que comprueba origen `https://offline.supabase.invalid`; el builder sólo lee fuente/manifest locales. No se alteró la rama agregada ni sus workflows. Los únicos archivos cambiados en esta rama QA son el informe y los archivos en `work/` son espejo temporal fuera del repositorio.
- Warnings no bloqueantes: Node informa `MODULE_TYPELESS_PACKAGE_JSON` al detectar ESM en `worker_telegram_hotfix.js`; dos suites muestran el log fixture `Falta TELEGRAM_BOT_TOKEN`. Todas las pruebas terminaron sin fallos.
- Avance verificable: **100% del gate local solicitado** (hash, syntax check, builder y suites requeridas); no equivale a aprobación de Worker activo ni de un workflow hospedado.
- Pendientes: no ejecutar Actions ni tocar DB/servicios estaba fuera del alcance; tampoco se hizo prueba de navegador ni validación contra Worker activo. Las limitaciones de política comercial y dispatcher documentadas en el cuerpo del informe siguen pendientes.
- Archivos y decisión: solo se modifica este Markdown en la rama QA. Se aceptó la integración del wrapper únicamente como candidato local con source/manifest exactos y mocks explícitos; no se hizo cambio runtime.
- Rollback: revertir el commit de este apéndice revierte toda esta actualización; no hay cambios de aplicación que revertir.

---

# Cierre actualizado — estado final de la revisión QA

- Rama QA: `lab/alertasapd-functional-regressions-20261204`.
- HEAD previo a este cierre: `2973ca344a024230d0e1a66648f20944f3e0f4e2`. Este bloque supersede cualquier estado anterior de este informe que diga que los harness de horario, logout o sesión siguen bloqueados.
- Stage logout/auth: confirmado con source integrado `6152e6ef386a6dc75d6a0c2dfb77d1f38e6cef52`. Acepta el par baseline exacto (source `96709cf45712fa5378e3040c3a490df74ccc9d74`, index `adc7b86bb9fd06f75a2befb5d75af64199a06393`, cache v3) y el par integrado (source indicado, index `0fa8ccd7ad349ec4c9cde1a733cdc874b6ab5946` o `7a59f80aa2f8ea6f125b7decab2e187f9780a2d5`, cache v4). La pareja integrada fue probada en modo de verificación, sin reescritura de archivos de aplicación.
- Pines QA corregidos: auth/logout valida la pareja integrada exacta y sus dos blobs de index aceptados; sesión deriva el cache-bust desde HTML; horario fija el comparador actualizado `fcba0f4146dfc0f622593e5e0c86151a3efdbc89` (reemplaza pin antiguo `b884bb087501579cfce2976513ece166c45d7ff1`; los dos cambios en el panel fueron texto de plan).
- Suites locales exactas terminadas, todas con fuentes de blobs del agregado `lab/alertasapd-v2-integration-20261204` HEAD `1c68c1a1f4a597b1d5ea192f398ed6db24967b21`: Telegram adapter/helper 23/23; Telegram UI 6/6; canales privados 18/18; email+timezone 7/7; filtro horario 8/8; logout 8/8; contrato auth-session PASS. Comandos relevantes: `rtk node --test scripts/test-apd-telegram-secure-link-integration.mjs scripts/test-apd-telegram-link-candidate.mjs`; `rtk node --test scripts/test-apd-telegram-link-ui-contract.mjs`; `rtk node scripts/build-private-channel-status-candidate.mjs`; `rtk node --test scripts/test-private-channel-status-candidate.mjs`; `rtk node --test scripts/test-apd-email-cron-timezone.mjs scripts/test-apd-email-entitlement-matrix.mjs`; `rtk node --test scripts/test-apd-alert-schedule-consistency.mjs`; `rtk node --test scripts/test-apd-core-logout-frontend.mjs`; `rtk node scripts/test-auth-session-regression.mjs`. Todas fueron locales/sintéticas, sin red, Actions, provider, DB o producción. No hay jobs en ejecución.
- No ejecutados/pendientes: workflow hospedado/Actions (no rerun), navegador real, comprobación de Worker activo, policy de email FREE/TRIAL_14D, gate FREE del sweep WhatsApp, composición íntegra Core V2 + commercial access + trial, y dispatcher API de horario en Worker. El comparador local de horario no prueba elegibilidad legal ni reglas oficiales del módulo T.
- Gaps confirmados: cobertura del sweep WhatsApp no demuestra que el helper de entitlement de canal se componga con la selección del sweep; la suite de email caracteriza el candidato raw y no determina política comercial; Worker raw no contiene el dispatcher de `/api/account/schedule`. La UI Telegram sí quedó alineada con `link_endpoint` en el agregado posterior y su contrato sintético pasó.
- No se hicieron cambios de runtime. Los cambios de código están limitados a QA/stages; el resto es documentación. Reversión: revertir el commit de este cierre y, para retirar los pines/correcciones QA, los commits QA ya listados en el cuerpo del informe.

---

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
- `scripts/apd-core-logout-frontend-stage.mjs` — stage QA que reconoce la pareja exacta baseline y la pareja exacta ya integrada del frontend logout.
- `scripts/apd-alert-schedule-consistency-stage.mjs` — solo actualizó la huella de entrada aprobada del panel, sin cambiar el patch ni el source.
- `scripts/test-auth-session-regression.mjs` — deriva el número de cache-bust desde `index.html` y exige versión >= v3.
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


## Auditoría independiente del agregado V2

- HEAD inspeccionado: rama `lab/alertasapd-v2-integration-20261204`, commit `4bebebc80abce4d1872fc4f4a4b1af0cd014f951`; comparación con la base `6b420267831d75f716daed0cda40ad789caa94ff`: 17 commits por delante, 0 detrás.
- Se reconstruyó fuera del repositorio una closure de prueba desde los blobs públicos exactos de ese HEAD, en `work/telegram-status-exact-aggregate`. Se verificaron con `rtk git hash-object` los 14 Git blob SHA-1 fijados por la suite Telegram: incluye `worker_telegram_hotfix.js` `b0e29b7116f96950356638a60b2b87366114b3e3`, base `worker_hotfix.js` `43722a7c470d0fd9bf5f20af762c45e1a22237bc` y `worker.js` `9eed9a96fca798f6652dc49114c32d63afb3318c`. Se fijó por separado el snapshot raw `worker-live/worker_hotfix.js` en blob `95dad32d39decdf241400eee85484588eafb3559`; no es el Worker activo atestado.
- No se ejecutaron Actions. Todas las suites indicadas abajo corrieron localmente con `rtk`, fixtures/mocks y sin red, proveedores, DB ni producción. No se usó el snapshot previo `work/telegram-status-full-test` como evidencia del agregado porque sus blobs eran distintos.

### Telegram seguro: pruebas y wiring de frontend

- Comando: `rtk node --test scripts/test-apd-telegram-secure-link-integration.mjs scripts/test-apd-telegram-link-candidate.mjs` — **23/23 PASS**, 0 fallidas, 0 red observada. La prueba importa el Worker candidato con closure hash-pinned; el RPC es fixture en memoria y el `fetch` externo está bloqueado.
- En el HEAD inicial auditado (`4bebebc80abce4d1872fc4f4a4b1af0cd014f951`) se observó que la UI solo leía `bot_link` mientras el adapter secure devolvía `link_endpoint`. El port posterior del UI y su contrato se verificaron en el seguimiento posterior descrito abajo.

### Canales privados / WhatsApp: cobertura efectiva

- Comandos: `rtk node scripts/build-private-channel-status-candidate.mjs` — PASS; `rtk node --test scripts/test-private-channel-status-candidate.mjs` — **18/18 PASS**. La fixture no usa red ni proveedor. Evidencia en `scripts/build-private-channel-status-candidate.mjs` blob `24000bb30bfa1c88b22b7cc290130b57e7508431`, `scripts/test-private-channel-status-candidate.mjs` blob `2caed61aba34f804e8d8b1b78b04b603aa419b52`, manifest `245b7083f82dd815f3331a68ebae45045cd39b61`.
- La cobertura sí incluye sesión/identidad, `test-send` admin, fail-closed sin secreto, HMAC válido/alterado, error de consulta de plan, vencimiento y canal sin configurar. **No prueba la matriz de entitlement por plan en el sweep WhatsApp**: el builder inyecta `resolverPlanUsuario + isPlanActivo` en `runWhatsAppAlertsSweep` (líneas 207–233), mientras `sweepHarness` del test sólo devuelve `subscription.status` ACTIVE/EXPIRED (líneas 165–183). El helper independiente `apdChannelAllowedAuditV1` niega WhatsApp en FREE, pero el test no demuestra que el sweep use ese helper. Hace falta caso sintético FREE activo rechazado y prueba de composición que enlace helper y sweep; no inferir que la política está cableada por la suite del helper.

### Planes y correo

- Comando: `rtk node --test scripts/test-apd-email-cron-timezone.mjs scripts/test-apd-email-entitlement-matrix.mjs` — **7/7 PASS** sobre los blobs exactos del agregado. El test de timezone extrae un helper puro; la matriz usa resolver, PostgREST y provider sintéticos. Fuentes: raw Worker `95dad32d39decdf241400eee85484588eafb3559`, timezone test `1d56e1149c9b28d76d6aba69ba408e773033229d`, matriz `28531f1f02785b7ebb5ce0b1399691f4e529ced6`.
- Resultado observado: FREE activo, COMPLETO y TRIAL_7D pasan la compuerta genérica de plan; expirados, fallo de resolución y opt-out no llegan al provider. La matriz no cubre TRIAL_14D ni demuestra política comercial del Worker compuesto; el test lee el snapshot raw y no un output de Core V2 + stages. FREE queda como decisión de producto, sin aprobarlo por este resultado.

### Horarios y carga docente

- Primer intento horario en el agregado: `rtk node --test scripts/test-apd-alert-schedule-consistency.mjs` falló temporalmente por imports omitidos en la closure local; al completar `apd-home-georef.mjs` y `apd-school-geodistance.mjs` llegó al guard de hash y reportó `Unreviewed comparator asset`: stage esperaba `b884bb087501579cfce2976513ece166c45d7ff1`, panel agregado `fcba0f4146dfc0f622593e5e0c86151a3efdbc89`. La comparación línea a línea confirmó que solo variaron los dos textos de plan (líneas 195 y 872); import y predicate del stage siguen idénticos. Con autorización del coordinador, cambié únicamente el pin de QA `b884bb…` → `fcba0f…` (commit `5ed7eb728f8252b4c1073c0cb2b9f2d4b2a5dd97`) y corrí otra vez la misma suite: **8/8 PASS** en módulos sintéticos, no API/backend.
- El raw Worker de este snapshot tampoco contiene `/api/account/schedule`, `user_module_schedule` ni `handleAccountScheduleSecureV1`; los tests API/full-worker prueban un candidate construido aparte y no acreditan ese dispatcher en el snapshot. La suite de filtro es frontend local: compara solapamientos; no prueba elegibilidad legal ni reloj oficial de tarde.

### Logout y regresión de sesión

- En el agregado, `auth_session_patch.js` ya incluye el wrapper de revocación de sesión y su mapa antirrepetición; blob exacto `6152e6ef386a6dc75d6a0c2dfb77d1f38e6cef52`. `index.html` referencia `auth_session_patch.js?v=4`, blob `0fa8ccd7ad349ec4c9cde1a733cdc874b6ab5946`.
- El stage anterior rechazaba este asset con `Unreviewed auth asset` y la regresión esperaba v3. En esta rama QA actualicé sólo `scripts/apd-core-logout-frontend-stage.mjs` y `scripts/test-auth-session-regression.mjs`: el stage acepta la pareja baseline exacta o verifica en modo read-only la pareja ya integrada exacta; el test de cache-bust obtiene la versión de HTML y exige >=v3. No cambié archivos frontend/backend.
- Comandos sobre el agregado exacto con el harness actualizado: `rtk node --test scripts/test-apd-core-logout-frontend.mjs` — **8/8 PASS**; `rtk node scripts/test-auth-session-regression.mjs` — `auth session regression contract: OK`. El fetch del segundo harness está stubbeado a fixture, no llama el URL worker codificado.

### Avance verificable, errores, pendientes y reversión

- Suites locales comprobadas en el agregado: Telegram **23/23**, canales privados **18/18**, email/timezone **7/7**, logout **8/8**; la regresión de sesión pasa con su comando directo. La suite horario del agregado no pasa su guard de hash y queda pendiente. Esto valida candidatos/snapshots, no el Worker Cloudflare activo, servicios reales ni publicación.
- Gaps funcionales aún pendientes: entitlement FREE/WhatsApp en el sweep (sección previa), política de email FREE/TRIAL_14D y comprobación del Worker activo. El fingerprint horario quedó alineado para el texto actualizado, sin ampliar el alcance del stage.
- Cambios en la rama QA: `scripts/apd-core-logout-frontend-stage.mjs`, `scripts/test-auth-session-regression.mjs`, `scripts/apd-alert-schedule-consistency-stage.mjs` y este informe. No se cambió frontend/backend ni el agregado.
- Pendiente: confirmar la regla comercial de email FREE y ampliar su prueba a TRIAL_14D en output compuesto; conectar el entitlement channel-specific al sweep WhatsApp; obtener fingerprint/bytes autorizados del Worker activo. El wiring UI Telegram tiene contrato sintético actualizado, pero no una prueba de navegador.
- **Avance verificable: 6 comandos de suites locales pasan** (23+18+7+8+8+6 casos) y el contrato directo `test-auth-session-regression.mjs` pasa; no hay ejecución hosted ni comprobación de servicio activo.
- Reversión: revertir en orden inverso `685decf7087d375a1091528f08f3ebe7abc6ec4e` (pin index Telegram actualizado), `5ed7eb728f8252b4c1073c0cb2b9f2d4b2a5dd97` (pin panel horario), `5d3112e91b1b0ce86fb0bb031c15fbfa8c19db7c`, `fa663576772023ca0aed963c3b9e29808db0a4cf`, `0414f9e0a0435e4151ac7e4f780f54c14d10b1be`, `57938f012a9c613381d35174620ee5529ef3b885` y el commit del informe. Solo hay cambios QA/informe; no hay runtime que revertir.


### Seguimiento posterior con el agregado actualizado

- HEAD agregado verificado: `lab/alertasapd-v2-integration-20261204`, commit `1c68c1a1f4a597b1d5ea192f398ed6db24967b21` (`docs(lab): registrar port de UI Telegram segura`), que incluye el contrato de UI agregado en `d2cedf75748930f7d0ee2e216e51a4bacbf9185f`.
- Se materializaron desde este HEAD los cinco archivos que consume el contrato: test `scripts/test-apd-telegram-link-ui-contract.mjs` blob `8a19f31f3300db1f1b0d2c569a98601d9a2ec40b`; `telegram_feature_patch.js` `f21d9eeaad763a3750f580ebf2bb99f3daf72fe4`; `telegram_live_refresh_patch.js` `ef8ae6f9644644b922c90dac1b3268ac2cdd2769`; `index.html` `7a59f80aa2f8ea6f125b7decab2e187f9780a2d5`; `app_v2.js` `a5b8ed4462b76bdba296d9a63046afa6dd2fea1e`.
- Comando `rtk node --test scripts/test-apd-telegram-link-ui-contract.mjs`: **6/6 PASS**. Verifica action button seguro a partir de `link_endpoint`, valida t.me/token/expiración, mantiene comportamiento legacy solo para status antiguo, que refresh reuse el renderer, POST autenticado con no-store/redirect error/credentials omit y los dos cache-bust en HTML. Fixture VM local; sin red.
- La prueba confirma que el port posterior de UI sí consume `/api/telegram/link`; el hallazgo de desalineación corresponde solo al HEAD inicial anterior a ese port. No se verificó comportamiento de navegador ni endpoint live.
- Tras el port Telegram, `index.html` pasó de blob `0fa8ccd7ad349ec4c9cde1a733cdc874b6ab5946` a `7a59f80aa2f8ea6f125b7decab2e187f9780a2d5` únicamente por los dos cache-bust en líneas 277–278. El source `auth_session_patch.js` permaneció en blob `6152e6ef386a6dc75d6a0c2dfb77d1f38e6cef52`. Extendí el stage QA para aceptar ambos blobs exactos de index con ese auth exacto (commit `685decf7087d375a1091528f08f3ebe7abc6ec4e)); volví a correr logout **8/8 PASS** y `rtk node scripts/test-auth-session-regression.mjs` imprimió `auth session regression contract: OK` contra el index actual.
- Estado final de suites solicitadas: Telegram adapter/helper 23/23; UI Telegram 6/6; canales privados 18/18; email/timezone 7/7; filtro horario 8/8; logout 8/8; contrato sesión PASS. Todas terminaron localmente; no se ejecutó ningún job de Actions ni servicio remoto.
