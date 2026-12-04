# Informe de revisión frontend de AlertasAPD — candidato V2

## Fecha, base y commit

- Fecha: 2026-12-03 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama: `lab/alertasapd-frontend-review-20261203`.
- Base: `integration/apd-stabilization-offline-20261127`, head verificado `6b420267831d75f716daed0cda40ad789caa94ff`.
- El Documento Maestro confirmó que el candidato backend de revocación ya pasó 16/16 escenarios offline y que el generador web de logout existe; assets `auth_session_patch.js` e `index.html` permanecían sin cambios en el candidato.
- Candidato frontend en esta rama: stage y suite de pruebas. Último commit de código/pruebas al cerrar la verificación: `2aa903d61c289888396898a09e3e7ca1485a1546`.
- PR #361 sigue siendo draft; no se abrió un PR para esta rama.

## Trabajo realizado

- Revisé el Documento Maestro y extendí el generador existente `scripts/apd-core-logout-frontend-stage.mjs`; no creé un generador de logout duplicado.
- El stage transforma en memoria versiones fijadas por Git blob de `auth_session_patch.js`, `index.html`, `app_v2.js` y `mobile_optimizations.css). El candidato conserva `approvedForDeploy: false`.
- El stage integra el logout con el endpoint de revocación `POST /api/account/logout` ya implementado en backend. El logout local ocurre de inmediato; la solicitud remota usa el bearer existente, no envía body, evita duplicados y presenta aviso si no puede confirmar revocación.
- Añadí una región de estado separada `aria-live="polite"` para anunciar el número y título de la oferta activa, semántica `role="status"` al estado vacío común y reglas móviles para objetivos táctiles de 44×44 px con foco visible.
- No edité los assets fuente `index.html`, `app_v2.js`, `auth_session_patch.js` ni `mobile_optimizations.css`; el resultado solo se produce como candidato en memoria.

## Archivos modificados

En esta rama, comparado con la base, el diff contiene solo:

- `docs/lab-reports/alertasapd-frontend-20261203.md` — este informe.
- `scripts/apd-core-logout-frontend-stage.mjs` — candidato aislado.
- `scripts/test-apd-core-logout-frontend.mjs` — contrato offline del candidato.

Los assets de producción y backend no se modificaron.

## Decisiones técnicas

- El contenedor de alertas incluye controles interactivos; por eso no convertí todo `#panel-alertas` en live region. El anuncio del carrusel usa un hermano visualmente oculto, y el mensaje vacío común recibe `role="status"`.
- Los estados de plan vencido y filtro horario que ya tenían `role="status"`, y el error que ya usa `role="alert"`, conservan sus semánticas.
- El stage exige hashes Git blob exactos para las cuatro entradas y cambios de cache específicos en el HTML; falla si el origen cambió. Verifica reversibilidad de los cambios acotados y compila los candidatos JS con `vm.Script`.
- En móvil, los controles de anterior/siguiente y los puntos del carrusel mantienen sus indicadores visuales y reciben áreas táctiles de 44×44 px; se agrega foco visible.
- El flujo de logout se mantuvo dentro del generador y harness de pruebas existentes. No se tocó backend, despliegue ni servicios live.

## Pruebas y resultados

Todas fueron pruebas locales/offline con fetch simulado; no se contactaron servicios externos.

- Ciclo RED: las dos pruebas nuevas fallaron inicialmente sobre el candidato sin anuncios/reglas móviles; las 8 pruebas previas de logout pasaron.
- Ciclo GREEN: `node --test scripts/test-apd-core-logout-frontend.mjs` — 10/10 aprobadas. Cubre wrapper de logout, endpoint/bearer, deduplicación, timeout y fallos, protección ante login nuevo, región viva, estado vacío y objetivos táctiles.
- Regresión `node scripts/test-auth-session-regression.mjs` — PASS (`auth session regression contract: OK`).
- El stage mantuvo `approvedForDeploy: false`; no ejecuté navegador, lector de pantalla ni dispositivo móvil físico.
- Estado CI informado para el head base: 38 success, 4 skipped, 1 failure y 0 activos. El único fallo registrado fue `APD commercial consolidation policy (offline only)`, un `Chrome timeout` en `scripts/test-apd-commercial-browser.mjs` tras 44/44 subtests previos. Es ajeno al módulo de alertas y a este candidato frontend.

## Errores

- No quedan fallos en las dos suites offline dirigidas.
- El fallo CI comercial mencionado arriba es independiente y no se atribuye al candidato de alertas.
- No se validó visualmente el layout ni el anuncio con tecnología de asistencia real.

## Avance verificable

- 80%: candidato aislado generado con entradas fijadas; las 10 pruebas del stage y la regresión de sesión pasan. El 20% pendiente es verificación interactiva con teclado, lector de pantalla y viewport móvil real, además de revisión/integración por el agente coordinador.
- Este porcentaje mide únicamente el alcance frontend de esta rama; no certifica backend live ni preparación de despliegue.

## Pendientes

- El agente coordinador debe revisar y consolidar este resultado en el Documento Maestro; este agente no lo modifica.
- Validar con navegador/lector de pantalla la región de anuncios y con viewport/dispositivo móvil el tamaño/espaciado de los controles, antes de cualquier decisión de publicación.
- Mantener separado cualquier paso futuro de release; el stage actual no autoriza deploy.

## Reversión

Revertir en orden inverso los commits de stage/pruebas de esta rama (`2aa903d61c289888396898a09e3e7ca1485a1546`, `ec5d373006820c0d03ccc4f9bd28e98da6c9e3d1`, `68e433928ab356ce3730d34c2c746c8728f83ac6`, `1616928c3ef73461ea36fff76b083c425b8bf34f` y `7d93d3bd27312371d889ad22fbaeda6884361363`) o restaurar esos dos scripts a sus versiones en la base. No revertir la rama base, main ni producción.
