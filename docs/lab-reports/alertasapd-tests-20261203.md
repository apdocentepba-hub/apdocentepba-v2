# Revisión funcional y regresiones de AlertasAPD

- Fecha de revisión: 2026-12-03 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de revisión: `lab/alertasapd-tests-review-20261203`.
- Base: `integration/apd-stabilization-offline-20261127`.
- Commit base y commit revisado: `6b420267831d75f716daed0cda40ad789caa94ff`.
- PR de referencia: [#361](https://github.com/apdocentepba-hub/apdocentepba-v2/pull/361), abierto, draft y sin merge al momento de la consulta.
- Alcance: inventario de cobertura existente y checks CI observados para AlertasAPD. Sin ejecución local de tests.

## Trabajo realizado

Revisé los contratos de preferencias, horarios y alertas guardadas; filtros de elegibilidad por plan y vencimiento; consultas y permisos de canales; reserva/entrega de correo; vinculación verificada de Telegram; composición de Worker y controles de sesión. También consulté los checks ya asociados al commit de #361 y el historial del Documento Maestro.

## Archivos modificados

- `docs/lab-reports/alertasapd-tests-20261203.md` — único archivo de esta rama creado por esta revisión.

No se modificó código, workflows, base de datos ni el Documento Maestro.

## Cobertura existente observada

- **Preferencias, horarios y alertas guardadas:** `scripts/test-apd-commercial-effective-preferences.mjs`, `scripts/test-apd-commercial-stored-alerts.mjs` y `scripts/test-apd-alert-schedule-consistency.mjs` cubren límites por plan, preservación de preferencias, listas vacías/inválidas, filtrado de alertas y la discrepancia entre campos horarios. Hay casos que exigen fallar cerrado cuando faltan datos.
- **Canales y selección de cuenta:** `scripts/test-apd-channel-query-audit.mjs` rechaza consultas ambiguas o truncadas; `scripts/test-apd-channel-entitlement-audit.mjs` cubre Gratis/Telegram, prueba vigente, Completo, expiración y desajuste. `scripts/test-apd-telegram-link-candidate.mjs` cubre emisión de código opaco, consumo único, vencimiento, secreto de webhook, remitente privado y no reasignación.
- **Correo y expiración:** `scripts/test-apd-email-delivery-audit.mjs` cubre deadlines, fallos cerrados, reserva durable con clave/ID coincidentes y contrato del Worker antes del proveedor. `scripts/test-apd-abc-expiry-audit.mjs` cubre reloj local ABC, límites temporales y fechas/estados inválidos.
- **Autenticación/composición:** `scripts/test-apd-worker-composition-runtime.mjs` cubre sesión expirada, aislamiento por cuenta, owner inyectado, permisos de escritura FREE, conflictos CAS, canales y redacción de tokens.
- **CI visual/regresión observada:** para el head consultado aparecen aprobados los checks “APD panel email visual guard”, “APD panel progressive loading and feed integrity”, “Auth session regression”, “APDocente expired-plan paywall and authenticated alert regression” y “APD ABC expiry audit (offline only)”. Estos son contratos de candidato/mocks; no equivalen a una aceptación autenticada contra el Worker activo ni a una entrega real.

## Huecos confirmados

1. No hay una prueba única de navegador que recorra registro/sesión, preferencias efectivas, filtro de ofertas, elegibilidad del plan y resultado de alerta en la interfaz real. Los contratos revisados cubren etapas separadas.
2. Las pruebas de canal y entrega son sintéticas. No verifican entrega de correo, Telegram o WhatsApp a un destinatario real ni reconciliación del acuse del proveedor; tampoco permiten concluir que exista una falla de entrega.
3. Falta una prueba integrada de extremos a extremo que compruebe que una oferta vigente y compatible con distrito/cargo/horario llega al panel y se deduplica entre ejecuciones del cron, con opt-out respetado.
4. Los checks visuales observados no acreditan una matriz completa de móvil/escritorio, teclado y lector de pantalla para la configuración de alertas.
5. La QA de sesión real documentada sigue siendo una verificación separada. Los fixtures y mocks no demuestran paridad con el Worker activo ni descartan diferencias entre el snapshot candidato y la versión servida.

## Decisiones

- Mantener la revisión en modo inventario; no había una historia de cambio que justificara editar código.
- No ejecutar pruebas, no invocar servicios live y no alterar checks o guardas.
- Separar evidencia de CI de comprobaciones funcionales reales y de publicación.

## Pruebas y resultados observados

- Tests ejecutados por esta revisión: **0** (instrucción explícita).
- Checks CI consultados para el head `6b420267831d75f716daed0cda40ad789caa94ff`: **38 success, 1 failure, 4 skipped** (43 ejecuciones observadas).
- En el workflow fallido “APD commercial consolidation policy (offline only)”, el paso Node informó **44/44 tests unitarios aprobados**. El paso de navegador posterior, `node scripts/test-apd-commercial-browser.mjs`, terminó en **`Chrome timeout`** tras 30 segundos, con stack en la espera del proceso Chrome. Es un fallo del arranque/espera de Chrome en la prueba de navegador; los logs no establecen un fallo funcional de AlertasAPD. El 44/44 corresponde al paso unitario previo y se reporta por separado.
- El Documento Maestro también registra un timeout de Chrome anterior en una verificación Chromium de mapa con 15/15 contratos Node aprobados; no lo conté como resultado de esta suite ni lo mezclé con el 44/44.

## Errores

- Error CI observado: timeout de Chrome descrito arriba.
- No se observó un error en los 44 tests unitarios de ese workflow.
- No se ejecutaron pruebas en esta revisión; no hay resultados nuevos atribuibles al agente.

## Avance de esta revisión

**100% del alcance de revisión asignado**, medido como inventario de contratos existentes, identificación de huecos y consulta de checks del head de referencia. Criterio verificable: se revisaron los nueve scripts de contrato de preferencias/horarios/alertas, canales, correo/expiración, Telegram y composición enumerados en “Cobertura existente observada”, más los checks CI del SHA base. Esto no es un porcentaje de cobertura del producto ni una certificación de producción.

## Pendientes

- Definir una historia de usuario concreta para convertir los huecos priorizados en cambios y pruebas.
- Añadir o ejecutar, cuando se solicite, integración de navegador offline de la configuración y filtrado de alertas por horario/plan.
- Resolver o volver a observar el timeout del harness Chrome en CI; mantener separado ese resultado de la suite unitaria.
- Obtener autorización y evidencia separada para una eventual QA de sesión real o entrega de canal; esta revisión no las realizó.

## Reversión

Este commit agrega solo este informe en la rama de laboratorio. Para revertirlo, revertir el commit que lo crea o eliminar únicamente `docs/lab-reports/alertasapd-tests-20261203.md` en esa misma rama. No requiere revertir cambios de código ni tocar #361.


## Ampliación V2 — revisión de pruebas offline y checks CI

- Fecha: 2026-12-03 (ART).
- Base/commit: `integration/apd-stabilization-offline-20261127` / `6b420267831d75f716daed0cda40ad789caa94ff`.
- Revisé los resultados CI ya existentes para ese head y los archivos de workflow/test que los generan. **No ejecuté tests en otro entorno**, por instrucción del coordinador. No usé servicios live, no envié mensajes ni subí/reemplacé backups.
- Ramas y archivos runtime permanecen sin cambios; esta actualización modifica solo este informe.

### Evidencia de pruebas ya ejecutadas en CI

- **Correo, expiración y elegibilidad de canales:** [run 47244800846](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800846), workflow `.github/workflows/apd-abc-expiry-audit.yml`, `ubuntu-latest`. El job offline terminó con **11/11 tests** aprobados para `test-apd-abc-expiry-audit.mjs`, `test-apd-email-delivery-audit.mjs`, `test-apd-channel-query-audit.mjs` y `test-apd-channel-entitlement-audit.mjs`. El fixture PG17 separado informa `races=8`, `unique_winners=8`, `blind_retry_denied=true`, `provider_calls=0`. La auditoría fue de snapshot histórico y marcó `approvedForDeploy=false`, `writes=0`; esto no acredita entrega real de correo.
- **Compatibilidad horaria, Gratis/Completo y comparación:** [run 47244801177](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244801177), workflow `.github/workflows/apd-comparador-criterios.yml`, `ubuntu-latest`: **170/170 tests** aprobados y Chromium offline aprobado para móvil/escritorio. El resultado de navegador declara `network=localhost_only` y auth sintética. Incluye filtros horarios verificables, horarios ambiguos/incompletos que fallan cerrado y estados del plan; no es una sesión real.
- **Preferencias efectivas Gratis/Completo:** [run 47244800856](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800856), workflow `.github/workflows/apd-web-preferences-summary.yml`: **13/13 tests** aprobados para `test-apd-web-preferences-summary.mjs` y `test-apd-commercial-effective-preferences.mjs`.
- **Restauración fixture PG17:** [run 47244800898](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800898), workflow `.github/workflows/apd-consolidated-migrations.yml`, runner `ubuntu-latest` con servicio PostgreSQL 17 descartable. Los marcadores `backup.dump: OK` (dos verificaciones), `APD_RESTORED_RUNTIME_CONTRACT_PASS` y `APD_CONSOLIDATED_BACKUP_RESTORE_PG17_PASS` aparecen en el log. Se creó/restauró un fixture del workflow; no se leyó, subió ni reemplazó ningún backup externo.
- **Conteo observado del head:** 38 workflows/checks success, 1 failure y 4 skipped. No se disparó una ejecución nueva.

### Chrome: resultado separado de la suite unitaria

En el [run 47244800837](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47244800837), el paso Node terminó con **44/44 tests unitarios aprobados**. Luego el paso `node scripts/test-apd-commercial-browser.mjs` falló en su espera de 30 segundos con `Chrome timeout`; por lo tanto, ese check queda fallido por el harness/navegador y no por una aserción funcional demostrada. El test monta un panel sintético en localhost, sustituye la API y bloquea conexiones externas. El workflow define `ubuntu-latest`, sin servicios reales. El repositorio es público; la documentación actual de [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage) indica que los runners estándar hospedados son gratuitos en repositorios públicos.

Se solicitaron dos veces, mediante la acción de reejecución fallida, los jobs de ese workflow. **Ambas solicitudes fueron rechazadas por auto-review** con riesgo de consumo/costo y la instrucción de no buscar una vía alternativa. No se reintentará ni se usará otro runner; se conserva el fallo observado y sus logs como evidencia.

### Revisión de referencias a Insigne

- El flujo nuevo usa una lista explícita `FREE`/`COMPLETO`/`TRIAL_14D` en `app_v2.js` y exige un catálogo comercial exacto en `plan_checkout_patch.js`.
- El check de 44/44 incluye `test-apd-commercial-ui.mjs`: contempla catálogo legacy separado y deniega Insigne como identidad de suscripción para el checkout nuevo. La política en `scripts/apd-commercial-policy.mjs` exige validación heredada explícita antes de mantener contratos antiguos.
- Permanecen referencias/copy condicionales de **compatibilidad legacy** en `app_v2.js`, `plan_checkout_patch.js` y `scripts/apd-commercial-policy.mjs`. No encontré evidencia textual de que entren en la rama nueva Free/Completo; tampoco existe en los checks revisados una prueba de navegador que renderice conjuntamente toda la rama de copy de `app_v2.js`. No modifiqué esos textos ni lógica.

### Hueco horario adicional

`scripts/test-apd-alert-schedule-consistency.mjs` existe en el head y contiene un caso de consistencia de campos horarios, además de otro para impedir que una carga faltante habilite el filtro. **Ese archivo no figura en el comando del workflow comparador verificado**; por eso no declaro aprobada esa suite. El run 47244801177 sí aprueba 170 casos generales del comparador y su Chromium sintético, que no sustituye ese test dirigido.

### Decisiones, avance y pendientes

- Decisión: usar únicamente evidencia CI existente; no reejecutar el job rechazado ni correr tests desde otro entorno.
- Avance de esta ampliación: **100% de revisión de evidencia asignada**, criterio verificable: inspección de los logs de los cuatro workflows citados, del job Chrome fallido, de los workflows/runners correspondientes y de las condiciones de Insigne/horario en los archivos citados. **Ejecuciones nuevas por este agente: 0**. Esto no equivale a cobertura completa ni a certificación funcional real.
- Pendientes: incorporar explícitamente `test-apd-alert-schedule-consistency.mjs` a un workflow offline cuando el cambio esté autorizado; cubrir en navegador la copia completa de canales/planes desde `app_v2.js`; resolver el timeout de Chrome en un turno autorizado por revisión automática; conservar QA real de sesión/canales como gate separado.
- Reversión: esta actualización solo modifica el informe en la rama de laboratorio. Revertir su commit o restaurar la versión previa del mismo archivo; no requiere cambios sobre código ni sobre #361.
