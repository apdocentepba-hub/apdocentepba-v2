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
- El especialista obtuvo 9/9 checks estáticos V8 y parseo de ambos patches. El harness Node quedó integrado pero todavía no se ejecutó en el agregado exacto; no hubo navegador ni llamada live.

## Pendientes que bloquean el cierre V2

- El módulo/hash exacto del Worker activo sigue sin source exportado. Para `ayegrz@gmail.com`, correlacionar selector por cuenta y eventos de Brevo; la falta de fila no confirma intento ni entrega. Las rutas de diagnóstico email y su corrección se verificaron solo sobre el snapshot candidato, no se atribuyen al Worker desplegado.
- Montar el wrapper de mensajería en runtime/UI de staging y verificar RPC, atomicidad, RLS y permisos `service_role` en PostgreSQL 17. Las pruebas locales cubren la política del adapter sobre Worker candidato, pero no servicios reales ni configuración Meta. WhatsApp aún necesita pruebas de recepción/envío/permisos con configuración de ensayo.
- Confirmar con producto la política de email para FREE.
- Validar registro/login/logout y frontend móvil en staging real; los resultados sintéticos no lo sustituyen.
- Respaldo y recuperación: Actions run [47069651351](https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47069651351), job `production-backup`, terminó `success`. Los pasos `Export, encrypt, decrypt and prove a local PostgreSQL restore` y `Upload ONLY the verified AES256-encrypted backup (30-day retention)` figuran `success`. Artefacto `APDocentePBA-encrypted-restorable-backup`, 603,177,273 bytes, SHA-256 `a0ea7337b979dcdc6a5f2d63ff84d2ac98075f5d6486fedb9005115b09dfbe67`, vence 2027-01-02. Esto comprueba restauración local del dump cifrado y su almacenamiento temporal en GitHub; el backup cubre `public`, no Auth/Storage/Workers/KV/secrets. No se verificó restauración en un destino externo duradero. El conector no puede descargarlo (límite 512 MiB); el respaldo narrativo previo en Drive sigue intacto.
- No desplegar ni declarar V2 estable hasta cerrar esos gates.

## Archivos y reversión

El agregado contiene los archivos informados por las ramas y este reporte; no edita `worker-live/worker_hotfix.js`, `wrangler.toml` ni secretos. Revertir moviendo la rama `lab/alertasapd-v2-integration-20261204` a su SHA base; las ramas fuente no cambian.
