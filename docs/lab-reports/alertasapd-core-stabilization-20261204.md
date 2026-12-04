# AlertasAPD — estabilidad core y canales privados

Fecha: 2026-12-04  
Rama: `lab/alertasapd-core-stabilization-20261204`  
Base: `integration/apd-stabilization-offline-20261127` (`6b420267831d75f716daed0cda40ad789caa94ff`)

## Trabajo realizado
- Reparé el generador del candidato de estado Telegram/WhatsApp. El código base ya exigía sesión Bearer, pero el builder sólo reconocía un bloque anterior y abortaba; ahora reconoce y eleva el bloque existente a sesión propia/admin sin usar `user_id` como credencial.
- El builder convierte los nueve accesos de perfil/listados que aceptaban `body.user_id` o `?user_id=` en accesos con sesión validada y rechaza IDs distintos de la cuenta autenticada.
- El candidato exige sesión y rol admin para `/api/whatsapp/test-send`, enmascara el destino de respuesta y no devuelve el payload crudo de Meta.
- El candidato exige una suscripción activa antes del sweep WhatsApp; si la consulta falla, no envía.
- El webhook WhatsApp verifica `X-Hub-Signature-256` con HMAC-SHA256, falla cerrado si falta `WHATSAPP_APP_SECRET`, elimina el token de verificación por defecto y deja de imprimir tokens en logs.

## Archivos modificados
- `scripts/build-private-channel-status-candidate.mjs`
- `scripts/test-private-channel-status-candidate.mjs`

## Decisiones técnicas
Mantener inmutable `worker-live/worker_hotfix.js`; los cambios viven en un builder de candidato hash-pinned. Se rechazan estados inesperados/ambiguos. El token de app de Meta queda como un binding requerido pero no configurado por esta rama. No se ejecutó la migración SQL de Telegram ni se desplegó código.

## Pruebas y resultados
En una copia local del snapshot de integración, sin red, proveedor, DB, Actions ni escrituras productivas:
- Builder del candidato: PASS.
- `node --test scripts/test-private-channel-status-candidate.mjs`: **17/17 PASS**. Incluye sesión/Bearer, aislamiento own/admin, ID cliente rechazado, test-send anónimo/usuario rechazado, gate de suscripción, webhook HMAC válido y alterado, configuración faltante y token de verificación sin fallback.
- Otras suites offline: channel entitlement 2/2; Telegram link helper 7/7; WhatsApp entitlement 4/4; core composition 2/2; channel query audit 2/2.
- Falla inicial identificada: el builder de canal no reconocía el control de sesión ya endurecido y la prueba de test-send fallaba por falta del fixture generado. Corregido; las 17 pruebas posteriores pasan.
- El snapshot del repositorio no coincide con el módulo Cloudflare atestado. Estas pruebas no certifican el Worker activo ni la entrega real.

## Errores detectados
Además del builder obsoleto: el test-send aceptaba destinatario/usuario sin autenticación; el helper perfil/listado confiaba en identidad provista por cliente; el handler WhatsApp no autenticaba la firma del webhook y usaba un token literal si no estaba configurado; se devolvía información cruda del proveedor. Se bloquearon esos caminos en el candidato.

## Avance verificable
80% de este bloque de hardening: gates y regresiones sintéticas comprometidos; faltan integración con la fuente activa, nueva prueba de build en CI sin costo, y validar configuración real de los bindings. No mide la finalización global de V2.

## Tareas pendientes
- Comparar e integrar con el módulo Cloudflare activo exacto; la rama no exportó ese source y el snapshot del repo es antiguo.
- Incorporar el protocolo de vínculo Telegram de un solo uso (challenge opaco, digest, expiración, consumo atómico y frontend).
- Probar el webhook WhatsApp con eventos sintéticos end-to-end y completar recepción/envío con destinatarios de ensayo autorizados.
- Revisar el resto de hallazgos de seguridad del informe especializado; no afirmar causa de correo ni estabilidad completa.
- No crear PR/workflow ni desplegar hasta controlar sus efectos; no cambió producción.

## Reversión
Revertir los commits de esta rama en orden inverso o eliminar `lab/alertasapd-core-stabilization-20261204`. La rama de integración y producción permanecen intactas.
