# AlertasAPD V2 — integración de laboratorio (2026-12-04)

## Alcance

Rama agregadora de laboratorio basada en `integration/apd-stabilization-offline-20261127` (`6b420267831d75f716daed0cda40ad789caa94ff`). Consolida cuatro trabajos especializados y el informe de auditoría de seguridad. No modifica `integration`, `main`, servicios ni producción. Sin PR ni ejecución hospedada de Actions.

## Ramas y evidencia

- Frontend: `lab/alertasapd-frontend-hardening-20261204`, HEAD `03d2de38d6d555e35b3c83786e5a9c5b176e5438`, 6 commits sobre base, 0 detrás. Ajusta registro/login/logout y labels Gratis/Completo, conserva códigos heredados; parseo y checks estáticos reportados PASS. Sin pruebas funcionales. El comparador cambia textos, pero su inclusión en el bundle no está confirmada.
- Regresiones: `lab/alertasapd-functional-regressions-20261204`, HEAD `1af7ea4d068caafd7c01718343bef86450957351`, 11 commits, 0 detrás. Añade casos de horario UTC→ART y entitlement email por FREE/COMPLETO/TRIAL y workflow offline. Las suites timezone y entitlement corrieron localmente en snapshot temporal: **7/7 PASS**. No certifican el Worker activo; no se ejecutaron Actions. La política de permiso de email para FREE queda sin aprobación.
- Canales: `lab/alertasapd-core-stabilization-20261204`, HEAD `4e20e6cfa99fc42312e9440396835011c299e2f8`, 15 commits, 0 detrás. El candidato endurece sesión validada en perfil/listados, test-send WhatsApp admin-only, enmascara respuesta Meta, exige entitlement y HMAC, y quita token de verificación por defecto. Builder PASS y suite propia 17/17; sin pruebas reales.
- Telegram: `lab/alertasapd-telegram-secure-link-20261204`, HEAD `b9767bb0529c572710525a2ff51fa7fb7b1e37f0`, 8 commits, 0 detrás. Adaptador de enlace aleatorio de un uso/5 min, digest, webhook autenticado, sin UUID legacy; suite combinada 14/14 PASS. No se monta en Worker/UI ni se verifica SQL/RLS/service_role en PostgreSQL.
- Seguridad: `lab/alertasapd-security-review-20261204`; informe revisa 10 áreas del snapshot. Hallazgos documentados, sin atribuirlos al Worker activo por diferencia de hash.

Los diffs son disjuntos por archivo entre las cuatro ramas; el agregado conserva el workflow modificado sólo en la rama de regresiones. Los informes de cada agente detallan archivos, decisiones, pruebas, errores, avance y reversión.

## Verificación adicional del coordinador

En el snapshot local fijado por el manifiesto, composición Core V2 produjo SHA `bb499ed7593c0d5450d06d65da043a624b0b11d79158ecd1a64566c9123ae106`. La prueba sintética de registro/login/logout pasó 15/16 escenarios: el alta generó `TRIAL_7D`, fallando la expectativa de trial comercial actual. El código de prueba comercial ya existente transforma ese helper en `TRIAL_14D`, pero no fue posible componer esa etapa en este snapshot incompleto porque faltan `scripts/apd-commercial-policy.mjs` y `scripts/apd-account-schedule-core.mjs`. No se cambió la política ni se editó ese runtime incompleto. Esto queda como fallo de composición/fixture pendiente de reproducir en checkout completo; no es evidencia del Worker activo. El QA sintético no hizo escrituras productivas ni llamadas externas.

## Pendientes que bloquean el cierre V2

- Confirmar hash/source exactos del Worker activo y ejecutar el selector de correo sobre esa versión; resolver la exclusión de `ayegrz@gmail.com` con eventos de proveedor. Los registros agregados no confirman el intento por cuenta.
- Integrar y verificar Telegram en runtime, frontend y PostgreSQL de staging; validar con la cuenta de ensayo autorizada. WhatsApp requiere webhook/config Meta de ensayo y pruebas reales de recepción/envío/permisos.
- Ejecutar suites agregadas offline en checkout completo; no disparar Actions hasta confirmar que no generan costo.
- Resolver el fixture del trial `TRIAL_7D` y la política de email para FREE con contrato vigente, sin conceder permisos por inferencia.
- Verificar acceso externo y recuperación del respaldo. La descarga del artefacto de 603,177,273 bytes excede el tope del conector (512 MiB); el backup anterior en Drive permanece intacto.
- Pruebas reales de registro/inicio/cierre de sesión, correo y canales siguen pendientes por falta de entorno de staging; no se enviaron mensajes reales.
- No desplegar ni declarar V2 estable/completa hasta cerrar los puntos anteriores y revisar el resultado integrado.

## Archivos incorporados

Este commit agrega/modifica sólo los archivos contenidos en las ramas citadas y este informe. No edita `worker-live/worker_hotfix.js`, `wrangler.toml` ni secretos.

## Reversión

Rama descartable: revertir el commit agregador o mover únicamente `lab/alertasapd-v2-integration-20261204` al SHA base indicado. Las cuatro ramas fuente permanecen independientes.
