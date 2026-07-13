# Technical deployment

We deploy HydroTwin AI using the following service topology and operational controls.

## Topology

- Field sensors connect to MQTT-capable or LoRaWAN gateways.
- ChirpStack handles LoRaWAN network traffic where enabled.
- Django ingestion workers decode and persist telemetry.
- Django/Daphne serves REST and WebSocket traffic behind Nginx.
- MySQL stores configuration, telemetry, events, and audit records.
- Redis provides the Channels layer for live dashboard updates.
- React static assets are built with Vite and served through the web tier.

## Service management

Systemd unit templates in `deployment/` manage the API, MQTT listeners, LoRaWAN listener, flowmeter poller, and gateway monitor. Nginx terminates HTTP/WebSocket traffic and proxies to Daphne. ChirpStack and its supporting services can run through the supplied Docker Compose configuration.

## Configuration and secrets

Copy `.env.example` to `.env` and replace all placeholders. Production credentials must be supplied through environment variables and excluded from Git. Set restrictive allowed hosts and CORS origins, enable HTTPS/WSS, and use protected MQTT connections.

## Monitoring and recovery

- Monitor the health endpoint, application logs, service status, gateway last-seen values, alarm events, database capacity, Redis, MQTT, and certificate expiry.
- Create encrypted daily database backups with off-host retention.
- Test restoration into an isolated environment on a schedule.
- Recover application code from a tagged Git revision and rebuild frontend assets from the lockfile.
- Record deployments, schema migrations, failures, and restore exercises.

## Connectivity behaviour

Gateway retry/buffering depends on the installed hardware. The application records last-seen state and raises offline conditions. Offline-first browser capture and SMS/USSD access are not currently implemented.

## Release stages

1. Provision isolated services and non-production credentials.
2. Apply migrations and load synthetic test data.
3. Run backend tests, frontend checks, build, and endpoint smoke tests.
4. Connect one gateway and verify raw, calibrated, API, WebSocket, and alarm flows.
5. Enable additional assets incrementally while monitoring load and data quality.
