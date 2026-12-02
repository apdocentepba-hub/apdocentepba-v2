# APD Inteligencia Docente — directiva de producto autorizada 2026-12-02
Estado: ampliación de alcance aprobada por usuario; investigación inicial, NO release.
Objetivo: asistente integral para docentes de Buenos Aires durante toda su carrera. Preservar V2, usuarios, FREE/COMPLETO, alertas y pagos; no retomar V3 ni desplegar sin aprobación.
## Arquitectura
Reutilizar observatorio #295 (piloto seis fuentes, 20 tests históricos, sin cron), biblioteca #296 (ingesta privada, no confundir documentos con normas verificadas), perfil #363 y motor de sustitución 26fe4d1. RAG con artículos citables + reglas deterministas versionadas + interfaz explicativa. No entrenar desde cero ni asumir capacidad/costo de inferencia pública; Nexo es laboratorio, no dependencia de disponibilidad pública.
## Registro inicial de fuentes observadas 2026-12-02
Estas referencias son semillas, no certificación de vigencia ni cobertura completa. Revisar texto, modificaciones, derogaciones, anexos, publicación y alcance antes de activar reglas.
| ID | URL | Área |
| --- | --- | --- |
| LEY-10579 | https://normas.gba.gob.ar/ar-b/ley/1987/10579/6205 | Estatuto y relaciones normativas |
| DEC-2485-1992 | https://normas.gba.gob.ar/ar-b/decreto/1992/2485/92302 | Reglamentación |
| DEC-900-2023 | https://normas.gba.gob.ar/ar-b/decreto/2023/900/364499 | Modifica reglamentación |
| LEY-13688 | https://normas.gba.gob.ar/ar-b/ley/2007/13688/3181 | Educación provincial y gestión privada |
| DEC-2299-2011 | https://normas.gba.gob.ar/documentos/BodONdhz.html | Reglamento institucional |
| LEY-15676 | https://normas.gba.gob.ar/ar-b/ley/2026/15676/634818 | Modificación reciente ley educación |
| DEC-688-1993 | https://normas.gba.gob.ar/documentos/xqqzD8sp.html | Licencias, verificar modificaciones |
| DEC-1878-2010 | https://normas.gba.gob.ar/ar-b/decreto/2010/1878/34196 | Modificaciones licencias |
| LEY-13552 | https://normas.gba.gob.ar/ar-b/ley/2006/13552/3334 | Paritaria docente |
| DEC-242-2026 | https://normas.gba.gob.ar/ar-b/decreto/2026/242/576179 | Acuerdos salariales |
| DEC-780-2026 | https://normas.gba.gob.ar/ar-b/decreto/2026/780/603267 | Actas paritarias |
| IPS | https://www.ips.gba.gob.ar/institucional/legislaciones | Previsión |
| IPS-TRAMITE | https://www.ips.gba.gob.ar/jubilaciones/jubilacion_ordinaria/procedimiento_de_inicio | Jubilación digital |
| SERVADO | https://servado.abc.gob.ar/calendario-inscripciones | Calendario |
| ABC | https://srv4.abc.gob.ar/ | Servicios y normativa |
## Temario y productos
1. Ingreso y títulos: nomenclador, PID, inscripción, reclamos, cursos, PAD y puntajes.
2. Designaciones: APD, titularización, MAD, acrecentamiento, destinos, servicios provisorios, disponibilidades, incompatibilidad, continuidad y ceses; modalidad por convocatoria, nunca por presunción. Detectar resultados de SAD, rectificaciones y toma de posesión; coincidencia no demuestra cese.
3. Licencias: elegibilidad por revista, antigüedad, topes, goce, documentación, plazos y excepciones. No diagnóstico ni almacenar datos médicos por defecto.
4. Haberes: salario por unidad, antigüedad, bonificaciones, descuentos y reclamo. Comparar recibos optativos privados; no inferir salario exacto sin escala y período.
5. Gestión diaria: obligaciones y derechos, actas, horarios, calendarios, régimen académico por nivel, documentación y plantillas, procedimientos administrativos.
6. Ascensos, concursos, pruebas de selección, capacitación, jubilación y certificaciones.
7. Gestión privada: separar régimen laboral y DGCyE, no aplicar automáticamente reglas estatales.
## Contrato de conocimiento
Norma: id, jurisdicción, autoridad, tipo/número/año, URL, hash, fecha de captura/publicación, vigencia desde/hasta comprobada o desconocida, estado revisión, artículos/anexos, relaciones modifica/deroga/complementa, población aplicable.
Regla: identificador estable, versión, citas precisas, vigencia y alcance, entradas mínimas, excepciones, resultado determinista, fixtures y revisión humana. Sin fecha o fuente suficiente -> abstención; no inventar.
Alertas: opt-in, evidencia oficial, coincidencias exactas y parciales distinguidas, deduplicación, no identificar terceros innecesariamente, no declarar cese sin comunicación oficial. No automatizar renuncias/postulaciones.
## Aceptación y orden
A. Inventariar relaciones de normas y fuentes por distrito; medir cobertura y actualidad reales. No afirmar corpus exhaustivo.
B. Construir parser y registro de versiones en laboratorio, fixtures de derogación, conflictos, normas futuras, fechas desconocidas y jurisdicción incorrecta; protección SSRF e inyección documental.
C. Motor de consulta con citas y abstención; evaluación contra preguntas docentes verificadas y revisión humana.
D. Herramientas verticales: continuidad y jornada, licencias, agenda, haberes, trámites. No sacrificar regresiones V2.
E. Validar costo, privacidad, aislamiento, restauración, latencia y cobertura; aprobación expresa de producción. No cron ni gasto automático.
## Estado
Investigación inicial y este manifiesto guardado. No ingesta completa, no monitor periódico, no asistente público ni reglas jurídicas aprobadas. Mantener PR #363 borrador. Segunda opinión Nexo solicitada; no equivale a auditoría jurídica.

## Priorización y memoria de producto — instrucción posterior del propietario 2026-12-02
Este manifiesto es el backlog de la segunda etapa, NO requisito de lanzamiento de V2 básica. La fuente de prioridades y aceptación inmediata es PROXIMOS_PASOS_REFACTOR.md, sección Directiva prioritaria del propietario. Terminar primero seguridad, registro, funcionamiento y avisos APD originales; incorporar después las mejoras gradualmente sin romper servicio.
### Fuentes documentales recuperadas y pendientes
- NECTAR ABC, carpeta Drive personal: https://drive.google.com/drive/folders/1xC-WCoNECiVXI8OjVqHeAz2E0lmPsVJ6 ; creada 2026-11-16; subcarpeta archivos localizada. ID 1z8OWN92P-F5hi_YsxMaLWCw_kidqpXSJ. Mantener repositorio privado. Histórico de ingesta 48.239 documentos únicos y 56.121 segmentos; cifras no censadas de nuevo. El usuario recuerda unos 50.000 archivos y 137 distritos SAD; validar cobertura, denominaciones y duplicados, no afirmar exhaustividad. No copiar corpus a GitHub público.
- Material de estudio aportado por FEB sobre actores institucionales y funciones en comunidad educativa: recuperar fuente exacta mediante contexto/Drive y verificar edición, derechos de uso, fecha y vigencia. Búsqueda FEB inicial ambigua, no identificado con certeza. No sustituir por material inventado.
- Usar documentos como evidencia recuperable (no entrenamiento automático del modelo), catalogar por procedencia, fecha, distrito, jerarquía normativa, artículos y relaciones; verificar normas contra autoridad oficial. Distinguir documentos históricos de reglas vigentes. Indexar con privacidad y excluir datos personales innecesarios, especialmente listados, actas y datos de alumnos.
### Ideas autorizadas que deben conservarse
- Optimización de carrera: distinguir acumulación y sustitución. Una superposición puede ser oportunidad: suplencia con fecha informada frente a provisionalidad, comparar carga, ingresos y continuidad bajo escenarios conservador/base/optimista; febrero/marzo como horizonte hipotético, no garantía de cese o continuidad; posibles extensiones y causas de cese. Revisar renuncia, listado, incompatibilidad, posesión y procedimientos. Nunca recomendar renuncia automática ni inventar probabilidades. Motor inicial 26fe4d1 aprobado en CI; fechas aún no persistidas, conexión con ofertas y conflictos múltiples pendientes.
- Radar de continuidad: monitorizar convocatorias, vacantes, adjudicaciones, rectificaciones y tomas de posesión de titular interino/destino definitivo/MAD/acrecentamiento y otras acciones. Usuario refiere APD digital para suplencias/provisionales y presencialidad de titularizaciones/destinos; verificar modalidad por convocatoria y normativa actual, no convertir práctica en regla universal. Cruzar clave de escuela, función, código materia, curso/división/turno/horario y vacante oficial; contemplar orden de cese estatutario, no identificar a un docente como afectado por coincidencia genérica. Niveles: vacante publicada, posible afectación, posesión documentada, cese oficialmente documentado; alertar con enlace, fecha, incertidumbre y pasos SAD. No publicar datos innecesarios de terceros. Reusar #295/#296.
- Estudiar exhaustivamente Estatuto, reglamentación, leyes, decretos, resoluciones, disposiciones, comunicaciones, circulares, acuerdos paritarios, reglamentos, diseños curriculares y procedimientos por nivel, modalidad y gestión, con revisión incremental de vigencia y cambios. Conocer actores institucionales, cargos, funciones, derechos y obligaciones, no limitarse a ideas del usuario.
- Herramientas de vida diaria: asesor de licencias, haberes, puntajes, títulos, PAD/PID, listados, inscripciones, agenda, trámites, actas, notas, DDJJ, reclamos, ascensos, concursos, jubilación, planificación pedagógica y régimen académico. Asistente conversacional futuro altamente especializado, con RAG citado y motor de reglas, respuestas verificables y abstención ante evidencia insuficiente. No prometer contestar cualquier duda con certeza.
- UX y comercialización: hacer visible valor real, claridad, transparencia, accesibilidad y conversión ética; evitar falsas urgencias, promesas de empleo, testimonios inventados y cambios comerciales no aprobados.
### Estado
Backlog preservado, no implementado en su totalidad. Nexo solicitado en consulta 6c2907d219ed4b83ba0a5ef5460154b1, resultado no leído todavía. La prioridad inmediata es cierre V2 básica.
