# Ollama/Qwen2 integration specification

## Status

Integration in progress. This document defines the intended technical boundary and completion evidence; it does not assert that the runtime or endpoints exist in the current commit.

## Intended data flow

```mermaid
flowchart LR
  DB[(Operational MySQL)] --> ETL[Validated window extraction]
  WH[(Analytics warehouse)] --> ETL
  ETL --> FE[Feature and context builder]
  FE --> OL[Local Ollama runtime]
  OL --> Q[Qwen2 model]
  Q --> V[Schema and range validation]
  V --> R[(Versioned prediction records)]
  R --> API[Authenticated prediction API]
  API --> UI[Forecast and anomaly views]
  UI --> H[Human review]
```

The AI service will use a read-only database account or a bounded query service. It must not receive database credentials in prompts, execute generated SQL, or directly control pumps, valves, gateways, or alarms.

## Input contract

- asset identifier and type;
- calibrated timestamped levels, volumes, inflows, outflows, and flow totals;
- missing-data and sensor-health indicators;
- tank geometry and operational thresholds;
- bounded historical and seasonal aggregates;
- explicit forecast horizon and schema version.

Personal account, authentication, billing, and unrelated asset data must be excluded from model context.

## Output contract

The integration will require schema-valid JSON containing:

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

## Completion criteria

The feature can be described as implemented only when the repository contains:

1. Ollama/Qwen2 configuration and reproducible setup instructions.
2. A bounded data/warehouse extraction service.
3. Versioned input and output schemas.
4. Authenticated forecast/anomaly endpoints.
5. Prediction persistence and audit fields.
6. Dashboard rendering with uncertainty and stale-data warnings.
7. Unit, integration, timeout, malformed-output, and permission tests.
8. Chronological baseline comparison and recorded validation metrics.
9. Demonstration evidence using synthetic or authorised telemetry.
