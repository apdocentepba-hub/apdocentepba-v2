# Reconciliación del núcleo V2 — 04/12/2026

Ejecutadas las 12 transformaciones de la fuente histórica exacta con SHA-256 UTF-8 real (implementación JS contrastada con vector abc y pins existentes), funciones reales extraídas de módulos versionados, y parseo V8 de candidato completo tras retirar únicamente export default para el parser de script. Las primeras dos etapas coinciden con pins históricos existentes. Se detectó que el composer corto no produce el pin anterior de registro: salida comercial+trial 61ebbb14...; se agregaron proyección y filtro de almacenadas y se verificaron nuevos inputs explícitos sin quitar los pins anteriores. Nuevo composer offline reproducible, hash de cada etapa fijado, Node --check exigido en su ejecución futura, inventario de 45→46 claves con logout nuevo; registro/logout conservan checks de rutas. Candidato final SHA256 bdb4e87e9ca96255ced1b7cef700f3aa447d7416fd6dada6f757d339d83579e9.

- session: 2d31e7fbab08950443b4919e12a8705610b64c4dfd2b83569fcaa29ab5a43f6f
- core: bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106
- commercial: 3672d364d572b4827b64e723533058a5ace544741393f69da54f755c4a72829e
- trial: 61ebbb14ebe19c6cd96bb9eff0e8cf294d4f6b3d369bded0d0e8b119bda4a5a8
- effective_preferences: 2ce9e5f368242f844ee9e4633412345062b23d28fd9eeb7c6969dda33e37c6b5
- stored_alerts: 62023a8e2e655cff317d7b515ca2451fc04b53c24de50f42b2e29ba43ecefcfe
- registration: a12287de481165601139a2a417249060a9dc1379a0b90c8b2e656182a0116273
- logout: 2dad3ab2d9ddbc501b1f5a8d5ac6661cd2b64f6648ee190c6caae85e1b4a80ae
- email_refresh_guard: b0f5c554af3550c08adf4e0849424867dddf9db40604ec19525f6247e69f2158
- whatsapp_sweep: 7fd7dcb611aa582ceb7e4a5098d44ed65a69ecfc53ceb5f242ce2d02feadc825
- whatsapp_inbound_copy: 02dd281f8ea3d39293b532530896e3bbee092f74042a45ccc8460ccd0edcb65a
- indefinite: bdb4e87e9ca96255ced1b7cef700f3aa447d7416fd6dada6f757d339d83579e9

Alcance: seguridad de sesión y admin, plazos ABC, reservas y dedupe email, reglas comerciales y trial, preferencias efectivas y filtrado de almacenadas, redacción respuesta registro, logout, refresh confirmado email, gate sweep WA, respuesta manual WA, grant indefinido. No ejecutado todavía el composer Node ESM ni QA integrado; no afirmar compatibilidad con Worker activo (hash histórico diferente). Pendiente: adaptar QA email a filtro de almacenadas, ejecutar pruebas funcionales de candidato exacto, HMAC webhook y Telegram link wrapper/SQL, PID/herramientas, horarios y frontend, reconciliar bytes activos, smoke real autorizado. No se incorporó carrera ni pagos por defecto; no desplegar, no alterar las cuatro cuentas especiales ni enviar mensajes. Reversión: revertir este commit exclusivamente en laboratorio.
