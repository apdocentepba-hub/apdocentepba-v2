# AlertasAPD — port aislado de vínculo Telegram

- **Fecha:** 2026-12-04
- **Rama:** `lab/alertasapd-telegram-port-20261204`
- **Base:** agregado `4bebebc80abce4d1872fc4f4a4b1af0cd014f951`
- **Head de implementación antes del informe:** `6f5ab01d57681a7f7cd206e695857691858d3e06`

## Trabajo realizado

Porté al agregado actual únicamente el flujo frontend de enlace temporal seguro de Telegram. La interfaz usa el endpoint nuevo solo si el status anuncia exactamente `/api/telegram/link`; en otro caso conserva el comportamiento anterior. El enlace recibido se valida antes de navegar.

El refresh de estado comparte el renderer de la acción para evitar que reemplace el botón seguro por un enlace legado. No se modificaron Worker/backend, producción, workflows ni otros cambios del agregado.

## Archivos

- `telegram_feature_patch.js`: POST autenticado mediante `workerFetchJson`, propagación de `link_endpoint`, validación del deep link y fallback legado.
- `telegram_live_refresh_patch.js`: reutilización del renderer compartido y cierre seguro si falta.
- `index.html`: solo actualiza los dos cache busts de los patches Telegram.
- `scripts/test-apd-telegram-link-ui-contract.mjs`: agrega el harness offline `node:test`.
- `docs/lab-reports/alertasapd-telegram-port-20261204.md`: este informe.

La comparación de commits desde la base confirmó exactamente esos cuatro paths de implementación/harness antes de agregar este informe.

## Decisiones técnicas

- El POST se activa solo ante el valor exacto `link_endpoint === '/api/telegram/link'`.
- El request va por `workerFetchJson`, con cuerpo JSON vacío, `credentials: 'omit'`, `redirect: 'error'` y `cache: 'no-store'`; el helper agrega el Bearer de sesión.
- Se requiere `ok: true`, expiración de 300 segundos, HTTPS, hostname exacto `t.me`, ruta que coincide con el bot anunciado y un único parámetro `start` de 43 caracteres base64url.
- Cuando el endpoint no se anuncia, se mantiene el link legado que ya usaba la UI.
- El refresh usa el mismo renderer; ante endpoint nuevo sin helper cargado, no expone un link.
- No edité archivos del agregado aparte de esos cambios Telegram para conservar el resto byte por byte.

## Comandos y resultados

No había checkout local ni runner Node disponible, así que no ejecuté comandos CLI ni `node --test`. En memoria, usando V8 de esta sesión:

- Parseo con `new Function` de ambos patches: **PASS**.
- Nueve checks estáticos sobre request, validación de URL, propagación de endpoint, refresh, fallback, cache bust y presencia del harness: **9/9 PASS**.
- Comparación GitHub base vs HEAD de implementación: **PASS**, exactamente cuatro paths modificados/agregados antes de este informe.

No se probó el click flow en navegador ni se llamó al Worker, proveedor o entorno activo. No se ejecutaron Actions.

## Errores

No se observaron errores de sintaxis, checks estáticos ni lectura de los archivos. Queda sin confirmar el comportamiento del endpoint en el Worker activo y no se ejecutó el harness Node.

## Avance verificable

**85% del alcance de port.** El flujo de UI, validación, fallback y refresh está portado; los dos patches parsean; 9/9 checks en memoria pasan; la comparación limita el diff a los cuatro paths esperados. El 15% pendiente corresponde a correr el harness offline en un checkout Node y a una validación de navegador con status simulado, sin proveedor.

## Pendientes

- Ejecutar `node --test scripts/test-apd-telegram-link-ui-contract.mjs` en un checkout con Node.
- Validar el flujo visual en navegador con status simulado.
- Confirmar, por configuración o evidencia autorizada y sin llamada live, que el Worker que se integrará anuncia el endpoint, el nombre de bot y expiración esperados.
- Mantener cualquier integración/deploy fuera de esta rama de laboratorio hasta pasar los gates autorizados.

## Reversión

Para retirar el port, revertir en orden inverso los commits de implementación:

1. `6f5ab01d57681a7f7cd206e695857691858d3e06` — harness offline.
2. `a529e6f71330b5b45a174da9147d24fbf9f6765c` — cache bust en `index.html`.
3. `8ef5df1d3e0ac26d36942139fc227fa207119829` — renderer del refresh.
4. `38b87a57a5e83ade50e1731d7c26dc04c2f226e6` — acción UI POST y validación.

Revertir también el commit de este informe si se desea eliminar el registro. No aplicar la reversión fuera de la rama de laboratorio.
