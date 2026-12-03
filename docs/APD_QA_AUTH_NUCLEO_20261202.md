# APD v2 — QA y corrección de autenticación (02/12/2026, Argentina)

## Evidencia
- Producción aprobada: 8dd0369a-b6bc-4924-952c-d82ceeb05af1, SHA-256 a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85.
- Reproducción con base ficticia: Actions 47006225383, 10/12 subpruebas aprobadas. El registro devolvía password_hash y aceptaba 123456.
- Candidato offline: scripts/build-v2-auth-hardening-candidate.mjs. Exacta identidad del código base y anclajes únicos obligatorios; solo modifica registro y cambio de contraseña. Lista permitida de campos de respuesta, error de registro genérico, política de 15–128 caracteres. No altera login, sesiones ni suscripciones.
- Actions 47006749676 (job 143913821323), commit 63aa7942773a31c3e0d52eebd05ac83e539688fc: 16/16 subpruebas aprobadas (17 incluyendo suite padre). SHA-256 candidato 6beef5dff9fbcda5769b2c533431d1780381b796492028540b396e36e04c231a. Sin credenciales en el proceso de prueba, namespace sin red, base simulada, dos llamadas externas interceptadas, cero rutas de fixture no soportadas. Fuente temporal eliminada.
- Se corrigió un error de sintaxis de la suite previo a la ejecución aprobada.

## Pendiente y condiciones de aceptación
- Política de longitud es una mejora mínima, no un detector exhaustivo de contraseñas comprometidas. Mantener ingreso de cuentas antiguas; migración de hash y contraseña antigua probadas con fixture, no usuarios reales.
- Alinear mensajes, límites y manejo de errores del frontend (app_v2.js, account_profile_patch.js). Evaluar consistencia de espacios y Unicode sin romper cuentas anteriores.
- Revisar otros contratos del Worker sobre candidato y preservar integridad, binds y crons; obtener respaldo privado recuperable y plan de rollback. No exportar fuente del Worker ni secretos al repo público.
- Prueba de preproducción autorizada con datos aislados; no activar en producción sin autorización. No usar cuentas reales en este ensayo.
- Registro real, recuperación y cierre de sesión, consentimiento/verificación de correo, persistencia de preferencias, vigencia de ofertas y entrega de alertas siguen pendientes. 

## Ampliación de QA de frontend y regresiones
- Commit ensayado dab7ae6fcdb729415df07b4065fef16b46f6db99; Actions 47007627670, job 143916900698, SUCCESS.
- Backend: 16/16 subpruebas (17 incluyendo padre), candidato SHA-256 sin cambios 6beef5dff9fbcda5769b2c533431d1780381b796492028540b396e36e04c231a.
- Frontend: 16/16 pruebas con DOM y HTTP sintéticos, registro y cambio de clave en límites 14/15/128/129, Unicode, confirmación de clave y revisiones de caché. Revisión 20261202-auth-policy.
- Contrato de sesión frontend y cuatro contratos existentes del candidato: aislamiento cron, observabilidad, deduplicación manual e identidad de ofertas: PASS.
- Se conservó el tratamiento histórico de espacios en formularios; no se cambió el ingreso ni se introdujo normalización nueva. Revisar consistencia de espacios para futuras mejoras, sin invalidar claves existentes.
- El código probado no se ha fusionado ni desplegado. No se usó Mi PC ni Nexo. Próximos requisitos: respaldo privado restaurable, preparación de despliegue con reversión y aprobación; QA real con cuenta autorizada.
