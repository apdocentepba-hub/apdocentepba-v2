# APD v2 — punto de control de recuperación, 02/12/2026 (Argentina)

## Prioridad acordada
Cerrar el núcleo web v2: seguridad, registro, login, preferencias, ofertas y alertas. Conservar los desarrollos avanzados como cola posterior; no iniciar otra versión. No reactivar v3.

## Evidencia
- Main inicial: 162aa5d262db345e206ca5dbfb71654119ecf110.
- Publicación 26/11: Actions 45873775386. Worker 8dd0369a-b6bc-4924-952c-d82ceeb05af1, 100% tráfico.
- Attestation real: Actions 47004303343, SHA-256 a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85, 904105 bytes, 29 bindings, 4 crons, 11 regresiones sintéticas aprobadas.
- Smoke integral corregido: commit 815d289867bd0cd54886aece02f41bedccc7789f, Actions 47004638560, job 143906317137, SUCCESS. Incluye guard original, captura, paridad de bindings, huella, contratos de cron de correo, observabilidad, deduplicación manual, identidad de ofertas y HTTP de producción.
- Se corrigió un error de transcripción propio (cron de cinco campos) y se reutilizó selección de cuenta inequívoca. No se cambió Cloudflare.

## Límites y próximos pasos
- La rama de auditoría es candidata, no fusionada. Se añadió referencia aprobada y control de solo lectura. No sustituir worker-live/manifest.json ni worker-live/worker_hotfix.js con una referencia de metadatos. El respaldo histórico sigue desactualizado.
- El smoke conserva controles de equivalencia y rechazo de versiones no aprobadas. No publicar código ejecutable del Worker ni secretos en el repositorio público o en artefactos públicos.
- Falta respaldo recuperable del Worker actual en almacenamiento privado autorizado; la huella no constituye un respaldo.
- Revisar diff y flujos disparados por merge antes de fusionar. El guard PRODUCTION_SOURCE_GUARD_V1 continúa obligatorio.
- Próxima aceptación funcional: registro y sesión con cuenta de prueba autorizada, aislamiento entre dos sesiones, preferencias, ofertas y entrega efectiva de alertas. No usar tokens de terceros ni generar cobros.
