# Reconciliación de builders de preferencias — 2026-12-04

Base de laboratorio: `aba76739a64518c9ee5efef3912ceedc82c780a1`. No se modificó main, integration ni worker-live.

Los handlers y rutas de preferencias de cuenta y comerciales ya existen una sola vez en el snapshot, junto con los campos de perfil esperados. Los dos builders antiguos intentaban insertar código ya presente; se agregó una rama de reutilización exclusivamente para el snapshot revisado, con SHA-256 fijo y cinco anclas únicas por builder. Se preservó el camino anterior para snapshots sin el handler. Los outputs existentes en tmp se mantienen y contienen los mismos bytes que la captura en este caso. No es una corrección del Worker activo ni una aprobación de sus controles de seguridad.

Commits: `2a4e5d66b4216ffc981863e5a69124c839950f7e` (dashboard), `88d11cc56121656f1b62e998e77bfdbd3da739b5` (marketing). Blobs verificados: `4de014c3000bf7ba5d831d726668ad4f2a2f39ed`, `ae2a051b6497de0e1763823c25d04cb884f7a817`. Hash SHA-256 recalculado de la captura obtenida de GitHub: `335a62e1ab6127cf50b38000845766c7d7d5e2c314e2e002e996e41ace146a9c`, coincide con manifest.

Prueba aislada: se evaluó el cuerpo exacto de los scripts leídos de GitHub en V8, sustituyendo imports Node por adaptadores de fs en memoria, path y SHA-256 JS (autotest vector abc). Por cada builder: snapshot exacto escribe exclusivamente el output tmp y conserva bytes; snapshot modificado con manifest original aborta sin escritura; snapshot desconocido con manifest recalculado también aborta sin escritura. 6/6 PASS. Diez anclas verificadas únicas. No equivale a ejecución Node real, checkout ni prueba HTTP. El entorno local no resolvió github.com para clonar; el conector GitHub sí operó. Pendiente ejecutar builders y suites dependientes en checkout exacto, revisar seguridad de composición, integrar si corresponde. Sin uso de Mi PC, DB, secretos, proveedor o despliegue; no se solicitaron Actions.

Rollback: descartar rama aislada o revertir los dos commits de código y este informe. No hay efectos productivos que revertir.
