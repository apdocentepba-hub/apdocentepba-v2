# Informe de revisión frontend de AlertasAPD

## Fecha, base y commit

- Fecha de revisión: 2026-12-03 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de informe: `lab/alertasapd-frontend-review-20261203`.
- Base verificada: `integration/apd-stabilization-offline-20261127`.
- Commit revisado: `6b420267831d75f716daed0cda40ad789caa94ff`.
- La rama de informe y la rama base apuntaban a ese mismo commit al iniciar la revisión.
- PR #361: abierto, draft, mergeable según los metadatos consultados. No se abrió ni modificó un PR.

## Trabajo realizado

- Revisé la página informativa `alertas-apd.html`, el punto de montaje del panel en `index.html` y el renderizado de alertas en `app_v2.js`, todos obtenidos desde la base indicada.
- Confirmé que el hallazgo de accesibilidad del estado vacío continúa presente en esta base.
- Consulté en modo lectura el Documento Maestro indicado y el estado de PR #361.
- No accedí a producción ni a servicios live, datos de usuarios o proveedores externos.

## Archivos modificados

- Solo este informe: `docs/lab-reports/alertasapd-frontend-20261203.md`.
- No se modificó código fuente.

## Decisiones técnicas

- `alertas-apd.html` es una página informativa con un CTA hacia el registro; la experiencia autenticada se monta en `index.html` y se renderiza desde `app_v2.js`.
- Hallazgo P2 de accesibilidad: el estado vacío normal se agrega como contenido dinámico sin semántica de anuncio; el estado vacío del filtro de jornada sí declara `role="status"`.
- Registro el hallazgo como estático y no como defecto validado con lector de pantalla: no realicé pruebas de navegador o tecnologías de asistencia.

## Pruebas y resultados

- No ejecuté tests, según la instrucción.
- Evidencia de inspección estática en el commit revisado:
  - `index.html:258`: `#panel-alertas` no declara `aria-live` ni un rol de estado.
  - `app_v2.js:1444`: el estado sin coincidencias para el filtro de jornada sí usa `role="status"`.
  - `app_v2.js:1449-1454`: el estado sin alertas compatibles se crea sin `role="status"`.
  - El carrusel reescribe el contenido del panel al cambiar de oferta; no observé una región viva en el contenedor.
- La consulta actual de CI para el head `6b420267831d75f716daed0cda40ad789caa94ff` registra 38 success, 4 skipped, 1 failure y 0 activos. El único fallo fue `APD commercial consolidation policy (offline only)`: `Chrome timeout` en `scripts/test-apd-commercial-browser.mjs`, tras pasar 44/44 subtests previos. Corresponde a consolidación comercial offline, no al módulo de alertas ni al hallazgo frontend, y no es evidencia de un fallo en producción.
- Los metadatos consultados muestran PR #361 en estado draft, abierto y mergeable; no equivale a aprobación ni despliegue.

## Errores

- No se confirmó un error de ejecución.
- Se identificó un posible problema de anuncio accesible para el estado vacío normal; queda pendiente validarlo con navegador/lector de pantalla.

## Avance de la revisión

- 80%: verifiqué la rama/base, la ruta informativa, el contenedor del panel, el estado vacío común y el del filtro, y registré el resultado. El 20% restante corresponde a verificación interactiva con teclado y tecnologías de asistencia, no realizada.

## Pendientes

- Validar el anuncio de los estados dinámicos y la navegación del carrusel con herramientas de accesibilidad cuando se autorice una prueba interactiva.
- Si se solicita corregir el hallazgo, hacerlo en una tarea de código separada y conservar la restricción de rama de laboratorio.
- El agente coordinador consolida el informe en el Documento Maestro; este informe no lo modifica.

## Reversión

- Revertir el commit que agrega este archivo en `lab/alertasapd-frontend-review-20261203`, o eliminar únicamente `docs/lab-reports/alertasapd-frontend-20261203.md` de esa rama. La reversión no requiere modificar `integration`, `main` ni producción.
