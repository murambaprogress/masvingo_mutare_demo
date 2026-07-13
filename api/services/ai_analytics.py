"""Database-grounded forecasts and Ollama/Qwen2 reporting for Masvingo tanks."""

from __future__ import annotations

import json
import math
import urllib.error
import urllib.request
import re
import time
from datetime import timedelta

from django.conf import settings
from django.db import connection
from django.utils import timezone


MASVINGO_TANKS = {
    ('9YA123F0TFZ69A7T', 'I1'): 'Mucheke',
    ('9YA123F0TFZ69A7T', 'I2'): 'Chesvingo',
    ('9YA123F0TFZ69A7T', 'I3'): 'Runyararo',
    ('AZ805X1845U5C7DL', 'I1'): 'Rujeko A',
    ('AZ805X1845U5C7DL', 'I2'): 'Rujeko B',
}

SYSTEM_ROUTES = {
    'dashboard': ('Dashboard', '/debug/dashboard'),
    'live feed': ('Live Sensor Feed', '/debug/live-feed'),
    'sensor feed': ('Live Sensor Feed', '/debug/live-feed'),
    'data history': ('Data History', '/debug/data-history'),
    'history': ('Data History', '/debug/data-history'),
    'report': ('Project Data Report', '/debug/project-data-report'),
    'analytics': ('HydroTwin AI', '/debug/tank-analytics'),
    'forecast': ('HydroTwin AI', '/debug/tank-analytics'),
    'alarm': ('Alarms', '/debug/alarms'),
    'radar': ('Radar Monitor', '/debug/radar-monitor'),
    'diagnostic': ('Diagnostic Information', '/debug/diagnostic-information'),
    'map': ('Device Locations Map', '/debug/device-locations-map'),
    'settings': ('Level Sensor Settings', '/debug/levelsensor-settings'),
    'members': ('Members', '/debug/members'),
}

MONITORING_TERMS = {
    'water', 'tank', 'tanks', 'level', 'levels', 'volume', 'forecast', 'prediction', 'predict', 'trend',
    'alarm', 'alert', 'sensor', 'gateway', 'radar', 'telemetry', 'reading', 'status',
    'critical', 'depletion', 'capacity', 'falling', 'rising', 'current', 'low', 'mucheke', 'chesvingo', 'runyararo', 'rujeko',
    'dashboard', 'report', 'history', 'diagnostic', 'monitor', 'data', 'system', 'navigate',
}


def _clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


def forecast_series(points: list[dict], horizons: tuple[int, ...] = (6, 12, 24)) -> dict:
    """Return an auditable linear baseline forecast from hourly level percentages."""
    usable = [point for point in points if point.get('level_percent') is not None][-48:]
    if not usable:
        return {'status': 'no_data', 'forecasts': []}

    values = [float(point['level_percent']) for point in usable]
    current = values[-1]
    if len(values) < 3:
        slope = 0.0
    else:
        xs = list(range(len(values)))
        x_mean = sum(xs) / len(xs)
        y_mean = sum(values) / len(values)
        denominator = sum((x - x_mean) ** 2 for x in xs)
        slope = (
            sum((x - x_mean) * (y - y_mean) for x, y in zip(xs, values)) / denominator
            if denominator else 0.0
        )

    residuals = []
    if len(values) >= 3:
        intercept = (sum(values) / len(values)) - slope * (sum(range(len(values))) / len(values))
        residuals = [value - (intercept + slope * index) for index, value in enumerate(values)]
    rmse = math.sqrt(sum(value * value for value in residuals) / len(residuals)) if residuals else 0.0
    confidence = _clamp(100 - rmse * 5 - max(0, 12 - len(values)) * 3, 20, 95)

    forecasts = [
        {
            'horizon_hours': horizon,
            'level_percent': round(_clamp(current + slope * horizon), 1),
            'uncertainty_percent': round(max(2.0, rmse * math.sqrt(max(horizon, 1) / 6)), 1),
        }
        for horizon in horizons
    ]
    projected_critical_hours = None
    if slope < -0.01 and current > 30:
        projected_critical_hours = round((current - 30) / abs(slope), 1)

    return {
        'status': 'ok',
        'current_level_percent': round(current, 1),
        'hourly_slope_percent': round(slope, 3),
        'trend': 'rising' if slope > 0.05 else 'falling' if slope < -0.05 else 'stable',
        'confidence_percent': round(confidence, 1),
        'baseline_rmse_percent': round(rmse, 2),
        'projected_critical_hours': projected_critical_hours,
        'forecasts': forecasts,
    }


def load_hourly_tank_data(history_days: int) -> dict[str, list[dict]]:
    start = timezone.now() - timedelta(days=history_days)
    rows_by_tank = {name: [] for name in MASVINGO_TANKS.values()}
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT gateway_id, channel,
                   DATE_FORMAT(timestamp, '%%Y-%%m-%%d %%H:00:00') AS hour_bucket,
                   AVG(CASE WHEN tank_height > 0
                       THEN LEAST(100, GREATEST(0, level_meters / tank_height * 100))
                       ELSE NULL END) AS level_percent,
                   AVG(volume_liters) AS volume_liters,
                   COUNT(*) AS reading_count
            FROM calibrated_readings
            WHERE timestamp >= %s
              AND ((gateway_id = '9YA123F0TFZ69A7T' AND channel IN ('I1','I2','I3'))
                OR (gateway_id = 'AZ805X1845U5C7DL' AND channel IN ('I1','I2')))
            GROUP BY gateway_id, channel, hour_bucket
            ORDER BY hour_bucket ASC
            """,
            [start],
        )
        for gateway_id, channel, bucket, level, volume, count in cursor.fetchall():
            name = MASVINGO_TANKS.get((gateway_id, channel))
            if not name or level is None:
                continue
            rows_by_tank[name].append({
                'timestamp': str(bucket),
                'level_percent': round(float(level), 2),
                'volume_liters': round(float(volume or 0), 2),
                'reading_count': int(count),
            })
    return rows_by_tank


def build_forecast_payload(history_days: int) -> dict:
    series = load_hourly_tank_data(history_days)
    tanks = []
    for tank_name, points in series.items():
        result = forecast_series(points)
        result.update({
            'tank': tank_name,
            'data_points': len(points),
            'latest_timestamp': points[-1]['timestamp'] if points else None,
            'recent_history': points[-24:],
        })
        tanks.append(result)
    return {
        'generated_at': timezone.now().isoformat(),
        'history_days': history_days,
        'method': 'hourly linear baseline with Qwen2 narrative review',
        'tanks': tanks,
    }


def call_qwen_report(forecast_payload: dict, analysis_type: str = 'operational_outlook') -> dict:
    model = getattr(settings, 'OLLAMA_MODEL', 'qwen2:1.5b')
    base_url = getattr(settings, 'OLLAMA_BASE_URL', 'http://127.0.0.1:11434').rstrip('/')
    timeout = int(getattr(settings, 'OLLAMA_TIMEOUT_SECONDS', 120))
    compact_tanks = []
    for tank in forecast_payload['tanks']:
        compact_tanks.append({key: value for key, value in tank.items() if key != 'recent_history'})

    focus_by_type = {
        'operational_outlook': 'Summarise the next 24 hours and prioritise operational review actions.',
        'depletion_risk': 'Focus on falling levels, projected critical thresholds, uncertainty, and tanks requiring review.',
        'data_quality': 'Focus on missing, stale, sparse, inconsistent, or low-confidence data before discussing forecasts.',
    }
    focus = focus_by_type.get(analysis_type, focus_by_type['operational_outlook'])
    prompt = f"""You are assisting municipal water operations. Use only the supplied computed data.
Do not invent causes, rainfall, demand, leaks, failures, or measurements. Treat forecasts as advisory.
Analysis focus: {focus}
Return JSON with exactly these keys:
summary (string), system_outlook (string), risks (array of objects with tank, severity, finding, evidence),
recommended_actions (array of objects with priority, tank, action, reason), data_quality_notes (array of strings).
Severity must be low, medium, high, or critical. Mention uncertainty and stale/missing data.

Computed telemetry and forecasts:
{json.dumps({'generated_at': forecast_payload['generated_at'], 'history_days': forecast_payload['history_days'], 'tanks': compact_tanks})}
"""
    body = json.dumps({
        'model': model,
        'prompt': prompt,
        'format': 'json',
        'stream': False,
        'keep_alive': '15m',
        'options': {'temperature': 0.1, 'num_ctx': 3072, 'num_predict': 700},
    }).encode('utf-8')
    request = urllib.request.Request(
        f'{base_url}/api/generate', data=body,
        headers={'Content-Type': 'application/json'}, method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            envelope = json.loads(response.read().decode('utf-8'))
        report = json.loads(envelope.get('response', '{}'))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
        raise RuntimeError(f'Ollama report generation failed: {exc}') from exc

    required = {'summary', 'system_outlook', 'risks', 'recommended_actions', 'data_quality_notes'}
    if not isinstance(report, dict) or not required.issubset(report):
        raise RuntimeError('Qwen2 returned an invalid report schema')
    if not all(isinstance(report[key], list) for key in ('risks', 'recommended_actions', 'data_quality_notes')):
        raise RuntimeError('Qwen2 returned invalid report collections')
    return {'model': model, 'report': report}


def _navigation_response(question: str) -> dict | None:
    normalized = question.lower().strip()
    navigation_intent = any(term in normalized for term in ('open ', 'go to', 'take me', 'navigate', 'show me', 'where is'))
    if not navigation_intent:
        return None
    for keyword, (label, route) in SYSTEM_ROUTES.items():
        if keyword in normalized:
            return {
                'answer': f'Open {label} to continue.',
                'source': 'system_navigation',
                'navigation': {'label': label, 'route': route},
                'suggestions': ['Show current tank status', 'Which tanks are falling?', 'Open live sensor feed'],
            }
    return {
        'answer': 'I can navigate to the dashboard, live feed, data history, reports, alarms, radar monitor, diagnostics, map, or sensor settings.',
        'source': 'system_navigation',
        'navigation': None,
        'suggestions': ['Open dashboard', 'Open data history', 'Open alarms'],
    }


def answer_monitoring_question(question: str) -> dict:
    question = re.sub(r'\s+', ' ', question).strip()[:400]
    if not question:
        raise ValueError('Enter a water monitoring or navigation question.')

    navigation = _navigation_response(question)
    if navigation:
        navigation['latency_ms'] = 0
        return navigation

    words = set(re.findall(r"[a-z0-9]+", question.lower()))
    if not words.intersection(MONITORING_TERMS):
        return {
            'answer': 'I am restricted to Masvingo water telemetry, tank forecasts, alarms, sensors, reports, and system navigation.',
            'source': 'scope_guard',
            'navigation': None,
            'suggestions': ['Show current tank status', 'Which tanks are falling?', 'Open dashboard'],
            'latency_ms': 0,
        }

    started = time.monotonic()
    forecast = build_forecast_payload(7)
    valid_tanks = [tank for tank in forecast['tanks'] if tank.get('status') == 'ok']
    normalized = question.lower()
    if ('falling' in normalized or 'rising' in normalized) and ('which' in normalized or 'what' in normalized):
        direction = 'falling' if 'falling' in normalized else 'rising'
        matches = [tank['tank'] for tank in valid_tanks if tank.get('trend') == direction]
        answer = f"{', '.join(matches)} {'are' if len(matches) != 1 else 'is'} currently {direction}." if matches else f'No tanks have a clearly {direction} hourly baseline trend.'
        return {'answer': answer, 'source': 'database_fast_path', 'navigation': {'label': 'HydroTwin AI', 'route': '/debug/tank-analytics'}, 'suggestions': ['Show current tank status', 'Are any tanks projected below 30%?', 'Open live sensor feed'], 'latency_ms': round((time.monotonic() - started) * 1000), 'data_generated_at': forecast['generated_at']}
    if any(phrase in normalized for phrase in ('current tank status', 'current levels', 'tank levels')):
        statuses = ', '.join(f"{tank['tank']} {tank.get('current_level_percent', 0):.1f}% ({tank.get('trend', 'stable')})" for tank in valid_tanks)
        return {'answer': statuses or 'No current calibrated tank data is available.', 'source': 'database_fast_path', 'navigation': {'label': 'Live Sensor Feed', 'route': '/debug/live-feed'}, 'suggestions': ['Which tanks are falling?', 'Are any tanks projected below 30%?', 'Open data history'], 'latency_ms': round((time.monotonic() - started) * 1000), 'data_generated_at': forecast['generated_at']}
    if '30%' in normalized or 'below 30' in normalized or 'critical within' in normalized:
        matches = [tank['tank'] for tank in valid_tanks if tank.get('projected_critical_hours') is not None and tank['projected_critical_hours'] <= 24]
        answer = f"Projected below 30% within 24 hours: {', '.join(matches)}." if matches else 'No tank is currently projected to cross below 30% within 24 hours using the hourly baseline.'
        return {'answer': answer, 'source': 'database_fast_path', 'navigation': {'label': 'HydroTwin AI', 'route': '/debug/tank-analytics'}, 'suggestions': ['Show current tank status', 'Which tanks are falling?', 'Open alarms'], 'latency_ms': round((time.monotonic() - started) * 1000), 'data_generated_at': forecast['generated_at']}
    compact = [{key: value for key, value in tank.items() if key != 'recent_history'} for tank in forecast['tanks']]
    model = getattr(settings, 'OLLAMA_CHAT_MODEL', 'qwen2:1.5b')
    base_url = getattr(settings, 'OLLAMA_BASE_URL', 'http://127.0.0.1:11434').rstrip('/')
    timeout = min(int(getattr(settings, 'OLLAMA_TIMEOUT_SECONDS', 120)), 60)
    approved_routes = sorted({route for _, route in SYSTEM_ROUTES.values()})
    prompt = f"""You are HydroTwin AI, a fenced assistant for the Masvingo water telemetry system.
Answer only from the supplied tank forecast data and approved route list. Do not answer general knowledge,
write creative content, provide code, or infer weather, leaks, demand, causes, or equipment failures.
Be concise (maximum 120 words). State when evidence is sparse or uncertain.
Return JSON with: answer (string), cited_tanks (array of strings), suggested_route (string or null),
suggested_route_label (string or null), follow_up (array of 2 short water-monitoring questions).
Suggested route must be null or one of: {json.dumps(approved_routes)}.

Question: {question}
Database-grounded tank data: {json.dumps(compact)}
"""
    body = json.dumps({
        'model': model, 'prompt': prompt, 'format': 'json', 'stream': False, 'keep_alive': '30m',
        'options': {'temperature': 0, 'num_ctx': 2048, 'num_predict': 260},
    }).encode('utf-8')
    request = urllib.request.Request(f'{base_url}/api/generate', data=body, headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            envelope = json.loads(response.read().decode('utf-8'))
        result = json.loads(envelope.get('response', '{}'))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError) as exc:
        raise RuntimeError(f'Chat assistant failed: {exc}') from exc

    route = result.get('suggested_route')
    if route not in approved_routes:
        route = None
    label = next((label for label, candidate in SYSTEM_ROUTES.values() if candidate == route), None)
    answer = str(result.get('answer', '')).strip()
    if not answer:
        raise RuntimeError('Chat assistant returned an empty answer')
    return {
        'answer': answer,
        'source': 'qwen2_database_context',
        'model': model,
        'cited_tanks': [str(item) for item in result.get('cited_tanks', [])][:5],
        'navigation': {'label': label, 'route': route} if route and label else None,
        'suggestions': [str(item) for item in result.get('follow_up', [])][:3],
        'latency_ms': round((time.monotonic() - started) * 1000),
        'data_generated_at': forecast['generated_at'],
    }
