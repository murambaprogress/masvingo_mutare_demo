# Known limitations

- The Ollama/Qwen2 forecasting and anomaly-detection integration is in progress but is not implemented in this repository version. Optimisation and hydraulic simulation are also not implemented.
- Threshold alerts can indicate abnormal conditions but cannot prove leakage or determine its cause.
- Included JSON data is synthetic and intended only for interface testing.
- Live operation requires correctly installed and calibrated sensors, gateway connectivity, MQTT/LoRaWAN infrastructure, MySQL, and Redis.
- Offline-first field data capture, SMS/USSD access, and local-language interfaces are not yet implemented.
- Automated backup verification, restore drills, penetration testing, load testing, and formal accessibility testing remain to be documented.
- Some deployment values and domains are specific to the existing installation and must be replaced for a new institution.
- Tank-volume accuracy depends on correct geometry and calibration settings.
- The repository does not include confidential production credentials or operational databases, so reviewers should use sample or synthetic data.
