# Próximos pasos del refactor

## Lo que ya quedó encaminado
- El backend ya está dentro del repo en `worker.js`.
- El repo ya tiene un `wrangler.toml` base.
- El trabajo se está haciendo en una rama separada para no tocar producción.

## Orden sugerido
1. Confirmar variables y bindings en Cloudflare.
2. Confirmar tablas y estructura actual en Supabase.
3. Recién después empezar a modularizar `worker.js` sin cambiar endpoints.
4. Probar todo en staging antes de producción.

## Regla principal
No romper estas rutas ya usadas por frontend:
- `/api/login`
- `/api/register`
- `/api/google-auth`
- `/api/mi-plan`
- `/api/guardar-preferencias`
- `/api/mis-alertas`

## Qué conviene modularizar primero
- auth
- planes
- preferencias
- supabase helpers
- historico
- provincia
- admin
- notificaciones


## Punto de control de continuidad — 2026-12-01 (solo auditoría; no despliegue)

**Alcance inalterado:** desarrollar únicamente el manifiesto y las guías ya existentes de AlertasAPD v2. No retomar v3 ni añadir funciones externas al alcance aprobado. No fusionar ni publicar sin pruebas de regresión y autorización.

**Referencia inmutable del estado inicial:** `main` en `162aa5d262db345e206ca5dbfb71654119ecf110`. Esta rama de auditoría parte exactamente de ese commit. No hay modificaciones de código de aplicación ni de Worker en este punto de control.

### Resultado verificable del inventario

- Modelo comercial vigente documentado: dos opciones públicas, `FREE` y `COMPLETO` por ARS 2.000/30 días; `TRIAL_14D` es período de prueba, no tercer producto. Respetar contratos anteriores y no eliminar datos por vencimiento. Referencia: `docs/APD_CONSOLIDACION_COMERCIAL_20261125.md`.
- Filtro de alertas compatible con la carga horaria: existe en `apd_comparador_panel.mjs`, `app_v2.js` y la grilla de `scripts/apd-mi-jornada-ui.mjs`. Es necesario validar el comportamiento real con sesión y las ofertas verificables.
- Candidato pendiente de carrera docente: PR #330, rama `feat/career-account-persistence-20261124`, head `58f95e7a18805f77dc2a677cc6bb853715b24cd1`. PR abierto, draft, no mergeable. Contiene 112 commits y 51 archivos alterados desde su antigua base `9cadc45e4f9aadd91bb3c5b573df810d988c2e67`.
- Divergencia comprobada: `main` tiene 69 commits posteriores a la base común del PR #330, y el PR tiene 112 propios. No trasladar directamente `index.html`, `apd_comparador_panel.mjs`, `scripts/apd-insigne-planner-entitlement.mjs` ni otros archivos compartidos sin comparar ambas versiones y ejecutar regresiones.
- Inspección automatizada estática del código fuente del head #330: 11/11 controles de presencia de contratos (autenticación, segunda comprobación de identidad, CAS, validación de payload, permisos `COMPLETO`/`TRIAL_14D`, derechos heredados, aislamiento de la UI). **Esto no equivale a ejecutar sus tests Node, PostgreSQL, Chromium, CI ni producción.**

### Próximo cierre exigible antes de implementar o fusionar

1. Comparar el diff de PR #330 con `main` y separar los componentes de carrera de cambios superpuestos sobre pagos, frontend y diario de postulaciones.
2. Preservar expresamente la política comercial de finales de noviembre; no reintroducir Insigne como plan comercial nuevo (sí mantener comprobación de derechos adquiridos).
3. Ejecutar pruebas Node de contrato y navegador Chromium con perfiles/cuentas ficticias; luego ensayar GET/PUT/CAS y aislamiento en PostgreSQL descartable y Worker staged a 0% de tráfico.
4. Confirmar la reversión: mismas rutas productivas, datos de horarios y domicilios sin pérdida, Worker programado sin cambios, catálogo `FREE`/`COMPLETO` y admisión comercial bajo control.
5. Mantener el PR en borrador y solicitar aprobación antes de modificar producción, integrar o alterar pagos.

**Estado:** inventario y control estático verificados; integración funcional y regresiones reales pendientes. Este punto de control es documentación operativa únicamente.


### Matriz de conflicto concreta (lectura del 2026-12-01)

| Archivo o mecanismo | `main` preservado | PR #330 antiguo | Resolución exigida |
|---|---|---|---|
| `index.html` | `accountDiaryReleaseEnabled=true`, import de comparador versión `20261126-commercial1`; ya tiene contenedor `apd-career-tools-host` | `accountDiaryReleaseEnabled=false`, import y estructura de carrera de noviembre 24 | Nunca reemplazar archivo completo; preservar diario activo y cargar carrera detrás de bandera cerrada |
| `apd_comparador_panel.mjs` | Textos y derechos `COMPLETO`/`TRIAL_14D`, con coexistencia heredada `INSIGNE`; sección de herramientas más reciente | Textos que declaran herramientas exclusivas de Insigne | Tomar la política comercial de `main`, no reintroducir exclusividad comercial de Insigne |
| `scripts/apd-insigne-planner-entitlement.mjs` | Misma huella SHA `867a94ab7fd5feee63d5f79d7263873f070770be` en ambas ramas | Idéntico | Reutilizar una sola copia existente; no renombrar ni alterar autorizaciones sin regresiones |
| `scripts/apd-application-diary-ui.mjs` | Huella `768eda380a82d4e9c445cb9dff82a4b275cb589a` | Idéntica | No copiar ni editar; respetar funcionalidad de postulaciones |
| `scripts/apd-career-account-{core,client,storage}.mjs` | Todavía no existen en `main` | Implementados en PR #330 | Portar únicamente como unidad comprobada, sin habilitar endpoint público, SQL o UI hasta pruebas |
| `scripts/apd-career-profile-core.mjs` | Ya existe una versión anterior | PR #330 tiene versión ampliada | Evaluar cambios aditivos individualmente, verificar importadores y pruebas de comparador |
| `scripts/apd-career-editor-ui.mjs`, `scripts/apd-career-panel-coordinator.mjs` | Ausentes | Candidatos en #330 | Mantener detrás de bandera de publicación y permisos servidor |

**Hallazgo bloqueante de integración directa:** el candidato #330 podría desactivar el diario de postulaciones que en `main` está habilitado y reintroducir mensajes «exclusivo Insigne», contrarios al manifiesto comercial. Este es un conflicto comprobado de fuentes, **no** una regresión ejecutada.

**Pruebas exigidas para resolverlo:** contratos de `scripts/test-apd-comparador-ui-contract.mjs`; `scripts/test-apd-career-account.mjs`, `scripts/test-apd-career-editor-browser.mjs`, `scripts/test-apd-career-full-worker.mjs`; pruebas de la política comercial, Chromium móvil/escritorio, PostgreSQL 17 descartable, y comparación exacta de publicación y rollback. No dar por pasadas las pruebas del PR viejo por el simple hecho de haber estado verdes en su fecha.

**Restricción adicional del entorno de auditoría:** el conector permite leer y versionar GitHub, pero la copia de código no pudo clonarse con `git ls-remote` desde el entorno local por fallo DNS a github.com. La consulta de estados de CI por SHA no devolvió ejecuciones para ambos heads. No se ejecutaron pruebas Node/Chromium/PostgreSQL reales en esta intervención. No publicar mientras esa evidencia sea inexistente.


### Continuidad del PR #363 — integración aislada ejecutada el 2026-12-01

- PR seguro: https://github.com/apdocentepba-hub/apdocentepba-v2/pull/363 (draft; no merge). Copias SHA idénticas recuperadas de PR #330: core/cliente/editor/coordinador/revisión salarial, adaptador de almacenamiento, migración y assertions SQL, constructor y prueba de Worker.
- CI Chromium y Node: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46766823689 — código de editor probado en navegador real con `COMPLETO` ficticio; Node 42 pruebas previas y 5 adicionales aprobadas.
- CI PostgreSQL aislado: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46767108061 — migración original, RLS, comprobación de permisos y CAS concurrente en PG17 descartable: jobs aprobados.
- CI Worker candidata: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46768215003 — `APD_CAREER_WORKER_BUILD_PASS` y `APD_CAREER_FULL_WORKER_PASS`; prueba con sesiones y PostgREST simulados, CORS, verificación de titularidad, límites, concurrencia. El constructor generó un archivo solo en `tmp/apd-career` del runner; **no aplicó cambios a Worker productivo**.
- **Límite crítico:** el constructor recuperado trabaja por defecto sobre `worker-live/worker_hotfix.js` (SHA `95dad32d39decdf241400eee85484588eafb3559`), no sobre `worker.js` del `main` actual (SHA `9eed9a96fca798f6652dc49114c32d63afb3318c`). El Worker de `main` carece de los marcadores exactos `handleAccountPreferencesSecureV1` y `API_URL_PREFIX3 + "/account/preferences"` del constructor. El pase del test NO demuestra compatibilidad con ese `worker.js`, ni identifica por sí solo cuál es el bundle activo en Cloudflare. No forzar reemplazos textuales.
- El constructor original añade un handler de diario cuando la referencia carece de la ruta. Esta lógica heredada incluye texto de Insigne; jamás desplegarla como nuevo catálogo ni sustituir el diario habilitado del `main`. Validar el Worker real, preservar la ruta y los permisos existentes.
- Próxima condición de aceptación: obtener lectura verificable de versión activa Cloudflare, hash y bindings; comprobar qué rutas del diario existen allí; reconciliar candidato con ese bundle en PR aislado, sin cambiar comportamiento de los otros handlers. Después ejecutar prueba de workerd/Miniflare y PostgREST reales descartables con dos sesiones, y preservar reversión; solicitar permiso de publicación.


### Punto de control verificable — 2026-12-01 23:29 UTC · Worker activo y HTTP alojado

**Auditoría remota, solo lectura:**
- Workflow de origen: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46769271024
- En Cloudflare: una versión única al 100% del tráfico, 29 bindings existentes preservados, módulo activo de 904105 bytes, SHA-256 prefijo `a8591683e867`. Este digest es un identificador de la lectura, no un permiso de despliegue.
- Rutas verificadas en el código vivo: sesión, permisos, preferencias y `/account/application-diary` presentes; `/account/career` ausente. El código productivo no coincide con el snapshot `worker-live/worker_hotfix.js` ni con la versión del manifiesto antiguo.
- El candidato se construye a partir de bytes leídos en GitHub Actions **solo dentro de `tmp/apd-career` del runner**, preservando la ruta ya existente del diario; la operación remota es GET, sin modificación de Cloudflare ni publicación del módulo como artifact.

**Integración funcional realizada en laboratorio (PASS):**
- https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46770106160
- Job `live-hosted-integration`: Worker real capturado como fuente, candidato temporal de ruta aditiva, Miniflare/workerd, PostgREST 16.3 y PostgreSQL 17 descartable.
- Registros `APD_CAREER_WORKERD_PASS`: login real contra base de ensayo, cambio de sesión, dos cuentas, control de revisión CAS, rollback del módulo y recuperación.
- Registros `APD_DEPLOYED_DIARY_BROWSER_CLIENT_PASS_WITH_FIXTURE` y `APD_DIARY_WORKERD_PASS`: se mantuvo la ruta `/api/account/application-diary`, escritura/lectura, aislamiento, revisión concurrente (200/409), retiro y recuperación.
- Jobs independientes `contracts`, `postgres-contract`, `live-candidate-stage`, `live-readonly` y control de duplicados del router también aprobados.
- Un fallo inicial HTTP 500 provenía de la fixture desactualizada, que omitía el catálogo `subscription_plans`. Se agregó **solo en `tests/sql/apd_career_http_fixture.sql`**, no se alteró la base productiva ni el Worker.

**Bloqueos que persisten antes de publicación:** el candidato no existe en el frontend ni se despliega; falta validar con `COMPLETO` y `TRIAL_14D` mediante sesiones reales de laboratorio contra el Worker activo, revisar restricciones comerciales/persistencia y preparar un cambio único auditable de versión con staging a 0%, smoke de todos los endpoints y reversión verificable. Solicitar autorización específica antes de merge, despliegue, migración productiva o habilitación.

**Estado de seguridad:** PR #363 mantiene `draft=true`, `main` intacto y ninguna operación de escritura en Cloudflare/Supabase productivos. Los datos de fixture son totalmente ficticios.


### Cierre de ensayos de esta etapa — 2026-12-01 23:33 UTC

**Última suite íntegra aprobada:** https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46770924991, commit `505ae52a21a321a6d030ce8f865be89af5f8b19d`.

- Cinco jobs PASS: `contracts` (incluye Chromium), `postgres-contract`, `live-readonly`, `live-candidate-stage`, `live-hosted-integration`. Otros workflows de router y diario del PR también PASS.
- La prueba sobre el **Worker activo** comprueba `COMPLETO` vigente y `TRIAL_14D` vigente, y deniega la escritura tras el vencimiento de ambos. Los derechos `INSIGNE` heredados se siguen probando. `FREE` figura como parte del catálogo técnico de tres códigos, pero no como tercero de pago. Registro `APD_CAREER_NEW_COMMERCIAL_ACCESS_PASS`.
- La prueba sobre **copia histórica** conserva sus verificaciones de derechos anteriores, sin exigir contratos comerciales creados posteriormente.
- El constructor de Worker fue restaurado **byte a byte** desde PR #330 tras las pruebas de diagnóstico; el código de producto no incorpora trazas temporales. Las modificaciones para el nuevo esquema comercial se limitan a *fixtures* y pruebas.
- La prueba alojada del Worker vigente usó PostgREST y PostgreSQL 17 descartables, con login, dos cuentas, cambios CAS, rollback, y `Mis postulaciones` preservado. No hay cambios sobre `main`, Cloudflare, Supabase productivo ni pagos.
- Antes de publicación siguen pendientes los ensayos con el entorno de staging administrado y 0% de tráfico, las comprobaciones de permisos sobre una copia autorizada de esquema productivo, la regresión de extremos completos del frontend actual y autorización expresa de release y migración. **No interpretar PASS de laboratorio como disponibilidad pública.**


### Revalidación del frontend original — 2026-12-01

- La prueba existente `scripts/test-apd-comparador-browser.mjs` se incorporó como job obligatorio `current-frontend-regression` al workflow del PR #363, sin modificar `index.html`, `app_v2.js`, estilos ni rutas comerciales.
- Evidencia ejecutada: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/46771258087 — **6/6 jobs PASS** (`contracts`, `current-frontend-regression`, `postgres-contract`, `live-readonly`, `live-candidate-stage`, `live-hosted-integration`).
- La regresión del frontend usa DOM y navegación originales con datos sintéticos, cubriendo carga horaria, comparador y «Mis postulaciones». Se ejecuta desde CI en Chromium sin conexión a cuentas productivas.
- La prueba del editor de carrera recuperado sigue siendo independiente y aislada. **No se enlazó todavía al frontend publicado.** Que ambas suites pasen no equivale a probar el montaje integrado del nuevo editor dentro de la página real; esta limitación permanece como criterio de aceptación.
- Siguiente control dentro del manifiesto: prueba acumulativa del montaje del editor en el contenedor existente `#apd-career-tools-host`, con feature flag inicialmente cerrada, permisos `COMPLETO`/`TRIAL_14D` comprobados desde backend y preservación del diario existente. Ejecutar en laboratorio y contrastar la versión viva inmediatamente antes de preparar un despliegue.
- **Regla de liberación inalterada:** no fusionar, no migrar Supabase productivo y no cargar versiones Cloudflare/staging sin aprobación específica y rollback verificable. Cualquier deriva de versión activa, binding o ruta requiere reconstrucción y nuevas pruebas.


### Continuidad 2026-12-02 — montaje de editor cerrado
- CI 46996290859: 6/6 PASS en ad6189d5, antes del montaje.
- Se recupera selectivamente el bootstrap de carrera del #361, sin recuperación FREE ni cambios comerciales, con bandera false, limpieza de sesión y CSS. Se mantiene el comparador actual sin proyección de carrera: siguiente etapa separada.
- No merge, no despliegue, no migración. Las nuevas pruebas de montaje aún requieren CI y navegador con bandera de ensayo habilitada.


### Ampliación autorizada 2026-12-02: sustitución de designaciones
- CI anterior 46996617662: 6/6 jobs PASS. Verificación pública exacta 46996617578 FAIL por diferencia index.html candidato/no publicado; mantener guard.
- Nuevo motor puro de escenarios y siete pruebas: distingue acumular/sustituir, titularidad protegida, fecha de suplencia informada, horizonte hipotético, carga y revisión administrativa. Ley 10579 arts 107-113: https://normas.gba.gob.ar/documentos/xkdoDUAB.html ; Decreto 2485/92 art 108 VII: https://test.normas.gba.gob.ar/documentos/6RKG2Lun.html . No probabilidades inventadas ni cese automático febrero.
- El esquema carrera v1 no admite fechas adicionales: pendiente diseñar evolución compatible, validación servidor/SQL y editor; no alterar persistencia existente en este commit. Pendientes múltiples conflictos, remuneración comparable, calendario oficial y UI separada de ofertas compatibles. No merge ni deploy.

## Directiva prioritaria del propietario — 2026-12-02 (prevalece sobre prioridades anteriores)
**Primero cerrar la V2 original como servicio estable, seguro y funcional; después ampliar la inteligencia docente por etapas.** No condicionar la liberación básica a terminar el chatbot, carrera avanzada, radar estatutario o nuevas herramientas. No reactivar V3 ni introducir planes comerciales nuevos. Mantener Gratis/Completo, prueba de 14 días según política vigente, derechos adquiridos y admisión de pagos cerrada hasta autorización y pruebas pertinentes. Separar candidatos, no fusionar automáticamente #361/#363 ni desplegar sin respaldo, regresiones y autorización.
### Puerta de aceptación de la versión original
- Registro desde navegador de escritorio/móvil, verificación cuando corresponda, login/logout, recuperación de contraseña, sesión vencida, duplicados y errores comprensibles; comprobar ciclo con identidades sintéticas en aislamiento y piloto controlado autorizado.
- Preferencias persistentes por distrito, cargo/materia y demás filtros actuales; edición, recarga, aislamiento entre usuarios y planes. Carga horaria y domicilio existentes sin pérdida.
- Ofertas APD de ABC con identidad y fuente trazables, vigencia Argentina, paginación, filtros, deduplicación y rectificaciones; comparar conjuntos equivalentes contemporáneos, no solo contadores. Garantizar visibilidad de fallas y frescura.
- Alertas: verificar cron/ingesta, elegibilidad, entrega por canales existentes y opt-in, deduplicación, reintentos, recuperación y registros; diferenciar generación, aceptación por proveedor y recepción comprobada. No enviar a terceros durante QA.
- Seguridad: auth, RLS/ACL, sesiones, límites, validación, CORS, secretos, administración, datos personales, copias y restauración aislada. Identificar versión exacta del Worker, hash completo, bindings, cron, rutas y equivalencia aprobada. No rebajar guardias.
- Release: staging y regresiones acumulativas, frontend publicado idéntico al candidato aprobado, rollback comprobable, prueba autenticada autorizada y control pospublicación. Mantener facturación separada del cierre gratuito/básico.
### Evidencia de esta conversación
- #363: ad6189d5 (coordinador de permisos y casos fecha de inicio), CI 46996290859 6/6 PASS; b564f5ae (montaje del editor con bandera cerrada y CSS), CI 46996617662 6/6 PASS; 26fe4d1 (motor puro de sustitución + siete tests), CI 46997413401 y 46997405235 success; fad8deea (manifiesto IA). Aún no hay prueba de editor integrado habilitado ni publicación.
- Producción main 162aa5d262db345e206ca5dbfb71654119ecf110: auth smoke 46819820313 PASS, guard privacidad 46849829449 PASS, diagnóstico ABC 46895584122 ejecutado. Smoke Worker 46846529091 FAIL por combinación versión/entrypoint no aprobada; falla repetida. No confundir con caída ni ignorar guard. Prioridad P0: reconciliar evidencia activa y efectuar pruebas completas de base.
- Diagnóstico ABC 02/12 10:49 ART: ABC 1096 Publicada antes/después; barrido APD 137 entradas de distrito, captura con antigüedad 375,9 min; diferencia agregada -1077 (captura y criterios no equivalentes); diagnóstico distrital con referencia antigua 43576 min, clasificación NOMBRES_ABC_NO_CONCILIADOS. No declarar cobertura completa ni inferir faltantes por comparación desfasada. Obtener observaciones comparables y frescas, resolver alias distritales.
- Verificación pública exacta 46996617578 FAIL por index.html candidato distinto de publicado; preservar guardia para release. Registro real nuevo, entrega efectiva y restore actual pendientes. Ningún cambio de producción en esta sesión.
### Fase posterior: conocimiento y herramientas
Consultar documento complementario APD_INTELIGENCIA_DOCENTE_MANIFIESTO_20261202.md. Nectar ABC localizado en Drive personal, histórico 48.239 docs únicos / 56.121 segmentos (no recuento actual), material FEB pendiente identificación. No descargar ni procesar masivamente otra vez sin inventario, deduplicación y revisión de privacidad. No equiparar 137 entradas operativas de distrito con 137 partidos administrativos. Mantener IA futura aislada hasta cerrar versión básica.
