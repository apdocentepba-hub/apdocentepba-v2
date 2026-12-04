# Auditoría UI AlertasAPD — preferencias, alertas, accesibilidad y móvil

- **Fecha:** 2026-12-04
- **Rama de revisión:** `lab/alertasapd-ui-a11y-audit-20261204`
- **Base auditada:** `lab/alertasapd-v2-integration-20261204` — HEAD indicado `bfac5098655df4d08349ad121971c524b5d24fb3`
- **Head de cambios antes del informe:** `d60c1864c222220f7c21dc0573fafe7791381c7e`

## Trabajo realizado

Revisé estáticamente el flujo de Preferencias/carga horaria, el interruptor de compatibilidad de alertas, los estados vacíos y de plan no verificado, las etiquetas de planes y aliases heredados, y las reglas responsive/accessibles relacionadas.

La carga horaria ya se inserta como un único editor en la tarjeta “Editar preferencias reales”, dentro de Preferencias y antes del formulario. El parche de bootstrap crea la tarjeta si falta y recoloca el nodo existente; la operación es idempotente. No toqué esa implementación.

El filtro horario usa un botón nativo con `role="switch"`, nombre accesible y `aria-checked`; se habilita cuando hay una jornada y requiere plan verificado/vigente. El texto “Alertas APD activas” es un checkbox separado de Preferencias. El icono de campana y `#alertas-badge` son presentación/contador, no el control de alternancia.

Los errores de consulta ya se anuncian con `role="alert"`; el cero de resultados tras filtrar usa `role="status"`; la expiración del plan también tiene estado anunciado. Encontré que el cero de resultados normales no llevaba región viva. Añadí `role="status"` al estado “No hay alertas compatibles todavía”.

La tarjeta de plan presenta “Gratis”, “Completo” y “Prueba de Completo”; las suscripciones históricas Insigne/Signature se normalizan a “Completo (acceso heredado)” para presentación. El plan fallback se rotula “Plan sin verificar”; el gate del editor y filtro no concede acceso si el snapshot autenticado no se verifica. El acceso de Gratis al planificador sigue pendiente de la decisión APD-003 documentada por el agregado.

En móvil, las flechas del carrusel medían 38×38 px y los puntos de navegación 10×10 px (22 px de ancho para el activo), por debajo de un área táctil cómoda. Actualicé solo el layout responsive: el botón completo mide 44×44 px y el punto visual se conserva dentro de un pseudo-elemento. Añadí un contorno de foco de teclado de 3 px. El layout estático apila las tarjetas a una columna bajo 768 px y deja que los puntos se distribuyan con flex-wrap; esto no reemplaza una inspección visual real.

## Archivos

- `app_v2.js`: añade anuncio de estado al resultado normal vacío.
- `mobile_optimizations.css`: amplía el área de toque de flechas/puntos y el foco visible en móvil.
- `scripts/test-apd-alert-empty-state-accessibility.mjs`: regresión estática de estados y tamaños de controles.
- `docs/lab-reports/alertasapd-ui-a11y-audit-20261204.md`: este informe.

No cambié `index.html`, el módulo comparador ni los parches compartidos de Preferencias/horario. La comparación base→head de implementación mostró únicamente los tres archivos de producto/regresión anteriores.

## Decisiones técnicas

- La corrección del estado vacío usa el rol `status`, apropiado para un resultado exitoso sin alertas; se mantiene `alert` para el fallo de consulta.
- El control de compatibilidad continúa separado del checkbox que activa/desactiva alertas; no convertí la campana/contador en un nuevo control.
- En móvil, los puntos conservan la forma compacta visible con `::before`, mientras cada botón recibe un objetivo de 44×44 px y sigue usando su `aria-label`/estado actual.
- No alteré permisos, reglas de acceso, selección de horarios, API ni criterios comerciales.

## Comandos y resultados

No dispuse de checkout local/runner Node en esta sesión y no ejecuté `node --test`. Leí los blobs desde GitHub a la referencia indicada y comparé la base con el head de laboratorio.

Checks estáticos ejecutados en memoria sobre los blobs leídos:

- Estado vacío normal con `role="status"`: **PASS**.
- Estado vacío tras filtro con `role="status"`: **PASS**.
- Error de consulta con `role="alert"`: **PASS**.
- Flechas móvil 44×44 px, puntos 44×44 px con indicador visual y foco visible: **PASS**.
- Ubicación del editor en Preferencias, switch accesible y gate del plan sin verificar: **PASS**.
- Total de assertions V8: **10/10 PASS**.
- Compare GitHub desde base hasta head previo al informe: solo `app_v2.js`, `mobile_optimizations.css` y el harness agregado.

El harness queda listo para `node --test scripts/test-apd-alert-empty-state-accessibility.mjs` en un checkout. No hice prueba de navegador, lector de pantalla, runtime activo, API, Actions ni despliegue.

## Errores

No observé errores en el readback ni en los checks en memoria. Queda pendiente ejecutar el harness Node real y validar el layout visual/teclado en navegador. La revisión estática no confirma cómo se comporta el sitio activo.

## Avance verificable

**90% de la revisión solicitada.** Los cuatro flujos estáticos pedidos quedaron inspeccionados; la carga horaria aparece dentro de Preferencias por movimiento idempotente; el switch y los gates están presentes; las etiquetas se normalizan; 10/10 checks V8 pasan. El 10% restante es revisión visual en navegador/teléfono y ejecución real del harness Node.

## Pendientes

- Ejecutar el harness offline con Node en un checkout.
- Verificar en navegador con anchos de 320, 390 y 768 px, teclado y lector de pantalla.
- Confirmar la versión activa del sitio por proceso autorizado; este trabajo no la consulta ni la cambia.
- Resolver por separado APD-003 antes de modificar el acceso de Gratis al planificador.

## Reversión

Revertir en esta rama el commit de informe y luego, en orden inverso, los commits de implementación:

1. `d60c1864c222220f7c21dc0573fafe7791381c7e` — ampliar checks móviles del harness.
2. `b209fdd6f01985fdf51807782d536dc2c6305ffc` — áreas táctiles y foco móvil.
3. `d9dec4fd3c6cfa0a83e281253e6d61efa8f46218` — agregar regresión de estados.
4. `62a27adb9f87b40102f09e198ccbdfc72510dc30` — anunciar el estado vacío normal.

No aplicar estos cambios fuera de la rama de laboratorio.
