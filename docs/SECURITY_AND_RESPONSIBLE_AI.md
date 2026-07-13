# Security, privacy and responsible AI checklist

| Control | Current/required evidence |
|---|---|
| Data minimisation | Store asset telemetry and the minimum account/operational metadata required. Review billing and contact fields before each deployment. |
| Access control | Django authentication, project scoping, viewer/admin distinctions, token/session controls, and 2FA support. Verify every endpoint before deployment. |
| Secrets | `.env` is ignored; examples contain placeholders. Hard-coded operational credentials were removed from source. |
| Transport/storage | Use HTTPS/WSS and protected MQTT in production. Enable encrypted backups and least-privilege database accounts. |
| Auditability | Raw gateway messages, readings, alarm events, gateway status, and relevant account/billing records are retained. Define retention periods. |
| Validation | Django/DRF validation is present; security testing, dependency scanning, and rate-limit review are pre-deployment requirements. |
| Availability | Health checks, service supervision, gateway status and backups are designed; restore and incident exercises remain required. |
| AI oversight | We use Qwen2 for grounded advisory reports and assistance, while deterministic code produces the numerical forecasts. We display uncertainty and retain human approval; neither component directly controls physical equipment. |
| Bias/fairness | Evaluate missingness and error by asset/site so better-connected locations do not systematically receive better decisions. |
| Misuse | Prevent unauthorised viewing, configuration changes, false operational certainty, and direct autonomous control. |

## Pre-publication checks

1. Run a secret scanner across all commits.
2. Remove personal, precise infrastructure, and confidential production data.
3. Confirm image, logo, map, font, and sample-data rights.
4. Patch high-severity dependencies or document mitigations.
5. Test permission boundaries for Masvingo, Mutare, viewer, administrator, and unauthenticated users.
6. Replace installation-specific domains and identifiers where disclosure is not authorised.
