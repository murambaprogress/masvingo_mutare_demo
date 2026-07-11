# ChirpStack test stack

This folder contains a self-contained Docker Compose bundle for bringing up the ChirpStack LoRaWAN stack (PostgreSQL, Redis, Mosquitto, ChirpStack application server, and ChirpStack Gateway Bridge) on the Hostinger VPS.

## Quick start
1. Copy the sample environment file and edit the secrets:
   ```bash
   cd deployment/chirpstack
   cp .env.chirpstack.example .env.chirpstack
   $EDITOR .env.chirpstack
   ```
   Make sure the MQTT username/password match what you plan to configure in Django (`LORAWAN_MQTT_*`), and that the exposed ports (HTTP `8082`, MQTT `1885`, Semtech UDP `1700`) are open on `72.62.135.177`.
2. Bring the stack online:
   ```bash
   docker compose --env-file .env.chirpstack up -d
   ```
   The ChirpStack web UI will be available at `http://72.62.135.177:8082/` (or through `srv1257005.hstgr.cloud` once DNS is configured).
3. After the containers are healthy, open the web UI and follow the prompt to create the first administrator account (recent ChirpStack builds require doing this via the browser instead of the CLI helper script).
4. Point your physical LoRaWAN gateway at `72.62.135.177` port `1700/UDP` (Semtech packet forwarder). The gateway bridge forwards packets into Mosquitto so that the Django ingestion service can consume them.

## Next steps
- Use the ChirpStack UI to create a tenant, device profile, application, and register each flowmeter’s DevEUI.
- Configure an `HTTP Integrations -> MQTT` application within ChirpStack or simply use the default `application/+/device/+/event/up` topic.
- Mirror the MQTT credentials/host/port from `.env.chirpstack` into your Django environment variables (`LORAWAN_MQTT_BROKER`, `LORAWAN_MQTT_PORT`, `LORAWAN_MQTT_USER`, `LORAWAN_MQTT_PASSWORD`).
- Update security controls (Mosquitto ACLs, TLS certs, firewall rules) before promoting this stack beyond lab testing.
