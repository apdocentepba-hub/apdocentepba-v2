# AlertasAPD — composición offline del candidato de canales

- **Fecha:** 2026-12-04 (America/Argentina/Buenos_Aires)
- **Rama propia:** `lab/alertasapd-channel-candidate-offline-20261204`
- **Base:** `lab/alertasapd-v2-integration-20261204`
- **HEAD base verificado al iniciar:** `a88404668d41abb7ecf1563a39eafefc9dbde78f`
- **Alcance:** auditar `build-private-channel-status-candidate.mjs` y su cobertura de test-send, HMAC WhatsApp, verify token y sesiones; agregar orquestación/regresión local con fixtures. No tocar `worker-live/worker_hotfix.js`, Workers/DB/config live, secretos, SQL ni Actions.

## Evidencia y hashes

- `worker-live/manifest.json` declara SHA-256 del módulo base `worker_hotfix.js`: `335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c`. El builder compara el hash del archivo con este manifest y aborta ante deriva.
- Blob Git del builder revisado: `24000bb30bfa1c88b22b7cc290130b57e7508431`.
- Blob Git del test existente: `2caed61aba34f804e8d8b1b78b04b603aa419b52`.
- El builder produce `tmp/apd-private-channel-status-candidate/worker_hotfix.mjs`; su hash de salida no se calculó porque el runner no se ejecutó en este entorno.

## Cobertura verificada por inspección

El test existente comprueba:

- Test-send: rechaza sin sesión/no-admin antes de acceder al usuario o proveedor; para admin, enmascara destino y omite `provider_response`.
- WhatsApp: la ruta invoca la verificación de firma; el helper HMAC valida cuerpo firmado, rechaza tampering y falla cerrado sin secreto.
- GET de verificación: falta de `WHATSAPP_VERIFY_TOKEN` da 503; token configurado admite challenge.
- Resolución/identidad de estado y APIs de perfil: stubs que aceptan o niegan sesión, mismatch de usuario y acceso admin.
- Bundle base no alterado y presencia de guards/marcador en el candidato.

La cobertura previa de sesión era parcial: los harnesses de status y test-send reemplazaban `getSessionUserByBearer` por mocks de rol. No verificaban la lógica real del helper ni el caso UUID sin sesión.

## Cambios en esta rama

1. Añadí `scripts/test-private-channel-status-session-resolution.mjs`: cinco regresiones offline sobre el resolver real extraído del candidato: UUID sin sesión, sesión vencida, usuario inactivo, sesión válida y rechazo de UUID en test-send antes de leer al usuario/enviar/loguear.
2. Añadí `scripts/run-private-channel-status-candidate-offline.mjs`: ejecuta en orden builder hash-pinned, `node --check` al bundle generado y suite existente + regresiones nuevas. Rechaza llamadas `fetch()` en builder/tests y pasa al proceso hijo solo variables de entorno del sistema necesarias para ejecutar Node en Windows.
3. Este informe.

## Límites y bloqueo preciso

- El candidato es un bundle transformado de `worker-live/worker_hotfix.js`; **no es una composición runtime con `worker_telegram_hotfix.js`** ni demuestra que ese wrapper legado esté endurecido.
- Incluso con el runner, los tests extraen handlers y helpers con VM; no ejercitan el `default.fetch` del Worker completo ni una integración HTTP/Supabase. HMAC/verify-token usan criptografía real local y fixtures; acceso a sesión/usuario se simula en `supabaseSelect`.
- Por tanto esto acredita guards de handlers/helpers sobre el bundle generado, no routing/deploy ni autenticación frente a servicio real. Para ampliar a prueba del Worker completo falta un harness del export default que inyecte fixtures de Supabase y garantice fallo cerrado de todo acceso de red; ninguna ruta live es necesaria.
- No pude correr el runner: el directorio de trabajo de esta sesión no es checkout Git (comando local `rtk git status --short --branch` respondió “Not a git repository”). El repositorio se examinó por API de lectura/escritura y no hay runner remoto permitido. **No se declara PASS** para build, syntax check ni suite.

## Resultados y avance

- Inspección: 4/4 áreas pedidas (test-send, HMAC, verify token, sesión) revisadas.
- Tests existentes: 15 declaraciones estáticas generan 18 casos al expandir el loop de Telegram/WhatsApp; inspeccionadas, no ejecutadas.
- Regresiones nuevas: 5 definidas; no ejecutadas.
- Candidato build/syntax + suite completa: 0 ejecuciones en checkout exacto; estado **pendiente**.
- No hubo acceso a datos/secretos/servicios; no hubo red externa, envíos, SQL, deploy ni Actions.

## Archivos y commits

- Archivos añadidos: `scripts/test-private-channel-status-session-resolution.mjs`, `scripts/run-private-channel-status-candidate-offline.mjs`, este informe.
- No se modificó la rama integradora ni el Worker snapshot.
- Se creó una rama propia desde `a88404668d41abb7ecf1563a39eafefc9dbde78f`.

## Pendientes

1. Ejecutar `node scripts/run-private-channel-status-candidate-offline.mjs` desde el checkout de esta rama y registrar hashes reales del candidato y resumen exacto de tests.
2. Añadir, si se requiere cobertura end-to-end, una prueba de `default.fetch` con `fetch` completamente interceptado y fixtures, sin lectura externa; incluir resolución de sesión real y ruta HTTP.
3. Mantener separado el candidato del wrapper Telegram legado hasta que exista composición/importación explícita y sus rutas sensibles estén cubiertas.

## Reversión

Eliminar los tres archivos añadidos en esta rama. No hay migraciones, cambios live ni efectos externos que revertir.
