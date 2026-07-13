# Five-minute demo script

We use this sequence to demonstrate our working implementation:

1. **Architecture:** Show sensor → gateway → ingestion → database → API/WebSocket → dashboard.
2. **Authentication:** Sign in and show role- and project-scoped API access.
3. **Live state:** Show assets, level/flow state, calibration, last-seen status, and map.
4. **Ingestion:** Trace a sample payload from raw gateway message to stored calibrated reading.
5. **Alarms:** Trigger or open a low-level/offline alarm and inspect its event history.
6. **History and reporting:** Show time filters, trends, reports, and an API response.
7. **Digital-twin/AI boundary:** Show the implemented database-grounded forecasts and local Ollama/Qwen2 reports, then explain their advisory boundary and human-review requirement.
8. **Operations:** Show the health endpoint, logs, environment configuration, tests, and deployment services.

Use synthetic data in the review environment. Never expose credentials, personal information, confidential infrastructure details, or production administration screens.
