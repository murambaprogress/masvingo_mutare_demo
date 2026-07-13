# Data and AI usage note

## Current data

The schema accepts timestamped radar/analogue tank readings, LoRaWAN flowmeter readings, gateway health, asset configuration, alarm events, and operational records.

Files under `frontend/client/src/data/sample/` are synthetic samples used for interface testing.

Potential quality limitations include calibration error, drift, missing packets, duplicate payloads, clock skew, gateway outages, incorrect tank geometry, and incomplete maintenance records. Raw payload retention and calibrated fields support later audit and correction.

## AI implementation status

I implemented an Ollama-hosted Qwen2 integration, deterministic hourly baseline forecasting, authenticated AI endpoints, fixed analysis presets, grounded structured reports, and a fenced monitoring/navigation assistant. I run Qwen2 locally and provide bounded computed context rather than database credentials or unrestricted database access.

My implemented MVP provides:

- 6-, 12-, and 24-hour tank-level baseline forecasts;
- trend, confidence, baseline-error, uncertainty, and projected critical-level indicators;
- grounded summaries, risk notes, data-quality notes, and ranked human-review actions;
- restricted chatbot answers for database-backed water monitoring and approved navigation.

Qwen2 receives bounded, read-only, structured time-series summaries rather than unrestricted database access. Report responses are validated against required keys; invalid or timed-out responses fail closed while deterministic forecasts remain available. See `AI_INTEGRATION.md` for the technical contract.

## Validation requirements

Before forecasts are used for operational decisions, I will coordinate the following validation work with the technical team and water-domain operators:

1. Establish naive persistence and seasonal baselines.
2. Split evaluation data chronologically to avoid future-data leakage.
3. Report MAE/RMSE for forecasts and precision/recall plus false alarms for anomalies.
4. Evaluate results separately by asset, season, missing-data rate, and connectivity condition.
5. Review recommendations with water-domain operators.
6. Display uncertainty and log inputs, model version, output, reviewer, and outcome.
7. Keep a human approval step; no model output will directly operate pumps or valves.

## Responsible use

The tool supports—not replaces—qualified operational judgement. Low confidence, stale data, or offline sensors must be visible. Operators can reject recommendations. Model performance must be monitored after deployment, and models must be withdrawn or reverted to deterministic rules if validation thresholds are not maintained.
