# Release APD V2 — gate de canales (2026-12-05)
Estado: BLOQUEADO, sin cambios de tráfico ni mensajes reales.
## Evidencia verificable
- PostgreSQL 17.6 aislado: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47499335088 — migraciones, permisos, CAS y reserva concurrente PASS. No aplicadas en producción.
- 120 pruebas Node aprobadas: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47472023772
- Preflight read-only: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47501218574 — 29 bindings, cuatro cron exactos, fuente activa sin cambios. La comparación previa tenía una expresión incompleta; corregida sin alterar cron.
- Versión activa: 8dd0369a-b6bc-4924-952c-d82ceeb05af1, SHA256 a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85.
- Candidato compatible SHA256 f031a17fb4f4bfb0a56511f85326878a560877489afe756d574749fd60e3545e; estricto 9ef570677a8556d06d16bbe4c79e11d8d87428b48bbd348da1da595459c9e3aa.
- Config staging propuesta SHA256 e662fa4a607e490f089eb96d9c5313a1d0c2f1253e3bbf23001512c210b4518f, no aprobada para subir.
## Bloqueo real
No existe el binding WHATSAPP_APP_SECRET en la versión activa. Los secretos Actions WHATSAPP_APP_SECRET y META_APP_SECRET tampoco están disponibles en el workflow revisado. No se leyó ni reveló ningún valor.
El código nuevo exige validar X-Hub-Signature-256 con el secreto real de la aplicación de Meta. No usar el token de acceso, el verify token ni un valor inventado; no desactivar la validación.
## Reanudación segura
1. El propietario obtiene el App Secret de la aplicación correcta en Meta for Developers > App settings > Basic. Guardarlo como secreto Actions WHATSAPP_APP_SECRET, nunca como archivo, texto del chat o variable pública. Repo > Settings > Secrets and variables > Actions > New repository secret. No rotar ni regenerar el secreto existente por defecto.
2. Repetir preflight. Preparar workflow manual aprobado para upload de versión sin tráfico, agregando el secreto con mecanismo oficial, comprobando hash, tipos de bindings y cron sin mostrar valores; no invocar wrangler secret put normal, que promueve inmediatamente una versión. No ejecutar deploy directo ni saltar ambiente de aprobación.
3. Antes de QA autenticada: migraciones aditivas autorizadas, comprobación de permisos y recuentos, acceso privado de preview; validar usuario de prueba real y revertibilidad. Mantener Telegram automático y campanitas apagados hasta validar. No aplicar los cuatro grants definitivos hasta que la versión compatible esté activa y verificada.
4. Si falta el secreto o la fuente/bindings cambian, parar. No considerar preflight exitoso como autorización para producción.
Referencias: https://developers.facebook.com/docs/graph-api/webhooks/getting-started/ y https://developers.cloudflare.com/workers/configuration/secrets/
