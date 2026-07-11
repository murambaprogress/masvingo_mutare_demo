# Data and AI usage note

## Current data

The schema accepts timestamped radar/analogue tank readings, LoRaWAN flowmeter readings, gateway health, asset configuration, alarm events, and operational records.

Files under `frontend/client/src/data/sample/` are synthetic samples used for interface testing.

Potential quality limitations include calibration error, drift, missing packets, duplicate payloads, clock skew, gateway outages, incorrect tank geometry, and incomplete maintenance records. Raw payload retention and calibrated fields support later audit and correction.

## AI status and justification

No trained predictive model is included in this submission version. Present functionality includes deterministic calibration, thresholds, aggregation, health scoring, and trend visualisation. These are useful analytics but are not claimed as machine learning.

The proposed AI module addresses decisions that fixed thresholds cannot handle well:

- multi-horizon tank-level and depletion-time forecasting;
- anomaly detection for possible leakage, sensor faults, or unusual demand;
- ranked recommendations for pumping, inspection, or irrigation scheduling.

## Proposed validation gate

Before an AI feature is labelled operational, the team will:

1. Establish naive persistence and seasonal baselines.
2. Split evaluation data chronologically to avoid future-data leakage.
3. Report MAE/RMSE for forecasts and precision/recall plus false alarms for anomalies.
4. Evaluate results separately by asset, season, missing-data rate, and connectivity condition.
5. Review recommendations with water-domain operators.
6. Display uncertainty and log inputs, model version, output, reviewer, and outcome.
7. Keep a human approval step; no model output will directly operate pumps or valves.

## Responsible use

The tool supports—not replaces—qualified operational judgement. Low confidence, stale data, or offline sensors must be visible. Operators can reject recommendations. Model performance must be monitored after deployment, and models must be withdrawn or reverted to deterministic rules if validation thresholds are not maintained.
