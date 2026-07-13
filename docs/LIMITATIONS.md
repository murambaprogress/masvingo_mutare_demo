# Known limitations

We document these limitations openly so the current technical boundary of our implementation is clear:

- Forecasts use an hourly linear baseline; trained seasonal forecasting, optimisation, hydraulic simulation, and validated anomaly classification are not yet implemented.
- Qwen2 provides grounded narrative assistance but is not the numerical forecasting engine.
- Threshold alerts can indicate abnormal conditions but cannot prove leakage or determine its cause.
- Included JSON data is synthetic and intended only for interface testing.
- Live operation requires correctly installed and calibrated sensors, gateway connectivity, MQTT/LoRaWAN infrastructure, MySQL, and Redis.
- Offline-first field data capture, SMS/USSD access, and local-language interfaces are not yet implemented.
- Automated backup verification, restore drills, penetration testing, load testing, and formal accessibility testing remain to be documented.
- Some deployment values and domains are specific to the existing installation and must be replaced for a new institution.
- Tank-volume accuracy depends on correct geometry and calibration settings.
- The repository does not include confidential production credentials or operational databases, so reviewers should use sample or synthetic data.
