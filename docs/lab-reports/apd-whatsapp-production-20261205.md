# WhatsApp — lanzamiento autorizado 05/12/2026

- Owner explicitly authorized the audited version only, subject to final validation and rollback availability.
- Final preflight run 47505541748: success. Positive synthetic HMAC, body preservation and tampered-body rejection passed without network.
- Deployment run 47505753675: success; APD_WA_PRODUCTION_PASS at 09:44:17 UTC.
- Active version: f4666caa-a27c-4bcb-8481-4b207c53affe (100% traffic).
- Previous version: 8dd0369a-b6bc-4924-952c-d82ceeb05af1 (rollback available at preflight).
- Deployment: fa458404-608a-4db6-be2f-174e64efc6d2.
- Candidate SHA256: 89b833d54413ce19e10e9081a084c7332f6c555b4d8840872e3a6a9e0675c433.
- 30 bindings, 4 unchanged crons, version endpoint PASS, missing and invalid webhook signatures rejected. No provider sends or database migrations by deployment procedure.
- Acceptance still pending: owner sends ALERTAS from linked WhatsApp account with active Completo, verifies real provider delivery, expected response, no Insigne-only rejection. This release is not the future schedule-compatibility bot choice, new automatic delivery, or secure Telegram relinking.
- Rollback if necessary only after checking current deployment identity and resource compatibility; preserve data and do not use force. No automatic rollback was required by the postchecks.
- Evidence: https://github.com/apdocentepba-hub/apdocentepba-v2/actions/runs/47505753675
