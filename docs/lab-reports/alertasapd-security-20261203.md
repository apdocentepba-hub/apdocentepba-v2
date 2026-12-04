# Informe de revisión de seguridad de AlertasAPD

## Identificación

- Fecha: 2026-12-03 (ART).
- Repositorio: `apdocentepba-hub/apdocentepba-v2`.
- Rama de trabajo: `lab/alertasapd-security-review-20261203`.
- Base: `integration/apd-stabilization-offline-20261127`.
- Commit inspeccionado: `6b420267831d75f716daed0c0da40ad789caa94ff`.
- Alcance: revalidación estática del hallazgo P1 sobre autenticación de rutas de perfil, listados y alertas; no es una auditoría integral del producto.

## Trabajo realizado

Se inspeccionó la fuente versionada del Worker de la rama base y la documentación de cobertura asociada. El hallazgo P1 sigue presente:

- [`pdGetAuthedUserId`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L72-L79) toma la identidad de `body.user_id` o `?user_id=` y devuelve ese valor cuando falta el Bearer; no valida una sesión.
- [`handleProfileMe`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L599-L612) consulta el perfil de identidad y listados por ese ID; la respuesta del perfil incluye el DNI.
- [`handleSaveDni`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L634-L660) escribe el perfil usando el ID indicado en el cuerpo.
- [`handleMisListados`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L666-L685) lee filas con `select=*` usando ese ID.
- [`handleEligibilityList`](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L945-L952) lee alertas por el ID indicado.
- [El router](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L960-L990) conecta estas rutas al helper. El dispatcher las invoca directamente en [las líneas 14710–14714](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L14710-L14714).
- Las llamadas a Supabase del módulo usan `SUPABASE_SERVICE_ROLE_KEY` ([líneas 87–108](https://github.com/apdocentepba-hub/apdocentepba-v2/blob/lab/alertasapd-security-review-20261203/worker-live/worker_hotfix.js#L87-L108)), por lo que el control de identidad debe aplicarse antes de consultar o escribir.

Un usuario anónimo que conozca un `user_id` puede intentar leer perfil, listados y alertas ajenos, y las rutas de escritura aceptan el mismo ID indicado por el cliente. Esto es un defecto de autorización en la fuente versionada. No acredita que el Worker actualmente desplegado tenga ese código ni que haya ocurrido una exposición.

## Documento Maestro y PR #361

El [Documento Maestro](https://docs.google.com/document/d/100RjagN7V8OKMp9g9N7cejstCQ1i617eXkCamgtPWEM) identifica el commit `6b420267...` como head de integración. Registra que la reconciliación dejó `worker-live` intacto y que las pruebas recientes corresponden a candidatos aislados con datos o servicios ficticios; el registro no certifica el comportamiento live de estas rutas. La última entrada de ese head trata el protocolo candidato de vinculación de Telegram y aclara que no demuestra explotación productiva.

El [PR #361](https://github.com/apdocentepba-hub/apdocentepba-v2/pull/361) está abierto, en borrador y mergeable al momento de la revisión; apunta desde `integration/apd-stabilization-offline-20261127` (`6b420267...`) hacia `main` (`97ca357b...`). Sus gates y pruebas de candidato no deben interpretarse como corrección de este hallazgo ni como autorización de publicación.

## Decisiones

- No se corrigió código ni se cambió el Documento Maestro.
- No se abrió PR, no se desplegó y no se accedió a datos de usuarios ni a servicios live.
- Se registra el hallazgo para que la integración decida el tratamiento. La corrección debe derivar el propietario de una sesión validada y rechazar identidades aportadas por el cliente.

## Pruebas y resultados

- No se ejecutaron pruebas, según la instrucción recibida.
- Inspección estática de la rama y del dispatcher: helper, rutas de lectura y escritura, y llamada del router confirmados.
- No hubo prueba live ni verificación independiente del hash del Worker desplegado.

## Hallazgos y errores

**P1 — Autorización ausente para perfil, listados y alertas.** El helper acepta un `user_id` no autenticado de query/body. Las rutas `/api/profile/*`, `/api/listados/*` y `/api/eligibility/*` dependen de ese helper y son despachadas directamente. El impacto potencial incluye lectura de DNI, listados y alertas de otro usuario, además de escrituras en el perfil y datos de listados ajenos. Estado: confirmado en el código de la rama; exposición en el Worker desplegado: no verificada.

## Avance de la revisión

**100% del alcance puntual solicitado.** Criterio: se revalidaron el helper de identidad, el dispatcher, rutas representativas de lectura de perfil/listados/alertas y una ruta de escritura de perfil en el commit base indicado. Este porcentaje no representa una auditoría integral ni una evaluación del entorno desplegado.

## Pendientes

- Corregir la autorización en una rama de laboratorio y añadir regresiones de solicitudes anónimas y de IDs ajenos para lecturas y escrituras.
- Revisar toda ruta que use `pdGetAuthedUserId` para comprobar que derive la identidad de una sesión vigente.
- Si se requiere afirmar el estado desplegado, verificar su hash mediante un procedimiento de solo lectura autorizado y contrastarlo con la fuente; este trabajo no lo hizo.
- Reejecutar la cobertura pertinente una vez implementada la corrección. No correr estas pruebas en esta revisión.

## Reversión

El único cambio de esta rama es este informe. Se revierte revirtiendo el commit que lo agrega en `lab/alertasapd-security-review-20261203` o descartando esa rama. No requiere reversión de aplicación, Worker, base de datos ni Documento Maestro.
