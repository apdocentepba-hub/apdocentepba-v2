# AlertasAPD — hardening frontend (laboratorio)

- **Fecha:** 2026-12-04
- **Rama:** `lab/alertasapd-frontend-hardening-20261204`
- **Base:** `integration/apd-stabilization-offline-20261127` — `6b420267831d75f716daed0cda40ad789caa94ff`
- **Commit de implementación:** `347af76fd51141edd51c89b7fa484b8ed332c310`
- **Commit de este informe:** se registra en el historial de la rama después del commit de implementación.

## Trabajo realizado

Se aplicaron cambios limitados al frontend de registro, inicio/cierre de sesión, anuncios de estado y controles móviles. El cierre de sesión reutiliza el endpoint de revocación ya existente y mantiene la salida local inmediata; cuando no puede confirmar la revocación remota, informa que la confirmación está pendiente.

No se modificaron servicios backend, workflows, pruebas ni el Documento Maestro. No se abrió PR, no se desplegó y no se ejecutaron workflows.

## Archivos modificados

Archivos de implementación (5):

- `app_v2.js`
- `auth_session_patch.js`
- `index.html`
- `mobile_optimizations.css`
- `styles.css`

Este commit agrega únicamente el presente informe: `docs/lab-reports/alertasapd-frontend-hardening-20261204.md`.

## Decisiones técnicas

- En el registro se restaura el botón en `finally`, incluso cuando la solicitud falla, para permitir corregir datos y reintentar.
- Se valida localmente el correo y la contraseña antes del POST de login; se enfoca el control inválido y se conserva el mensaje accesible.
- Los mensajes de login y registro usan regiones vivas `status`; los controles de mostrar contraseña reflejan su nombre accesible y `aria-pressed`.
- Los botones de contraseña tienen un área táctil mínima de 46 × 46 px y foco visible en móvil.
- Se reutilizó `POST /api/account/logout` para revocación desde el navegador, sin cambios en backend y sin duplicar el generador de logout. La llamada omite credenciales de navegador, limita el tiempo de espera y avisa si la respuesta no confirma revocación. Esto es un candidato de laboratorio; no prueba paridad con el Worker activo ni autoriza publicación.
- Se mantuvo el marcador de caché de `auth_session_patch.js` en versión 4 para que el HTML solicite el asset modificado.

## Pruebas y resultados

- **No se ejecutaron pruebas funcionales ni regresiones.** El harness offline de logout existente fija hashes exactos de fuentes anteriores; con los archivos editados esos hashes ya no corresponden. No se cambió ni ejecutó el harness.
- Se hizo una comprobación de sintaxis JavaScript con `new Function` sobre `app_v2.js` y `auth_session_patch.js`: ambos parsearon correctamente.
- Se hicieron aserciones estáticas sobre los cambios esperados y un readback de los cinco archivos desde la rama; todos los checks dieron resultado positivo.
- No hubo pruebas de navegador, móvil, backend, integración, entorno activo ni proveedor.

## Errores o bloqueos

- No se confirmó en ejecución que el endpoint de revocación responda como espera el frontend ni que esté disponible en el Worker activo.
- Las pruebas funcionales quedan bloqueadas por el desacople de hashes del harness actual; requieren rebaselinarlo en una tarea autorizada aparte.
- No se observaron errores de sintaxis ni faltantes en el readback estático.

## Avance verificable

**80% del alcance de esta rama.** Los 5/5 archivos frontend autorizados contienen los cambios descritos y el commit está basado directamente en el SHA de integración indicado. El porcentaje restante corresponde a validación funcional/regresión y revisión de accesibilidad en navegador, que no se completaron; por eso este resultado no está listo para release.

## Pendientes

- Rebaselinar el harness offline existente respecto de las fuentes actuales y correr pruebas locales gratuitas después de revisar sus scripts.
- Validar manualmente flujos de registro, login, errores, lector de pantalla, teclado y tamaños móviles.
- Confirmar con evidencia de entorno autorizado la ruta y respuesta de revocación, así como paridad del frontend con el backend y Worker activo.
- Mantener los gates del Documento Maestro: hash de fuente activa, validación P1, suite de horarios, accesibilidad/móvil, backup y restore. La rama no cambia esos gates.
- Revisar e integrar mediante el proceso de release autorizado; no se hizo PR ni despliegue.

## Reversión

Revertir el commit de informe y el commit de implementación en esta rama de laboratorio, en ese orden inverso. Para descartar solo la implementación, revertir `347af76fd51141edd51c89b7fa484b8ed332c310`. No aplicar estos cambios a producción.


---

## Anexo: consolidación visual de planes

- **Fecha:** 2026-12-04.
- **Rama/base:** `lab/alertasapd-frontend-hardening-20261204`, derivada de integration `6b420267831d75f716daed0cda40ad789caa94ff`.
- **Head antes del anexo:** `86f5507e791d1ea8f6cfbeb23dcaadc3fa2b6682`.
- **Candidato consultado:** PR #334, rama `feat/commercial-consolidation-20261125`, head `9f6839eb6d728ea979d18eed8cb7d85c28a7240a`; documento `docs/APD_CONSOLIDACION_COMERCIAL_20261125.md`. El candidato describe Gratis permanente y Completo como nombres públicos, conservando los códigos históricos internamente y sin cambiar suscripciones o condiciones contratadas.
- **Documento Maestro:** la búsqueda de Drive devuelve el registro “AION Ω — APDocentePBA — Estado verificable” actualizado el 2026-12-04, pero tanto Google Docs como Drive fetch devuelven HTTP 404 para su ID compartido en la sesión. Por lo tanto este anexo se apoya en el candidato #334 y en el alcance explícito de la tarea; requiere cotejo del titular contra el Maestro vigente antes de integración.

### Trabajo y archivos de esta tanda

- `app_v2.js`: nombres visibles normalizados a `Gratis`, `Completo`, `Prueba de Completo` y `Completo (acceso heredado)`. El mapeo de códigos heredados `INSIGNE`, `INSIGNE_ANUAL`, `SIGNATURE` y `SIGNATURE_ANUAL` precede al posible `display_name` antiguo para evitar que vuelva a presentarse como nombre comercial.
- `apd_comparador_panel.mjs`: los dos mensajes visibles de disponibilidad ahora dicen “Completo vigente, una prueba vigente o un acceso heredado todavía activo”; ya no nombran Insigne.
- `index.html`: cache bust de `app_v2.js` actualizado a `v=21&rev=20261204-plan-labels`.
- No se modificaron precios, checkout, pagos, entitlements, API, backend, código de compatibilidad ni archivos de prueba. Los identificadores internos y las comprobaciones de acceso Insigne siguen intactos.

### Decisiones técnicas

La etiqueta heredada usa “Completo (acceso heredado)” sin presentar como nuevo precio la tarifa histórica. La selección y autorización continúan basadas en los códigos y respuestas existentes; el cambio sólo afecta el nombre mostrado y el texto informativo. El catálogo público de dos opciones sigue sujeto a la respuesta verificada del candidato; esta tanda no altera la lógica comercial para ocultar o activar filas.

### Evidencia y resultados

- Readback de #334 confirma que su `plan_checkout_patch.js` renderiza la oferta nueva Gratis/Completo cuando recibe el catálogo `free_complete_v1`, y que `app_v2.js`/comparador aún contenían los nombres heredados.
- Aserciones estáticas posteriores a la edición: desaparecieron `Plan Insigne` y `Insigne vigente` de los textos de interfaz editados; los cuatro códigos de compatibilidad heredados permanecen. La referencia de caché apunta a la nueva revisión.
- `new Function(app_v2.js)` pasó en el entorno V8 de esta sesión.
- No se ejecutaron pruebas de navegador, suites, workflows, checkout ni backend. No se agregaron pruebas porque el cambio es sólo de etiquetas y no se modificó el espacio de archivos de pruebas.
- En esta revisión posterior se confirmó el importador dinámico del comparador en `index.html` (línea 439 antes del cache bust), condicionado a ofertas, perfil de horarios o cliente de diario; no es un módulo huérfano.

### Errores, avance, pendientes y reversión

- **Errores/bloqueos:** acceso de lectura al Maestro vigente devuelve 404; no se puede afirmar que su contenido actual haya sido contrastado. La ruta de carga del módulo comparador no apareció en los tres assets revisados.
- **Avance verificable de esta tanda: 80%.** Los 3 archivos fuente previstos están actualizados y los checks estáticos pasaron. El 20% restante corresponde a confirmar Maestro/ruta de carga y ejecutar QA visual/regresión antes de release.
- **Pendientes:** confirmar la decisión vigente del Maestro; identificar y verificar el importador real del comparador; hacer revisión de escritorio/móvil y regresión del resumen/selector cuando haya catálogo sintético permitido; revisar que usuarios con planes heredados vean su estado y precio contratado sin cambios.
- **Reversión:** revertir en orden inverso los commits de esta tanda `86f5507e791d1ea8f6cfbeb23dcaadc3fa2b6682` (cache bust), `5916cbc8431159b5fa05913bbe2a8d4d5ce94373` (mensajes del comparador) y `6e67cd9c2502059758a4e2abce733322a2109cb5` (nombres mostrados). Revertir el commit del informe por separado si se desea retirar sólo este registro.


## Verificación posterior: wiring y visualización de nombres

- **Head previo:** `974fbb4d359d0581d2a024602d1d338bdac620da`.
- **Importador real confirmado:** el script inline de `index.html` hace `import('./apd_comparador_panel.mjs?v=20261128-schedule1')` dentro del bloque que sincroniza la pestaña Alertas. Se carga cuando hay ofertas, el host de horarios del perfil o el cliente del diario; si falla, oculta el comparador. El módulo no está huérfano y no agregué una nueva entrada.
- **Cache bust aplicado:** `index.html` ahora solicita `apd_comparador_panel.mjs?v=20261204-plan-labels`, para que el copy editado no quede detrás de la URL anterior. El mismo HTML ya carga `app_v2.js?v=21&rev=20261204-plan-labels`.
- **Propagación de labels:** `app_v2.js` ejecuta `planNombreHumano(plan, subscription)` al construir el resumen visible (líneas 2048 y 2105 en el readback actual). La función normaliza `FREE` a Gratis, `COMPLETO` a Completo, `TRIAL_14D` a Prueba de Completo, y códigos heredados al rótulo Completo (acceso heredado), antes de aceptar un `display_name` histórico.
- **Checks estáticos/readback:** import dinámico presente en index, ambos query versions actuales, llamadas de resumen a `planNombreHumano`, los cuatro códigos heredados siguen en el resolver y los dos textos del comparador ya no exponen Insigne. No se ejecutaron browser tests o workflows.
- **Avance verificable de la consolidación visual: 90%.** Se verificó el punto de entrada, la propagación en el resumen y la invalidación de caché; el 10% restante es validación visual en navegador y cotejo con el Documento Maestro, que todavía devuelve 404 desde Google Drive.
- **Reversión adicional:** revertir el cambio de cache bust del comparador con `974fbb4d359d0581d2a024602d1d338bdac620da`; revertir el cambio del informe por separado. Los commits anteriores de implementación del plan figuran en la sección de reversión previa.


---

## Vínculo Telegram mediante enlace temporal (2026-12-04)

- **Rama:** `lab/alertasapd-frontend-hardening-20261204`
- **Head antes de este informe:** `d2b4f6ecc428a43dc2bf92a6c959a09d0045cb2f`
- **Base de laboratorio:** `integration/apd-stabilization-offline-20261127` — `6b420267831d75f716daed0cda40ad789caa94ff`.

### Trabajo y archivos

- `telegram_feature_patch.js`: propaga `link_endpoint` del status al render inicial. Si el valor es exactamente `/api/telegram/link`, el botón Conectar es un botón UI que envía `POST` vía `workerFetchJson`, sin IDs de usuario en payload; captura la sesión y cancela la navegación si cambió durante la respuesta. Envía cuerpo vacío JSON con `credentials: omit`, `redirect: error` y `cache: no-store`. El helper agrega el Bearer de sesión.
- Se acepta únicamente una respuesta `ok:true`, `expires_in:300` y `bot_link` HTTPS, host exacto `t.me`, sin puerto/credenciales/hash, ruta idéntica al `bot_username` anunciado y único parámetro `start` con token base64url de 43 caracteres. Sólo entonces se navega al enlace recibido.
- Para un status sin `link_endpoint`, se conserva el anchor `bot_link` legado. En estado ya conectado, el CTA de abrir bot usa el username verificado y abre sólo `https://t.me/<bot>`, sin reutilizar un token de conexión.
- `telegram_live_refresh_patch.js`: el refresco usa el mismo helper compartido para no reemplazar el botón nuevo por un anchor legado; si encuentra el endpoint pero no está cargado el helper compartido, no restaura ningún link.
- `index.html`: query markers de ambos patches se actualizan a `v=20261204-secure-link1`.
- `scripts/test-apd-telegram-link-ui-contract.mjs`: nuevo harness offline `node:test` con pruebas de URL temporal, fallback legado, renderizador compartido, autenticación y cache bust.

### Decisiones, verificación y resultados

- El camino nuevo se activa sólo ante el valor exacto que anuncia el endpoint; los statuses del Worker que no lo anuncian siguen utilizando el comportamiento ya existente.
- Readback GitHub de los cuatro archivos de esta tanda; `new Function` parseó ambos patches. En V8 ejecuté 10 grupos de comprobaciones offline sobre la acción, fallback, respuesta válida, rechazo de host/bot/protocolo/query/token, endpoint propagado, refresh fail-closed y cache bust: **10/10 PASS**.
- No corrí `node --test`: el entorno de trabajo no contiene un checkout/runner del repositorio; el harness queda listo para ejecutarse en un checkout autorizado con `node --test scripts/test-apd-telegram-link-ui-contract.mjs`. No se usó browser, Worker activo, proveedor, Actions ni red externa.
- No se demostró si el Worker activo anuncia ya `link_endpoint` ni se invocó el endpoint. Si no lo anuncia, permanece el fallback anterior.

### Errores, avance, pendientes y reversión

- **Errores:** no se observaron errores de sintaxis/readback. No hubo ejecución Node real ni prueba en navegador.
- **Avance verificable: 85% del alcance de esta tanda.** Los dos patches implementan el contrato, el status se propaga, el refresh conserva la acción, y el harness está agregado; 10/10 comprobaciones V8 pasan. El 15% restante es correr el harness y validar el click flow en navegador con status simulado/endpoint autorizado.
- **Pendientes:** correr el test Node offline en un checkout; prueba browser sin proveedor; confirmar desde telemetría/configuración autorizada el contrato de `bot_username`, `link_endpoint` y expiry=300 antes de activarlo. No hacer llamada live.
- **Reversión:** revertir en orden inverso `d2b4f6ecc428a43dc2bf92a6c959a09d0045cb2f` (harness), `7edac08bb5a1c7db431e9674eb2b4c00ae2c1edd` (cache bust), `d944a73e4700ec5aa05cb502e32fdbfeca347971` (refresh renderer) y `1c613517952a571ce0b8094c505764f7295b5a19` (UI POST/validación). No se modificó Worker/backend ni producción.
