# Backend architecture

| Item | Implementation |
|---|---|
| Clients | Authenticated administrators, operators, and read-only viewers |
| Access | Responsive React web dashboard; REST API; WebSocket live updates |
| Frontend | React 19, TypeScript, Vite, Recharts/ECharts and Leaflet |
| Backend | Django, Django REST Framework, Django Channels and ingestion workers |
| Database | MySQL databases with project routing for Masvingo and Mutare |
| Asset twin | Tank/device configuration plus current and historical level, volume, flow, alarm, location and connectivity state |
| Analytics | Calibrations, threshold alarms, trends and reports; Ollama/Qwen2 predictive integration is in progress |
| Integrations | MQTT gateways, ChirpStack/LoRaWAN, Redis, email, Nginx and systemd |
| Security | Token/session authentication, 2FA support, project scoping, role checks, environment-based secrets |
| Monitoring | Health endpoint, message audit records, gateway status, application logs and alarm events |
| Outputs | Live state, maps, histories, alarms, operational reports and billing records |

## Data flow

1. A field sensor measures level or flow and sends a payload through a gateway.
2. MQTT/LoRaWAN listeners validate and decode it while retaining the raw-message audit record.
3. Django stores calibrated readings and updates gateway/device state in MySQL.
4. Redis-backed Channels sends live updates to authorised dashboards.
5. REST endpoints provide history, configuration, alarms and reports, scoped to the authenticated project.
6. Operators interpret alerts and decide whether to inspect, pump, distribute, or escalate. The system does not autonomously control physical equipment.

## Digital-twin boundary

The current twin is a data twin: it represents identity, configuration, position, live state, history, and alarms for physical water assets. The Qwen2 integration is intended to add forecast state, anomaly evidence, and explanatory recommendations. Those capabilities remain outside the operational boundary until the runtime, API, persistence, validation, and interface work is committed and tested. Hydraulic simulation and autonomous optimisation remain future modules.
