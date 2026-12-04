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


## Integración de registro, planes y logout — 2026-12-04

- Corregí la composición offline: el builder ahora aplica Core V2, acceso comercial y helper de trial en el orden exacto, antes de que QA agregue redacción de respuesta de registro y logout.
- Añadí hashes aprobados para el snapshot compuesto exacto: input de redacción `086fe9e51fe94c4105eec49b5ec0616aa98d252e7c36f7899c20110d5849bb2e`; input de logout luego de redacción `e38fa8cac2141f385b89989aefdf31b1b2d6237c1b971937d17d665cda7da250`. Se conserva el hash activo previamente aprobado; no se admite el Core V2 sin etapas comerciales, que daba trial legado TRIAL_7D.
- En snapshot local con los módulos de calendario/carrera exactos copiados sólo para completar el workspace de ensayo, el builder de candidato comercial corrió y la QA de cuenta sintética dio **16/16 PASS**: aislamiento, registro sin hash/password en respuesta, TRIAL_14D o FREE verificado, login, contraseña incorrecta y revocación selectiva de sesión. externalNetwork=false; productionWrites=0; scheduledInvoked=false. El primer intento sin etapa comercial pasó 15/16 y detectó TRIAL_7D; corregido por composición correcta.
- La composición general offline del Worker pasó: source SHA `335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c`, salida `18e7c44e9f8cf03d0775fc59fd74c26a253063499ea82dc291cc16120665be18`; faltan rutas de schedule/diary en este snapshot y no se declara candidata desplegable.
- No se modificó `worker-live/worker_hotfix.js`, binding, BD ni producción. La fuente local es snapshot histórico, no Worker Cloudflare activo.

Tareas pendientes: ejecutar todos los runners en checkout de rama completo sin Actions pagas; validar este protocolo con la fuente activa autorizada y staging, probar SQL/RLS y seguir sin desplegar. Avance del bloque de canales+cuentas: 90% (builder/composición, pruebas sintéticas y hardening comprometidos; fuente activa, staging, PostgreSQL y pruebas reales pendientes). Reversión: revertir los commits de la integración o volver la rama a su HEAD previo `4e20e6cfa99fc42312e9440396835011c299e2f8`.
