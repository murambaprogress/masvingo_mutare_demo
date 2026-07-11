"""
URL configuration for LoRaWAN-only backend server.

This is the standalone URL config for the Mutare LoRaWAN flow meter system.
Runs independently from the Masvingo radar backend on a separate port.

Includes:
  /api/auth/        → Shared authentication (login, register, etc.)
  /api/account/     → Account management (me, password)
  /api/mutare/      → Mutare LoRaWAN flow meter APIs
  /api/admin/       → Admin user management
  /health/          → Health check
  /ws/              → WebSocket routes (via ASGI)
"""

from django.contrib import admin
from django.urls import path, include, re_path
from django.http import JsonResponse, HttpResponse
from django.views.generic import TemplateView
from django.views.static import serve
from datetime import datetime
import os

BASE_DIR = os.path.dirname(os.path.dirname(__file__))


def health_check(request):
    """Health check endpoint for LoRaWAN backend."""
    return JsonResponse({
        'status': 'healthy',
        'service': 'hydrocloud-lorawan',
        'timestamp': datetime.now().isoformat(),
    })


def lorawan_monitor(request):
    """Serve the LoRaWAN monitor HTML page."""
    html_path = os.path.join(BASE_DIR, 'lorawan_monitor.html')
    with open(html_path, 'r') as f:
        return HttpResponse(f.read(), content_type='text/html')


def mutare_spa(request, path=''):
    """Serve the Mutare SPA (for production builds)."""
    spa_dir = os.path.join(BASE_DIR, 'staticfiles_mutare')
    if path:
        file_path = os.path.join(spa_dir, path)
        if os.path.isfile(file_path):
            return serve(request, path, document_root=spa_dir)
    index_path = os.path.join(spa_dir, 'index.html')
    if os.path.isfile(index_path):
        with open(index_path, 'r') as f:
            return HttpResponse(f.read(), content_type='text/html')
    return HttpResponse('<h1>Mutare frontend not built yet</h1>', status=503)


urlpatterns = [
    # Django admin
    path('admin/', admin.site.urls),

    # Shared auth & account APIs (reuse from api app)
    path('api/', include('api.urls', namespace='api')),

    # Mutare LoRaWAN APIs
    path('api/mutare/', include('mutare.urls')),

    # Health & debug
    path('health/', health_check, name='health_check'),
    path('lorawan-monitor/', lorawan_monitor, name='lorawan_monitor'),

    # Mutare SPA (production)
    path('mutare/', mutare_spa, name='mutare-spa-index'),
    re_path(r'^mutare/(?P<path>.+)$', mutare_spa, name='mutare-spa-fallback'),

    # Default catch-all → Mutare SPA
    path('', mutare_spa, name='spa-index'),
    re_path(
        r'^(?!admin/|api/|health/|static/|mutare/|lorawan-monitor/).*$',
        mutare_spa,
        name='spa-fallback'
    ),
]
