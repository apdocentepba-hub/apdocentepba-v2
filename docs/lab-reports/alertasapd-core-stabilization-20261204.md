# AlertasAPD — estabilidad core y canales privados

Fecha: 2026-12-04  
Rama: `lab/alertasapd-core-stabilization-20261204`  
Base: `integration/apd-stabilization-offline-20261127` (`6b420267831d75f716daed0cda40ad789caa94ff`)

## Trabajo realizado
- Reparé el generador del candidato de estado de Telegram/WhatsApp. El código de integración ya exigía sesión Bearer, pero el generador sólo reconocía un bloque anterior y abortaba.
- El generador ahora migra el bloque legacy, actualiza el bloque Bearer existente para que admin consulte la cuenta solicitada y acepta la política ya actualizada. Rechaza estados desconocidos, duplicados o ambiguos.
- El candidato agrega el gate de entitlement de WhatsApp antes de consultar ofertas y enviar; si la búsqueda de suscripción falla o el plan está inactivo, falla cerrado.
- Actualicé la regresión para comprobar el baseline seguro actual y el marcador del candidato.

## Archivos modificados
- `scripts/build-private-channel-status-candidate.mjs`
- `scripts/test-private-channel-status-candidate.mjs`

## Decisiones técnicas
Mantener inmutable `worker-live/worker_hotfix.js`; las mejoras quedan en un generador de candidato aislado y sólo se admiten las tres formas de estado de autorización conocidas (legacy, Bearer actual y política final). No se usa un `user_id` del cliente como credencial.

## Pruebas y resultados
En una copia local de la rama de integración, sin red, proveedores, DB ni escrituras productivas:
- Builder del candidato: PASS.
- `node --test scripts/test-private-channel-status-candidate.mjs`: 11/11 PASS.
- `node --test scripts/test-apd-channel-entitlement-audit.mjs`: 2/2 PASS.
- `node --test scripts/test-apd-telegram-link-candidate.mjs`: 7/7 PASS.
- `node --test scripts/test-whatsapp-entitlement-candidate.mjs`: 4/4 PASS.
- `node --test scripts/test-apd-core-v2-composition.mjs`: 2/2 PASS.
- `node --test scripts/test-apd-channel-query-audit.mjs`: 2/2 PASS.
- El test de estado privado primero no pudo empezar porque faltaba el artefacto temporal; el builder falló por el anchor de autenticación obsoleto. Tras corregirlo y generar el candidato, los 11 casos pasaron.
- El código local probado coincide por Git blob SHA con los dos archivos comprometidos en esta rama. No se ejecutaron workflows hospedados.

## Errores detectados
El builder rechazaba una fuente cuyo control de sesión ya estaba endurecido y el test asumía que el baseline seguía permitiendo autenticar con `user_id`. Además, el baseline daba permiso de consulta a un admin pero seguía leyendo el estado del admin en vez de la cuenta solicitada.

## Avance verificable
70% de este bloque de canal: generador corregido, candidate construido y suite sintética 11/11 verde; quedan integración con el candidato activo, revisión externa y verificación funcional de plataformas reales. Este porcentaje no mide todo el cierre de V2.

## Tareas pendientes
- Verificar estos cambios contra el módulo Cloudflare activo exacto; no se exportó su source y el snapshot del repo es antiguo.
- Completar pruebas de recepción/envío y permisos de WhatsApp/Telegram en un entorno de ensayo controlado.
- Integrar con las ramas frontend/regresión sólo tras revisar los diffs y sin abrir PR que dispare workflows hasta controlar sus efectos.
- No certificar producción ni afirmar que el incidente de correo quedó explicado.

## Reversión
Revertir los dos commits de esta rama o eliminar la rama `lab/alertasapd-core-stabilization-20261204`. El branch de integración y producción no fueron modificados.
