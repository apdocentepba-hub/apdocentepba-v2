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
