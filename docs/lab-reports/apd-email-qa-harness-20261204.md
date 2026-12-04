# AlertasAPD — corrección del harness de QA de correo
Fecha: 2026-12-04

## Trabajo realizado
Se agregó `apdFilterStoredCommercialV1` a la lista de helpers extraídos en `scripts/apd-core-email-runtime-qa.mjs`. El run existente 47241674760 mostró que ese helper faltaba en el VM: 9 de 10 casos fallaron con `ReferenceError: apdFilterStoredCommercialV1`, mientras el caso de usuario/plan inactivo pasó. El run anterior 47236950578 había fallado antes de registrar el identificador faltante.

El mismo run GET-only confirmó a las 22:15 ART del 03/12 que el Worker activo seguía en la versión `8dd0369a-b6bc-4924-952c-d82ceeb05af1`, módulo `worker-diary-candidate.js`, SHA-256 `a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85`, 100% de tráfico, 29 bindings y cuatro cron. No exportó el módulo. Esto es posterior al slot de las 22:00 pero anterior al de las 06:00.

## Archivos modificados
- `scripts/apd-core-email-runtime-qa.mjs`: se agregó únicamente el helper guard que faltaba a la extracción aislada.

## Decisión técnica
El sweep activo derivado llama a `apdFilterStoredCommercialV1`; la VM sintética debe extraerlo con los demás helpers top-level para probar las decisiones posteriores. Esto corrige el bloqueo conocido del arnés, no cambia el Worker ni modifica el comportamiento de producción.

## Pruebas y resultados
- Antes del cambio: run 47241674760, 9/10 escenarios detenidos por el helper faltante; 1/10 pasó.
- Después del cambio: **sin ejecutar**. No se lanzó workflow ni prueba nueva para respetar el límite de gastos adicionales.
- No se realizaron escrituras de producción, llamadas a proveedores ni despliegues.

## Errores detectados
El harness omitía una función necesaria del módulo inspeccionado. La falla de ese harness no demostraba una falla del motor de correo real.

## Avance verificable
50%: el helper faltante está identificado y agregado en el candidato de laboratorio; falta ejecutar el harness sintético y revisar cualquier dependencia siguiente que reporte.

## Pendiente
- Verificar los diez escenarios con el harness corregido en entorno aislado y sin acceso de escritura a producción.
- Correlacionar historial de versión Cloudflare en el slot de las 06:00 con eventos Brevo de la cuenta afectada.
- No desplegar ni reintentar correos desde esta rama.

## Reversión
Eliminar la rama `lab/apd-email-qa-harness-deps-20261204` o revertir sus commits en esa misma rama; la rama base de integración y producción permanecen sin cambios.
