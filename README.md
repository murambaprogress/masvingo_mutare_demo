# HydroTwin AI

**An AI-Powered Digital Twin Platform for Smart Water Management in City Councils and Agriculture**

HydroTwin AI is a working water telemetry platform demonstrated with Masvingo and Mutare configurations in Zimbabwe. It connects tank-level and flow sensors to operational dashboards so authorised teams can monitor infrastructure, inspect history, receive alarms, and produce reports.

> Current maturity: working IoT monitoring MVP with database-grounded forecasts, local Ollama/Qwen2 reports, and a fenced water-monitoring assistant. Forecasts are advisory baselines and require human review.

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
- Hourly database aggregation with 6-, 12-, and 24-hour tank-level forecasts
- Local Qwen2 grounded reports, risks, data-quality notes, and review actions
- Fenced HydroTwin assistant for telemetry questions and approved system navigation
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
  DB --> F[Hourly forecast baseline]
  F --> Q[Local Ollama / Qwen2 reports and assistant]
  Q --> UI
  AUTH[Authentication, roles and project scope] --> API
  MON[Logs and health monitoring] --> I
  MON --> API
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Data and AI method

The application processes timestamped telemetry supplied by installed sensors and gateways. A deterministic hourly baseline produces bounded level forecasts, uncertainty indicators, slopes, and projected critical-level times. Qwen2 runs locally through Ollama and receives only compact computed telemetry context for structured reports and fenced monitoring answers. It cannot execute SQL, control equipment, accept arbitrary analysis types, or navigate outside approved system routes. See [docs/AI_INTEGRATION.md](docs/AI_INTEGRATION.md) and [docs/DATA_AND_AI.md](docs/DATA_AND_AI.md).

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

For local AI reports and the fenced assistant:

```bash
curl -fsSL https://ollama.com/install.sh | sh
ollama pull qwen2:1.5b
```

In a second terminal:

```bash
cd frontend
npm ci
npm run dev
```

The deployed `/debug` application source is in `frontend_debug/` and uses Vite base path `/debug/`.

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

## Demo environments

Temporary judge/demo access is documented in [docs/DEMO_ACCESS.md](docs/DEMO_ACCESS.md). These accounts are restricted demonstration credentials and must be rotated or disabled after evaluation.

## Team

| Team member | Role | Contact |
|---|---|---|
| Progress Murambadoro | IoT and Backend Developer | murambaprogress@gmail.com |
| Panashe Jeche | Frontend Developer | — |
| Kudakwashe Murambadoro | Water Engineer | — |

## Technical documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Data and AI disclosure](docs/DATA_AND_AI.md)
- [Ollama/Qwen2 integration specification](docs/AI_INTEGRATION.md)
- [Security and responsible AI](docs/SECURITY_AND_RESPONSIBLE_AI.md)
- [Testing and validation](docs/TESTING.md)
- [Demo script](docs/DEMO_SCRIPT.md)
- [Demo access](docs/DEMO_ACCESS.md)

## Licence

See [LICENSE](LICENSE). Third-party packages and assets remain subject to their respective licences.
