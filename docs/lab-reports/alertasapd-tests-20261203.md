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
