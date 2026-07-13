# Testing and validation evidence

## Automated commands

```bash
python manage.py check
SECURE_SSL_REDIRECT=False python manage.py test api ingestion realtime mutare
SECURE_SSL_REDIRECT=False python manage.py test api.tests_ai
cd frontend
npm ci
npm run check
npm run build
cd ../frontend_debug && npm ci && npm run build
```

Record the date, commit, environment, command, and unedited result below after executing each check.

| Date/commit | Check | Result | Evidence/issue |
|---|---|---|---|
| 2026-07-11 / based on `25c69a9` | Django system check | Pass | No blocking issues; missing generated static directory warning identified and corrected |
| 2026-07-11 / based on `25c69a9` | Backend tests | Pass | 17 tests passed using `SECURE_SSL_REDIRECT=False` |
| 2026-07-11 / based on `25c69a9` | TypeScript check | Pass after fixes | Removed unused icon component/dependencies and corrected stale callback and DOM style typing |
| 2026-07-11 / based on `25c69a9` | Production frontend build | Pass with warning | Vite build passed; main JS chunk is about 2.35 MB and needs code splitting |
| 2026-07-11 / based on `25c69a9` | npm dependency audit | Needs remediation | 32 findings: 1 low, 19 moderate, 10 high, 2 critical; review direct/transitive upgrades before deployment |
| 2026-07-13 | HydroTwin AI unit tests | Pass | 5 tests covering forecasts, physical clamping, empty data, deterministic navigation and off-topic fencing |
| 2026-07-13 | `/debug` production frontend build | Pass with warnings | Vite build completed; dependency audit and large-bundle warnings remain documented technical debt |

## Required scenario validation

- Authentication succeeds/fails correctly and project data cannot cross user scope.
- Valid sensor payload creates an audit message and calibrated reading.
- Invalid/duplicate/missing payloads fail safely and are diagnosable.
- Live dashboard updates after an ingested reading.
- Alarm thresholds, reminders, acknowledgement, and offline events behave as documented.
- History filters and report totals match known sample calculations.
- Backup can be restored into an isolated environment.
- Mobile navigation, contrast, keyboard flow, and low-bandwidth behaviour are reviewed.

## User validation log

Do not invent feedback. Record participant role (not unnecessary personal details), task, observation, change made, and retest result. Obtain permission before quoting or naming an institution.

## AI validation

We have unit-tested the implemented forecast bounds, empty-data handling, deterministic navigation, and off-topic fencing. Before relying on predictions for high-impact operational decisions, we will add chronological evaluation results, baseline comparisons, error and false-alarm analysis, pinned model-version evidence, and formal water-domain expert review.
