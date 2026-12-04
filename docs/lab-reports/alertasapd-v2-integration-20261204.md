# AlertasAPD V2 — integración de laboratorio (2026-12-04)

## Alcance

Rama agregadora descartable basada en `integration/apd-stabilization-offline-20261127`, base `6b420267831d75f716daed0cda40ad789caa94ff`. Conserva los cambios en ramas lab; no modifica integración, main, producción, servicios ni secretos. No PR ni Actions hospedadas.

## Ramas e informes

- Frontend: `lab/alertasapd-frontend-hardening-20261204`, HEAD `84ca68680e76f1f30bcd1f49a9c75026a840294c`, 8 commits/0 detrás. Corrige flujos de registro, login, logout y nombres visibles Gratis/Completo; verificación estática confirma que el comparador se importa desde `index.html`, hay cache bust y los labels aparecen en resumen y panel. `app_v2.js` parsea. Sin pruebas de navegador o mobile.
- QA/regresiones: `lab/alertasapd-functional-regressions-20261204`, HEAD `17eeed96f8609434e65ea7ecee540be0bdafb5ba`, 12 commits/0 detrás. Agrega timezone UTC→ART y matriz email. Suites ejecutadas en snapshot local temporal: **7/7 PASS**. El test de extracción de funciones fue corregido; no Actions hosted. Caracteriza el helper del snapshot, no define la política comercial de email para FREE ni prueba el Worker activo.
- Canales/registro: `lab/alertasapd-core-stabilization-20261204`, HEAD `c897f2a30988a4accacf225f6f5948258df9cd21`, 19 commits/0 detrás. Gates por sesión para perfil/listados, test-send WhatsApp admin-only, HMAC y gate de suscripción, sin secreto default ni respuesta cruda Meta. Suite de canal **17/17 PASS**; suites offline relacionadas **17/17 PASS**. El builder comercial ahora compone Core V2→acceso comercial→trial y fija hashes de redacción/logout. QA sintética de cuenta, registro, login y revocación **16/16 PASS**, incluye TRIAL_14D. Sin llamadas externas ni escrituras productivas.
- Telegram: `lab/alertasapd-telegram-secure-link-20261204`, HEAD `b9767bb0529c572710525a2ff51fa7fb7b1e37f0`, 8 commits/0 detrás. Link aleatorio y de un uso, solo digest, 5 minutos y webhook autenticado; suite **14/14 PASS**. No conectado a Worker/UI; SQL/RLS/service_role requiere validación en PostgreSQL.
- Auditoría: `lab/alertasapd-security-review-20261204`; 10/10 áreas del snapshot revisadas. Los hallazgos no se atribuyen al módulo Cloudflare activo porque los hashes no coinciden.

## Verificaciones locales del coordinador

- Email/timezone: 7/7 PASS.
- Canal privado: 17/17 PASS.
- Suites offline complementarias de entitlement, Telegram helper, WhatsApp, core composition y consulta: 17/17 PASS.
- Telegram secure link combinado: 14/14 PASS.
- Account runtime con trial comercial, registro redacted y logout: 16/16 PASS; `externalNetwork=false`, `productionWrites=0`, `scheduledInvoked=false`.
- Composición del Worker histórico: `apd-worker-composition --snapshot-only` PASS en 3 etapas, source SHA `335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c`, candidato `18e7c44e9f8cf03d0775fc59fd74c26a253063499ea82dc291cc16120665be18`. El reporte señala que ese snapshot no contiene rutas de schedule/diary actuales; no es candidato de despliegue ni el Worker activo.
- El primer QA de cuenta sin etapa comercial falló 1/16 porque creaba `TRIAL_7D`; quedó resuelto en el candidate builder por la composición exacta `stageCommercialAccess → stageTrialHelpers`, que produce el flujo comercial esperado para altas nuevas. No se modificó la política de historial legado.
- Push-run lookup para los commits lab consultados: cero workflows hosted. No se iniciaron Actions pagas.

## Pendientes que bloquean V2

- El Worker activo exacto sigue sin source exportado; correlacionar selector y eventos de Brevo para la cuenta `ayegrz@gmail.com`. Los logs agregados no prueban intento ni entrega por cuenta.
- Integrar el enlace Telegram en runtime/UI y validar RPC, RLS y permisos `service_role` en staging. WhatsApp necesita prueba con configuración Meta de ensayo para recepción, envío y permisos.
- Confirmar política de email para FREE conforme al contrato vigente.
- Ejecutar una revisión mobile real y validar signup/login/logout con una cuenta de ensayo en staging; las pruebas sintéticas no equivalen a esas rutas reales.
- Custodia y recuperación externa del backup: descarga del artefacto de 603,177,273 bytes superó el límite del conector de 512 MiB; el backup anterior de Drive se conserva.
- No desplegar ni declarar V2 estable hasta confirmar Worker/servicios reales y cerrar estos gates.

## Archivos y reversión

El agregado incorpora los archivos de las ramas citadas, sin editar `worker-live/worker_hotfix.js`, `wrangler.toml` ni secretos. Para revertirlo, regresar la rama `lab/alertasapd-v2-integration-20261204` al SHA base; las ramas fuente siguen intactas.
