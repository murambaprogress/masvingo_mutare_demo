# HydroTwin AI

**An AI-Powered Digital Twin Platform for Smart Water Management in City Councils and Agriculture**

HydroTwin AI is a working water telemetry platform demonstrated with Masvingo and Mutare configurations in Zimbabwe. It connects tank-level and flow sensors to operational dashboards so authorised teams can monitor infrastructure, inspect history, receive alarms, and produce reports.

> Current maturity: working IoT monitoring MVP with an Ollama/Qwen2 predictive-analytics module actively being integrated. The repository currently contains the telemetry foundation and rules-based analytics; the Qwen2 runtime, forecast endpoints, validation results, and dashboard outputs are not yet included in this version.

## Technical objective

HydroTwin AI consolidates distributed tank-level, flow, gateway-health, alarm, and asset-configuration data into one real-time technical platform. It provides the ingestion, persistence, API, live-update, visualisation, and audit layers needed for monitored water infrastructure.

## What works today

- MQTT ingestion from radar/analogue gateways and LoRaWAN ingestion through ChirpStack
- Digital records for tanks, gateways, level sensors, and flowmeters
- Calibrated level, volume, flow, and totalised-volume calculations
- Django REST APIs, MySQL persistence, Redis-backed WebSocket updates
- Role- and project-scoped access for Masvingo and Mutare views
- Alarm configuration, events, reminders, and gateway-offline monitoring
- Responsive React dashboards, maps, history, trends, reports, and billing workflows
- Deployment assets for Django, Nginx, systemd, Mosquitto, and ChirpStack

## Architecture

```mermaid
flowchart LR
  U[Council and farm operators] --> UI[React web dashboard]
  S[Level and flow sensors] --> G[MQTT / LoRaWAN gateways]
  G --> I[Django ingestion services]
  UI --> API[Django REST API]
  I --> DB[(MySQL: telemetry and audit data)]
  API <--> DB
  I --> WS[Redis / WebSockets]
  WS --> UI
  DB --> A[Rules, trends and reports]
  A --> UI
  DB -. read-only historical windows .-> W[(Analytics warehouse)]
  W -. integration in progress .-> Q[Ollama / Qwen2 analytics]
  Q -. validated forecasts and anomalies .-> UI
  AUTH[Authentication, roles and project scope] --> API
  MON[Logs and health monitoring] --> I
  MON --> API
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Data and AI method

The application processes timestamped telemetry supplied by installed sensors and gateways. Demonstration JSON is synthetic/sample data and is labelled accordingly. Current alerts and summaries are deterministic analytics, not machine learning. The module being integrated will run Qwen2 locally through Ollama, using read-only historical windows from the operational database and analytics warehouse to produce structured forecasts, anomaly flags, and explanations. It will only be marked operational after endpoint, baseline, error-metric, false-alarm, and human-review evidence is committed. See [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md) and [docs/DATA_AND_AI.md](docs/DATA_AND_AI.md).

## Local setup

Prerequisites: Python 3.10+, MySQL 8+, Redis 6+, and Node.js 20+.

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py runserver
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

Configure safe local credentials in `.env`; never commit that file. MQTT and ChirpStack services are optional for UI/API review and required for live sensor ingestion.

## Tests

```bash
python manage.py check
SECURE_SSL_REDIRECT=False python manage.py test api ingestion realtime mutare
cd frontend && npm run check && npm run build
```

Test results and known technical gaps are recorded in [docs/TESTING.md](docs/TESTING.md) and [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Deployment

Deployment configuration is in `deployment/`. Hosting topology, monitoring, recovery, connectivity, and release stages are documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Technical documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Data and AI disclosure](docs/DATA_AND_AI.md)
- [Ollama/Qwen2 integration specification](docs/AI_INTEGRATION.md)
- [Security and responsible AI](docs/SECURITY_AND_RESPONSIBLE_AI.md)
- [Testing and validation](docs/TESTING.md)
- [Demo script](docs/DEMO_SCRIPT.md)

## Licence

See [LICENSE](LICENSE). Third-party packages and assets remain subject to their respective licences.
