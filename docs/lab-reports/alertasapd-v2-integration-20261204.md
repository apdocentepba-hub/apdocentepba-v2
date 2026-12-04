# AlertasAPD V2 — integración de laboratorio (2026-12-04)

## Alcance

Rama agregadora descartable basada en `integration/apd-stabilization-offline-20261127`, SHA base `6b420267831d75f716daed0cda40ad789caa94ff`. Conserva las cuatro implementaciones en ramas lab y el informe de auditoría. No toca `integration`, `main`, producción, servicios ni secretos. No PR ni Actions hospedadas.

## Ramas e informes

- Frontend: `lab/alertasapd-frontend-hardening-20261204`, HEAD `84ca68680e76f1f30bcd1f49a9c75026a840294c`, 8 commits/0 detrás. Corrige registro, login, logout y copy Gratis/Completo. Readback confirma import real del comparador y cache bust. `app_v2.js` parsea. Sin prueba de navegador/mobile.
- QA/regresiones: `lab/alertasapd-functional-regressions-20261204`, HEAD `ab2d549a0187be455cb8edf898a6f1bd33824f88`, 15 commits/0 detrás. Casos horario UTC→ART, matriz email y filtro por carga modular. Suites locales sintéticas: **7/7 PASS** email/timezone y **8/8 PASS** consistencia de horarios. No Actions. El snapshot no contiene `/api/account/schedule`; el builder de esa ruta carece de fingerprint encadenado. El filtro local no prueba elegibilidad legal ni reloj docente oficial de tarde.
- Canales/cuentas: `lab/alertasapd-core-stabilization-20261204`, HEAD `c897f2a30988a4accacf225f6f5948258df9cd21`, 19 commits/0 detrás. Sesión validada, gates WhatsApp/admin/HMAC/entitlement; suite de canal en agregado **18/18 PASS**, otras suites relacionadas **17/17 PASS**. La suite ampliada cubre además autorización admin en los endpoints de diagnóstico email del snapshot. La composición Core V2→acceso comercial→trial, redacción de registro y logout pasó **16/16** escenarios sintéticos y produce TRIAL_14D para altas nuevas.
- Telegram: `lab/alertasapd-telegram-secure-link-20261204`, HEAD `1eea1c689ba983d3be0bb79007e2aab012d1de0d`, 16 commits/0 detrás. Wrapper sobre el Worker candidato intercepta link y webhooks. El coordinador endureció los status Telegram/WhatsApp y POST preferencias con sesión activa y control de identidad; GET webhook WhatsApp falla cerrado sin token configurado y POST valida HMAC antes de delegar. Sesiones ausentes/inactivas y `user_id` ajenos quedan cubiertos. Suite offline completa: **23/23 PASS**, 0 llamadas de red. No conectado a runtime activo/UI y no prueba la migración SQL.
- Auditoría de seguridad: `lab/alertasapd-security-review-20261204`; 10/10 áreas del snapshot revisadas. No atribuye hallazgos al Worker activo porque el hash difiere.

## Verificaciones locales

- Email y timezone: **7/7 PASS**.
- Consistencia del filtro por carga docente: **8/8 PASS**, perfil sintético M1/T0; la tarde sin reloj oficial queda sin verificar.
- Canal privado: **18/18 PASS** en el test del candidato de rama agregadora; suites offline complementarias **17/17 PASS**.
- Telegram helper + adapter + Worker candidate hash-pinned: **23/23 PASS** y sin red; incluye sesiones Telegram/WhatsApp, identidad en preferencias, token de verificación WhatsApp fail-closed y validación HMAC.
- Diagnósticos de email del snapshot (`/test-mail`, `/test-email-sweep`, `/test-digest`): requieren sesión admin antes de llamar remitentes/sweep; se eliminó un GET `/test-digest` duplicado e inalcanzable. Suite de canal con esa regresión: **18/18 PASS**.
- Cuenta/registro/login/logout: **16/16 PASS**, incluye trial comercial correcto y revocación selectiva; `externalNetwork=false`, `productionWrites=0`, `scheduledInvoked=false`.
- Worker histórico: `apd-worker-composition --snapshot-only` PASS en 3 etapas, source SHA `335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c`, output `18e7c44e9f8cf03d0775fc59fd74c26a253063499ea82dc291cc16120665be18`. El snapshot no incluye las rutas schedule/diary del runtime actual; no es un candidato desplegable ni el Worker activo.
- Los push-run lookups consultados para las ramas lab devolvieron cero Actions hosted.

## Port de UI Telegram segura — 04/12/2026

- Se portó desde `lab/alertasapd-telegram-port-20261204` (base `4bebebc80abce4d1872fc4f4a4b1af0cd014f951`, HEAD del especialista `b2868bf7a758d88d913bd305f2f6c8ff3716e627`) el cambio acotado a `telegram_feature_patch.js`, `telegram_live_refresh_patch.js`, `index.html` (dos cache-busts) y `scripts/test-apd-telegram-link-ui-contract.mjs`. La comparación de origen confirmó solo esos cuatro paths; el agregado conserva intacto el resto del frontend.
- Si el status anuncia exactamente `/api/telegram/link`, la UI solicita POST con sesión, valida HTTPS, host/path del bot, token de inicio de 43 caracteres y expiración de 300 segundos. El refresh conserva el mismo renderer. El Worker activo mantiene su fallback existente mientras no anuncie el endpoint.
- El especialista obtuvo 9/9 checks estáticos V8 y parseo de ambos patches. El harness Node se ejecutó contra los blobs exactos portados en un espejo local: `rtk node --test scripts/test-apd-telegram-link-ui-contract.mjs`, **6/6 PASS**. No hubo navegador ni llamada live.

## Wrapper backend de vínculo Telegram — 04/12/2026

- Se portó desde `lab/alertasapd-telegram-secure-link-port-20261204`, base exacta `1c68c1a1f4a597b1d5ea192f398ed6db24967b21`, HEAD del especialista `b06fd50b54bb4cf5df2fd02bc3e87a0241a5a78b`. Se preservaron los **16** casos del test de integración y **7** del helper; se agregó test separado del wrapper con **9** escenarios. Los diffs están en `scripts/apd-telegram-secure-link-worker-candidate.mjs`, `scripts/build-apd-telegram-secure-link-candidate.mjs`, y dos suites de test.
- El wrapper valida sesión exacta activa y usuario, rechaza UUID bearer sin sesión y consulta ajena; restringe las operaciones service-role a tablas sessions/users y dos RPC allowlisted; exige entitlement de plan; verifica webhook secret; y solo transforma el /start opaco en UUID interno tras consumo exitoso, para persistir el KV legacy. Status evita publicar el enlace UUID antiguo; el adapter agregado mantiene además permisos de preferencias y firma/token WhatsApp.
- En la rama fuente se reportó Node 24: **32/32 PASS** y **4/4 node --check**, en espejo de archivos con cierre hash-pinned; no es checkout Git exacto. Cero llamadas externas según fixtures. Informe especialista: https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-telegram-secure-link-port-20261204/docs/lab-reports/alertasapd-telegram-secure-link-port-20261204.md
- El wrapper exige `baseWorker.privateChannelsHardened===true` y no importa/expone un Worker raw por defecto. Hoy no existe un módulo de composición que marque y provea esa base segura, así que el wrapper no se debe activar ni desplegar. SQL candidate no aplicado; permisos efectivos de `service_role`, `FOR UPDATE`, RLS y atomicidad continúan pendientes de PostgreSQL 17 aislado.

## Revalidación de regresiones exactas — 04/12/2026

- La auditoría QA en `lab/alertasapd-functional-regressions-20261204`, código probado HEAD `f20489e54160aca4f4c0cc5fdad662a04c9b07bb` y HEAD documental actual `77f37bf8bb5a14af163b451a488205a2d290bb04`, deja evidencia de que varios errores iniciales eran harness stale: el asset auth ya cambió a cache v4; el fingerprint del comparador cambió sólo por dos labels; el test/logout stage conservaba la expectativa v3. Se actualizaron únicamente los stages/tests, sin modificar aplicación.
- Suites offline sobre espejos con los blobs exactos del agregado: Telegram adapter/helper **23/23 PASS**; UI link Telegram **6/6 PASS**; canales privados **18/18 PASS**; email/timezone **7/7 PASS**; filtros horarios **8/8 PASS**; logout frontend **8/8 PASS**; contrato de sesión auth **PASS**. El test de email matriz cubre sus fixtures sin autorizar la política FREE/TRIAL en producto.
- En el test horario, el panel actual blob `fcba0f…` vs pin previo `b884bb…` difiere solo en dos rótulos; el import y predicado del filtro no cambiaron. La suite permanece sintética y no acredita el reloj docente oficial vespertino.
- Comandos/resultados y rollback: informe QA [alertasapd-functional-regressions-20261204.md](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-functional-regressions-20261204/docs/lab-reports/alertasapd-functional-regressions-20261204.md). No se iniciaron Actions ni llamadas a servicios.

## Pendientes que bloquean el cierre V2

- El módulo/hash exacto del Worker activo sigue sin source exportado. Para `ayegrz@gmail.com`, correlacionar selector por cuenta y eventos de Brevo; la falta de fila no confirma intento ni entrega. Las rutas de diagnóstico email y su corrección se verificaron solo sobre el snapshot candidato, no se atribuyen al Worker desplegado.
- La prueba de laboratorio ahora construye e importa el Worker candidato de canales privados y lo compone con el wrapper Telegram; esto verifica la composición offline, no genera un artefacto deployable. Siguen pendientes RPC/atomicidad/RLS/permisos `service_role` en PostgreSQL 17 aislado y mensajería real con proveedor. WhatsApp aún necesita recepción/envío/permisos con Meta en ensayo.
- Confirmar con producto la política de email para FREE.
- Validar registro/login/logout y frontend móvil en staging real; los resultados sintéticos no lo sustituyen.
- Respaldo y recuperación: Actions run [47069651351](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47069651351), job `production-backup`, terminó `success`. Los pasos `Export, encrypt, decrypt and prove a local PostgreSQL restore` y `Upload ONLY the verified AES256-encrypted backup (30-day retention)` figuran `success`. Artefacto `APDocentePBA-encrypted-restorable-backup`, 603,177,273 bytes, SHA-256 `a0ea7337b979dcdc6a5f2d63ff84d2ac98075f5d6486fedb9005115b09dfbe67`, vence 2027-01-02. Esto comprueba restauración local del dump cifrado y su almacenamiento temporal en GitHub; el backup cubre `public`, no Auth/Storage/Workers/KV/secrets. No se verificó restauración en un destino externo duradero. El conector no puede descargarlo (límite 512 MiB); el respaldo narrativo previo en Drive sigue intacto.
- No desplegar ni declarar V2 estable hasta cerrar esos gates.

## Archivos y reversión

El agregado contiene los archivos informados por las ramas y este reporte; no edita `worker-live/worker_hotfix.js`, `wrangler.toml` ni secretos. Revertir moviendo la rama `lab/alertasapd-v2-integration-20261204` a su SHA base; las ramas fuente no cambian.


## Revalidación independiente del wrapper Telegram — 04/12/2026

- HEAD del código comprobado antes de este registro: `ae44c0ad4c3b310fa03a22c7dfc3bf99579af1a0`; comparación con la base `integration/apd-stabilization-offline-20261127`: 34 commits adelante, 0 detrás.
- Reconstrucción local desde GitHub fijada a los blobs de la rama: los 14 pins de la closure coinciden (incluye `worker_telegram_hotfix.js` `b0e29b…`, `worker_hotfix.js` `43722a…` y `worker.js` `9eed9a…`).
- Verificación independiente en Windows: `rtk node --check` pasó en helper, builder, wrapper y suites; `rtk node --test scripts/test-apd-telegram-secure-link-integration.mjs scripts/test-apd-telegram-link-candidate.mjs scripts/test-apd-telegram-secure-link-worker-candidate.mjs`: **32/32 PASS** (16 integración, 7 helper, 9 wrapper). Cero fallos; fetch y servicios usan fixtures, sin red/DB/Actions. Los fixtures muestran advertencias esperadas `Falta TELEGRAM_BOT_TOKEN` y Node avisa package type; no afectan los asserts.
- Esto valida los blobs hash-pinned fuera de un runtime hospedado. La marca `privateChannelsHardened` se prueba con una base fixture; no prueba que el runtime candidato real integre el hardening de canales. El candidato Telegram queda **80%** según el criterio verificable de vínculo seguro (código+tests completos; composición runtime, SQL/RLS y PostgreSQL 17 aislado pendientes). Sin staging/provider no se certifican envío/recepción real.
- Archivos de producto comprobados: `scripts/apd-telegram-link-candidate.mjs`, `scripts/build-apd-telegram-secure-link-candidate.mjs`, `scripts/apd-telegram-secure-link-worker-candidate.mjs`, `worker_telegram_hotfix.js` y la closure pinneada. Este registro cambia solo el reporte agregado.
- Errores detectados en esta corrida: ninguno. Reversión: volver la rama agregadora al padre anterior `349176755bf26c996777c339fb36016e861bc3ba`; no se debe aplicar el Worker.


## Composición offline del Worker Telegram — 04/12/2026

- Se agregó un escenario al test existente `scripts/test-apd-telegram-secure-link-worker-candidate.mjs` en commit `110e3277bc44828ee7c6e88f9b7facdff9fc27d8`, sin cambiar Worker source ni crear/ejecutar Actions. El test ejecuta el builder hash-pinned del candidato privado, sus pruebas funcionales, importa el módulo generado en `tmp` y lo inyecta al wrapper solo después de esas verificaciones.
- Sobre blobs exactos de la rama (test blob `e466e86746fbe9d501bceddb7e68892c4ab04d50`, closure de 14 pins): `rtk node --check` PASS; suites Telegram **33/33 PASS** (16 integración, 7 helper, 10 wrapper). El escenario compuesto pasa además los **18/18** casos de canal privado; el wrapper autentica status, suprime el deep link UUID viejo, emite vínculo opaco de un uso, consume webhook firmado y delega UUID interno a KV, y rechaza UUID externo antes de consumir token. Todas las solicitudes de base usan fixtures locales y se impide cualquier host distinto al Supabase de fixture. Cero llamadas de red/DB/Actions reales.
- Durante el armado el escenario esperaba 401 ante UUID /start, pero el wrapper responde 400 (rechazo por formato) antes del RPC; se corrigió la expectativa del test y se agregó aserción de que no haya consumo del token. Producto no requirió cambio.
- Progreso del candidato de vínculo Telegram: **90%** según criterios de composición offline y suites exactas superadas. Resta validación de SQL/RLS/FOR UPDATE/service_role en PostgreSQL 17 aislado, revisión de permisos, y pruebas reales autorizadas. No es despliegue ni habilita el Worker.
- Archivos de aplicación intactos; solo se modificó el test nombrado. Reversión de ese port: revertir el commit `110e3277bc44828ee7c6e88f9b7facdff9fc27d8` o mover la rama agregadora al padre `7f950c2cf84d8c18509c47b2fce9b46bd66c55ae`; fuente e integration permanecen intactas.


Actualización del informe de QA: en la rama `lab/alertasapd-functional-regressions-20261204` se añadió commit documental `77f37bf8bb5a14af163b451a488205a2d290bb04` con la revalidación exacta del escenario compuesto Telegram (blob `e466e86746fbe9d501bceddb7e68892c4ab04d50`, 33/33 suites Telegram y 18/18 canales privados). Ese commit solo altera el informe QA; el código probado permanece en `f20489e54160aca4f4c0cc5fdad662a04c9b07bb`.


## Planes y regresión de cierre de sesión

- f12edd0, 7be3f23 y 014041d actualizan etiquetas comerciales de planes anuales y heredados, textos de checkout y versión del asset. Se preservan códigos de cobro, precios y decisiones de acceso. Las comprobaciones del JavaScript con datos simulados cubrieron Gratis, Completo, alias históricos y reactivación.
- 23c1d01 incorpora la huella exacta del nuevo HTML al validador de logout. La comparación con el HTML anterior confirmó un único cambio en la URL del asset de checkout y el blob del script de sesión permaneció idéntico. La suite de logout pasó 8/8 con los archivos de la rama. Falta validación real de sesión y checkout.
- Reversión: revertir primero esta entrada, luego 23c1d01, 014041d, 7be3f23 y f12edd0 en la rama de laboratorio.
- La copia cifrada del esquema public quedó bajo custodia privada en Drive con el mismo tamaño y SHA-256 que GitHub. El Documento Maestro conserva la evidencia. Sigue pendiente recuperar los componentes fuera de public.

## Preferencias de carga horaria — 04/12/2026

**Hallazgo:** la página ya tenía el editor de jornada como un único nodo `#apd-perfil-horarios` dentro de “Mi cuenta”, mientras el formulario real de Preferencias se crea dinámicamente y no contenía ese editor. Esto explica que no apareciera en la pestaña Preferencias aunque el código del planificador existiera.

**Cambio en la rama de laboratorio:** `safe_dashboard_ui_patch.js` ahora recoloca el editor existente dentro de la tarjeta de Preferencias, antes del formulario. La operación es idempotente y falla cerrada si faltan nodos; no clona el editor, no muta la carga horaria ni cambia la persistencia. `index.html` sube el cache-bust del parche a v6. Se amplió la lista de blobs aceptados por la prueba de cierre de sesión para incluir ese HTML actualizado. No se cambió el control de plan: Completo y TRIAL_14D requieren snapshot autenticado y vigencia comprobable; Gratis continúa sin acceso al planificador, conforme APD-003 del Documento Maestro.

**Archivos modificados:** `safe_dashboard_ui_patch.js`, `index.html`, `scripts/apd-core-logout-frontend-stage.mjs`; nueva prueba `scripts/test-apd-preferences-schedule-placement.mjs`; este informe.

**Verificación local sobre blobs exactos de la rama:** `node --check safe_dashboard_ui_patch.js` PASS; ubicación/idempotencia/ausencia de nodos **3/3 PASS**; filtro horario/entitlement y horarios ambiguos **8/8 PASS**; regresión de logout con el nuevo HTML **8/8 PASS**. Sin navegador real, proveedor, DB ni Actions; no certifica visibilidad en el sitio activo.

**Avance verificable:** ubicación del editor en Preferencias, 100% (3/3 casos); gate integral de horario, 80%: falta QA visual en navegador con una cuenta Completo autorizada y confirmar el runtime web activo. La cuenta Gratis no recibe cambios de entitlement.

**Pendientes:** probar la pantalla en navegador móvil y escritorio sobre un candidato autorizado; confirmar que el candidato corresponde al sitio activo; resolver por separado el acceso solicitado para Gratis con una decisión comercial/administrativa verificable, sin inferir permisos; mantener sin despliegue hasta pasar el gate de release.

**Errores/limitaciones:** la primera invocación de la prueba local excedió el límite de la línea de comandos de Windows; se aisló el fixture por bloques y se repitieron las pruebas sin fallos. No hubo error funcional en la ejecución final.

**Reversión:** en esta rama únicamente, revertir en orden inverso los commits `fd8d75e`, `a98cd51`, `68a4cd8` y `02083ce`. La rama de integración, main y producción no se modificaron.

## Revisión de copy comercial y permisos de canales — 04/12/2026

**Hallazgo confirmado en el candidato:** `safe_dashboard_ui_patch.js` infería el estado del plan buscando “Insigne” en texto del DOM y podía sobrescribir las etiquetas de Telegram y WhatsApp como incluidas. Ese comportamiento no respetaba el contrato actual de permiso `allowed_by_plan === true`.

**Corrección en laboratorio:** retiré esa inferencia y sus sobrescrituras; el panel queda gobernado por la respuesta explícita de permisos. El identificador histórico continúa aceptado solo como compatibilidad interna y se presenta como “Completo (acceso heredado)”. El editor de horarios tampoco muestra nombres comerciales antiguos. Se subieron cache-busts coordinados para la vista, Telegram y el comparador, y se actualizaron los pins de las regresiones de horario, Telegram y logout.

**Archivos:** `safe_dashboard_ui_patch.js`, `scripts/apd-mi-jornada-ui.mjs`, `telegram_feature_patch.js`, `telegram_live_refresh_patch.js`, `apd_comparador_panel.mjs`, `index.html`, `scripts/test-apd-telegram-link-ui-contract.mjs`, `scripts/apd-alert-schedule-consistency-stage.mjs`, `scripts/apd-core-logout-frontend-stage.mjs`, nueva `scripts/test-apd-commercial-visible-copy.mjs`.

**Pruebas locales sobre blobs de la rama:** copy comercial/permisos **3/3 PASS**; contrato UI Telegram **9/9 PASS**; editor en Preferencias **3/3 PASS**; filtro horario **8/8 PASS**; logout **8/8 PASS**. Total **31/31 PASS**. `node --check` PASS para los parches seguros, Telegram y el comparador. No se corrieron Actions. La primera pasada del nuevo test detectó una expresión regular demasiado escapada; se corrigió y la segunda ejecución completa pasó.

**Avance verificable:** compatibilidad de etiquetas y permiso explícito, 100% en pruebas estáticas/funcionales locales; experiencia integral en navegador, pendiente. El filtro y editor siguen requiriendo plan autenticado y vigente. El acceso Gratis no se alteró: continúa pendiente la decisión APD-003 del Documento Maestro. Sin acceso navegador, mensajes de proveedor, DB real ni despliegue; el sitio publicado sigue sin estos cambios.

**Reversión:** revertir solo en la rama de laboratorio, en orden inverso, el test `ae4060c` y los commits `f86b3d4`, `0881e8f`, `491aa89`, `1f5e143`, `345e812`, `d907036`, `c9e27f7`, `886c681`, `8c36424` y `4a6e46f`. No alterar integration, main ni producción.

## Regresión de campanita y descripción heredada — 04/12/2026

**Correcciones adicionales:** agregué una prueba al renderer existente del filtro de compatibilidad horaria: como `switch` accesible, alterna el filtro; muestra acción para cargar horarios; deshabilita el interruptor si no hay jornada; y se oculta ante permiso no verificado. En `app_v2.js`, el código de una suscripción heredada ahora prevalece sobre la descripción comercial antigua que pudiera devolver el catálogo, para no mostrar límites obsoletos ni prometer WhatsApp futuro. Se mantiene el mismo gate de plan.

**Pruebas locales sobre blobs exactos:** compatibilidad de editor/Preferencias 3/3; filtro y contradicciones 8/8; campanita y estado accesible 3/3; entitlement Free/Completo/Trial/legacy 8/8; logout 8/8; copy/permisos 3/3; contrato UI Telegram 9/9; proyección de Preferencias/plan 8/8. **Total acumulado: 50/50 PASS.** `node --check` PASS para app, editor, Telegram y comparador. No Actions; API devuelve cero ejecuciones para el head revisado.

**Avance verificable:** campanita y editor, 100% en pruebas Node locales; verificación de interfaz navegador y móvil sigue pendiente. Las suites confirmaron que Gratis, plan expirado y permiso no verificado no obtienen planificador; Completo/Trial se habilitan solo con snapshot autenticado, estado y fecha vigentes.

**Limitación vigente:** el acceso del plan Gratis sigue definido como pendiente APD-003 del Documento Maestro. La rama es solo laboratorio; el sitio publicado no refleja cambios y no se hizo despliegue ni prueba contra el Worker/proveedor real.

**Reversión de esta tanda:** revertir solo en la rama agregadora, en orden inverso, `a126979`, `ed86919`, `9f929e9`, `909af27`. Para la tanda anterior, usar la secuencia ya documentada en la sección previa.


## Addendum de auditoría frontend y conteo de pruebas — 04/12/2026

- La auditoría de los scripts cargados por `index.html` encontró texto comercial viejo en el formulario de domicilio (“comparador Insigne”), un estado de canal legado aceptado por el resumen y la presentación de códigos de suscripción heredados como un plan desconocido en la tarjeta de canales. El copy se hizo neutral; los códigos heredados se normalizan a Completo sólo para presentar la tarjeta, sin alterar la autorización por plan, `allowed_by_plan` ni permisos del servidor. Se actualizó la caché de los tres assets.
- Se extendió `scripts/test-apd-commercial-visible-copy.mjs` para cubrir el formulario, el resumen de canales, los aliases de plan y los pins de caché.
- **Corrección de conteo:** el total 50/50 anotado en la sección anterior fue anticipado. La secuencia comprobable es 34/34 suites base, más 8/8 de proyección de Preferencias y 8/8 de entitlement = **50/50 casos únicos**. Después de esta última corrección, la suite de copy se volvió a ejecutar y dio **3/3 PASS**; no se suman como casos nuevos. `node --check` también pasó para `app_v2.js`, `account_home_reference_patch.js` y `channel_summary_cleanup.js`.
- **Límites:** las otras suites se ejecutaron antes de esta normalización visual. Sigue pendiente el repaso completo sobre un único checkout/candidato, navegador y móvil, runtime/Worker activo, mensajería real, proveedores de email, base de datos y restauración de respaldos. No se dispararon Actions; la consulta del SHA previo dio cero ejecuciones.
- **Reversión de esta corrección:** revertir en orden inverso `9c0b71d`, `6b0d187`, `c7586da`, `ae73d99`, `4a40b77`, `f2f0925`, `6fd0f3c`, `d8f369d`, `7799ae6`. La reversión del informe es un commit separado.


## Addendum de accesibilidad, logout y revalidación de agentes — 04/12/2026

**Frontend (rama de agente `lab/alertasapd-ui-a11y-audit-20261204`):** se integraron al agregado el anuncio `role=status` para cero alertas, áreas táctiles 44×44 px para navegación móvil con indicador visual preservado y foco visible. Se añadieron `scripts/test-apd-alert-empty-state-accessibility.mjs` y pins de caché actualizados. Pruebas exactas de la revisión actual: accesibilidad 5/5 + copy/permisos 3/3 = **8/8 PASS**; `node --check app_v2.js` PASS. El agente había hecho 10 checks estáticos en su propia rama; el agregado no declara prueba de navegador ni lector de pantalla.

**Logout (revalidación funcional):** la revisión de QA encontró que `scripts/apd-core-logout-frontend-stage.mjs` rechazaba un HTML de laboratorio con cambios de caché ya revisados. Se añadió el SHA de blob actual `index.html` (`a73b31f345ff0b20c2d7752046ade9cdfec6b030`) a la pareja de integración aceptada. El stage conserva `approvedForDeploy:false`; test actual del stage: **8/8 PASS** sobre blobs exactos. Revisión sesión frontend/backend no prueba el Worker activo.

**Seguridad (revisión separada `lab/alertasapd-security-refresh-20261204`, 8/8 pendientes clasificados):** se confirmaron en snapshots de laboratorio señales de riesgo en test-send WhatsApp, firma/token webhook, fallback de token, registro/sesión, identidad de rutas privilegiadas y contenido de logs; la selección por teléfono puede ser ambigua y la recuperación integral no está demostrada. El informe de agente no consultó runtime, secretos, datos, logs reales, DB ni proveedor. La huella del snapshot no permite atribuir esos hallazgos al Worker desplegado. No se modificó `worker-live`, no se ejecutaron SQL/Actions y no se hizo deploy. Los builders candidatos existentes no están acreditados como integrados; permanece pendiente correlacionar la versión activa y probar composición offline exacta.

**Recuento y límites:** las suites previas suman 50 casos únicos de regresión según la corrección documentada; este agregado añadió 5 checks de accesibilidad y volvió a ejecutar copy (3/3) y logout (8/8) sobre su contenido actual. Los otros casos se reportan desde revisiones previas/snapshots exactos y no se reejecutaron juntos en un único checkout posterior. No declarar V2 certificada para producción. Siguen pendientes browser/móvil real, Worker activo, login/logout integral, proveedores, entitlement final de email/WhatsApp, PostgreSQL/RLS y restauración real. Gratis mantiene el gate APD-003.

**Reversión del port de accesibilidad y pin:** en orden inverso, revertir `c902420`, `a884046`, `5c36160`, `499c897`, `f9a1aa0`. Para la auditoría de seguridad solo se agregó un informe en rama separada; no hay patch de runtime que revertir.


## Addendum de candidato offline para canales privados — 04/12/2026

- El agente de calidad añadió en su rama `lab/alertasapd-channel-candidate-offline-20261204` un runner y cinco regresiones sobre la resolución real de sesión. Se integraron al agregado como `scripts/run-private-channel-status-candidate-offline.mjs` y `scripts/test-private-channel-status-session-resolution.mjs` (commits `240a5e9`, `f724cf1`).
- Se verificaron blobs idénticos para builder `24000bb30bfa1c88b22b7cc290130b57e7508431`, suite privada `2caed61aba34f804e8d8b1b78b04b603aa419b52`, manifest `245b7083f82dd815f3331a68ebae45045cd39b61` y snapshot base `95dad32d39decdf241400eee85484588eafb3559`.
- En scratch local con esos blobs se ejecutó `rtk node scripts/run-private-channel-status-candidate-offline.mjs`: build PASS; `node --check` PASS; tests **23/23 PASS**. Hash SHA-256 del candidato generado: `5be3877c89d84d5e87de79eb589240f34fb36e8852c7fcbf6d969fb9a0742d1a`. Las regresiones nuevas comprueban rechazo de UUID bearer sin sesión, sesión vencida, usuario inactivo, resolución de la cuenta asociada y test-send denegado antes de leer destino/enviar/registrar.
- **Límite:** valida handlers/helpers del candidato hash-pinned con fixtures; no ejecuta `default.fetch`, no integra el wrapper `worker_telegram_hotfix.js`, no consulta Supabase/Cloudflare ni prueba la instancia activa. No se modificó `worker-live/worker_hotfix.js`, secretos, DB, SQL, workflow ni producción; no se usaron red externa, Actions o servicios.
- **Reversión:** eliminar/revertir primero `f724cf1` (regresión), luego `240a5e9` (runner). La reversión del informe es separada.


## Addendum de resultados del agente QA funcional — 04/12/2026

- El agente QA fijó el snapshot `bfac5098655df4d08349ad121971c524b5d24fb3` y verificó que **82/82 Git blobs** del espejo coincidían. En ese snapshot, horario 29/29, preferencias 25/25 y canales 62/62 aprobaron. La primera ejecución del stage de logout tuvo 119/120 por una huella de `index.html` ausente; el coordinador añadió el pin exacto del HTML actual de laboratorio y volvió a ejecutar la regresión del stage en el agregado: **8/8 PASS**. También se ejecutó `rtk node scripts/test-auth-session-regression.mjs` contra blobs actuales con `fetch` stubbeado: `auth session regression contract: OK`.
- Los builders de preferencias presentaron dos límites de harness: `build-authenticated-dashboard-candidate.mjs` espera 2 anchors y el snapshot tiene 1; `build-marketing-preferences-candidate.mjs` aborta porque el endpoint ya aparece en el snapshot. No se ejecutaron sus suites dependientes ni se alteraron esos builders. Las suites que podían apuntar a preview fueron omitidas.
- Evidencia de la rama individual QA `lab/alertasapd-functional-regressions-20261204`, HEAD `b2aae8ed0b6e766f8dc03f0b04e3311d76fe0e99`. Los resultados sobre snapshot `bfac509` no se atribuyen a servicio activo.
- Consolidación actual: este agregado ejecutó sobre sus blobs actuales las suites de accesibilidad+copy (8/8), logout (8/8), contrato de sesión (PASS) y el runner de candidato privado (build/syntax +23/23). El resto de pruebas se conserva como evidencia de snapshots anteriores y no se afirma una corrida conjunta única.
- **Cero Actions/DB/preview/proveedor/red externa/deploy**. Informe individual y rollback detallado en la rama de QA; el pin agregado se revierte con commit `c902420`.
