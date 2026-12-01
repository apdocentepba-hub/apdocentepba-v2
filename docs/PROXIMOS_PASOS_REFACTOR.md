# Próximos pasos del refactor

## Lo que ya quedó encaminado
- El backend ya está dentro del repo en `worker.js`.
- El repo ya tiene un `wrangler.toml` base.
- El trabajo se está haciendo en una rama separada para no tocar producción.

## Orden sugerido
1. Confirmar variables y bindings en Cloudflare.
2. Confirmar tablas y estructura actual en Supabase.
3. Recién después empezar a modularizar `worker.js` sin cambiar endpoints.
4. Probar todo en staging antes de producción.

## Regla principal
No romper estas rutas ya usadas por frontend:
- `/api/login`
- `/api/register`
- `/api/google-auth`
- `/api/mi-plan`
- `/api/guardar-preferencias`
- `/api/mis-alertas`

## Qué conviene modularizar primero
- auth
- planes
- preferencias
- supabase helpers
- historico
- provincia
- admin
- notificaciones


## Punto de control de continuidad — 2026-12-01 (solo auditoría; no despliegue)

**Alcance inalterado:** desarrollar únicamente el manifiesto y las guías ya existentes de AlertasAPD v2. No retomar v3 ni añadir funciones externas al alcance aprobado. No fusionar ni publicar sin pruebas de regresión y autorización.

**Referencia inmutable del estado inicial:** `main` en `162aa5d262db345e206ca5dbfb71654119ecf110`. Esta rama de auditoría parte exactamente de ese commit. No hay modificaciones de código de aplicación ni de Worker en este punto de control.

### Resultado verificable del inventario

- Modelo comercial vigente documentado: dos opciones públicas, `FREE` y `COMPLETO` por ARS 2.000/30 días; `TRIAL_14D` es período de prueba, no tercer producto. Respetar contratos anteriores y no eliminar datos por vencimiento. Referencia: `docs/APD_CONSOLIDACION_COMERCIAL_20261125.md`.
- Filtro de alertas compatible con la carga horaria: existe en `apd_comparador_panel.mjs`, `app_v2.js` y la grilla de `scripts/apd-mi-jornada-ui.mjs`. Es necesario validar el comportamiento real con sesión y las ofertas verificables.
- Candidato pendiente de carrera docente: PR #330, rama `feat/career-account-persistence-20261124`, head `58f95e7a18805f77dc2a677cc6bb853715b24cd1`. PR abierto, draft, no mergeable. Contiene 112 commits y 51 archivos alterados desde su antigua base `9cadc45e4f9aadd91bb3c5b573df810d988c2e67`.
- Divergencia comprobada: `main` tiene 69 commits posteriores a la base común del PR #330, y el PR tiene 112 propios. No trasladar directamente `index.html`, `apd_comparador_panel.mjs`, `scripts/apd-insigne-planner-entitlement.mjs` ni otros archivos compartidos sin comparar ambas versiones y ejecutar regresiones.
- Inspección automatizada estática del código fuente del head #330: 11/11 controles de presencia de contratos (autenticación, segunda comprobación de identidad, CAS, validación de payload, permisos `COMPLETO`/`TRIAL_14D`, derechos heredados, aislamiento de la UI). **Esto no equivale a ejecutar sus tests Node, PostgreSQL, Chromium, CI ni producción.**

### Próximo cierre exigible antes de implementar o fusionar

1. Comparar el diff de PR #330 con `main` y separar los componentes de carrera de cambios superpuestos sobre pagos, frontend y diario de postulaciones.
2. Preservar expresamente la política comercial de finales de noviembre; no reintroducir Insigne como plan comercial nuevo (sí mantener comprobación de derechos adquiridos).
3. Ejecutar pruebas Node de contrato y navegador Chromium con perfiles/cuentas ficticias; luego ensayar GET/PUT/CAS y aislamiento en PostgreSQL descartable y Worker staged a 0% de tráfico.
4. Confirmar la reversión: mismas rutas productivas, datos de horarios y domicilios sin pérdida, Worker programado sin cambios, catálogo `FREE`/`COMPLETO` y admisión comercial bajo control.
5. Mantener el PR en borrador y solicitar aprobación antes de modificar producción, integrar o alterar pagos.

**Estado:** inventario y control estático verificados; integración funcional y regresiones reales pendientes. Este punto de control es documentación operativa únicamente.
