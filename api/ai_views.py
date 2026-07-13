"""Authenticated endpoints for database-grounded AI analytics."""

from django.conf import settings
from django.core.cache import cache
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from api.services.ai_analytics import answer_monitoring_question, build_forecast_payload, call_qwen_report


ANALYSIS_PRESETS = {
    'operational_outlook': {'label': '24-hour operational outlook', 'history_days': 7},
    'depletion_risk': {'label': 'Depletion and critical-level risk', 'history_days': 14},
    'data_quality': {'label': 'Sensor and forecast data quality', 'history_days': 30},
}


def _user_project(user) -> str:
    try:
        return str(user.profile.project or 'masvingo').strip().lower()
    except Exception:
        return 'masvingo'


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ai_status(request):
    if _user_project(request.user) != 'masvingo':
        return Response({'detail': 'This analytics page is scoped to Masvingo telemetry.'}, status=403)
    return Response({
        'service': 'HydroTwin AI Analytics',
        'model': getattr(settings, 'OLLAMA_MODEL', 'qwen2:1.5b'),
        'forecast_method': 'hourly linear baseline',
        'narrative_method': 'local Ollama/Qwen2 grounded report',
        'advisory_only': True,
        'analysis_presets': ANALYSIS_PRESETS,
    })


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ai_forecast_report(request):
    if _user_project(request.user) != 'masvingo':
        return Response({'detail': 'This analytics page is scoped to Masvingo telemetry.'}, status=403)

    analysis_type = str(request.data.get('analysis_type', 'operational_outlook')).strip()
    if analysis_type not in ANALYSIS_PRESETS:
        return Response({'detail': 'Unsupported analysis type.'}, status=400)
    preset = ANALYSIS_PRESETS[analysis_type]
    try:
        history_days = int(request.data.get('history_days', preset['history_days']))
    except (TypeError, ValueError):
        return Response({'detail': 'history_days must be an integer.'}, status=400)
    history_days = max(3, min(history_days, 30))
    force = bool(request.data.get('force', False))
    cache_key = f'ai-report:masvingo:{request.user.pk}:{analysis_type}:{history_days}'
    if not force:
        cached = cache.get(cache_key)
        if cached:
            return Response({**cached, 'cached': True})

    forecast = build_forecast_payload(history_days)
    if not any(tank.get('status') == 'ok' for tank in forecast['tanks']):
        return Response(
            {'detail': 'No calibrated Masvingo telemetry is available for the selected period.', 'forecast': forecast},
            status=status.HTTP_422_UNPROCESSABLE_ENTITY,
        )

    response_data = {
        'forecast': forecast,
        'ai': {'available': False, 'model': getattr(settings, 'OLLAMA_MODEL', 'qwen2:1.5b')},
        'cached': False,
        'advisory_only': True,
        'analysis_type': analysis_type,
        'analysis_label': preset['label'],
    }
    try:
        ai_result = call_qwen_report(forecast, analysis_type=analysis_type)
        response_data['ai'] = {'available': True, **ai_result}
    except RuntimeError as exc:
        response_data['ai']['error'] = str(exc)

    cache.set(cache_key, response_data, timeout=600)
    return Response(response_data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def ai_chat(request):
    if _user_project(request.user) != 'masvingo':
        return Response({'detail': 'This assistant is scoped to Masvingo telemetry.'}, status=403)
    question = request.data.get('question', '')
    if not isinstance(question, str) or not question.strip():
        return Response({'detail': 'question is required.'}, status=400)
    if len(question) > 400:
        return Response({'detail': 'question must be 400 characters or fewer.'}, status=400)

    rate_key = f'ai-chat-rate:{request.user.pk}'
    request_count = cache.get(rate_key, 0)
    if request_count >= 12:
        return Response({'detail': 'Please wait before sending another monitoring question.'}, status=429)
    if request_count == 0:
        cache.set(rate_key, 1, timeout=60)
    else:
        try:
            cache.incr(rate_key)
        except ValueError:
            cache.set(rate_key, request_count + 1, timeout=60)

    try:
        return Response(answer_monitoring_question(question))
    except ValueError as exc:
        return Response({'detail': str(exc)}, status=400)
    except RuntimeError as exc:
        return Response({'detail': str(exc)}, status=503)
