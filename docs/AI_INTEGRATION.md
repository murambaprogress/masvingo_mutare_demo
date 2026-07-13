# Ollama/Qwen2 integration specification

## Status

We have implemented the MVP forecast service, authenticated endpoints, fixed analysis presets, Qwen2 report generation, scope-fenced chat, deterministic navigation, response validation, caching, throttling, frontend views, and tests in this repository.

## Implemented data flow

```mermaid
flowchart LR
  DB[(Operational MySQL)] --> ETL[Validated window extraction]
  ETL --> FE[Feature and context builder]
  FE --> OL[Local Ollama runtime]
  OL --> Q[Qwen2 model]
  Q --> V[Schema and range validation]
  V --> R[(Versioned prediction records)]
  R --> API[Authenticated prediction API]
  API --> UI[Forecast and anomaly views]
  UI --> H[Human review]
```

Our backend performs bounded predefined telemetry queries and passes only compact computed context to Ollama. We do not give the model database credentials or permission to execute generated SQL or directly control pumps, valves, gateways, or alarms.

## Input contract

- asset identifier and type;
- calibrated timestamped levels, volumes, inflows, outflows, and flow totals;
- missing-data and sensor-health indicators;
- tank geometry and operational thresholds;
- bounded historical and seasonal aggregates;
- explicit forecast horizon and schema version.

Personal account, authentication, billing, and unrelated asset data must be excluded from model context.

## Output contract

The integration requires schema-valid JSON containing:

- asset and model identifiers;
- generated-at timestamp and forecast horizon;
- predicted level/volume or depletion time;
- uncertainty or confidence indicator;
- anomaly category and score where applicable;
- evidence timestamps/aggregates used for the result;
- concise explanation and recommended human-review action;
- warnings for stale, incomplete, or out-of-range input.

Invalid JSON, missing fields, non-finite values, impossible ranges, stale inputs, and runtime timeouts must fail closed and must not create an operational recommendation.

## Runtime controls

- Pin the exact Ollama and Qwen2 model versions/digests.
- Configure request timeout, concurrency, memory limits, and maximum context size.
- Log model version, prompt/schema version, input window identity, latency, validation outcome, and reviewer outcome without logging secrets.
- Cache only versioned results and invalidate them when source data, calibration, or model version changes.
- Restrict the service to the internal network and authenticated backend calls.

## Implemented controls

1. Local-only Ollama configuration with separate report/chat model settings.
2. Bounded hourly aggregation for five configured Masvingo tanks.
3. Authenticated, project-scoped forecast, status, and chat endpoints.
4. Three fixed report presets; unsupported analysis types are rejected.
5. Fenced chatbot scope, approved route allowlist, input length cap, and request throttling.
6. Deterministic fast paths for navigation and common monitoring questions.
7. Required-key validation for Qwen2 report JSON and fail-closed error handling.
8. Forecast/report caching and model keep-alive settings for response speed.
9. Frontend rendering of uncertainty, confidence, errors, risks, and advisory warnings.

## Remaining validation work

Chronological comparison against additional seasonal baselines, persisted prediction audit records, load testing, and formal domain-expert accuracy evaluation remain required before high-impact operational reliance.
