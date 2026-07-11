"""
URL configuration for HydroCloud project.

Domain routing (Nginx handles SPA serving):
  masvingocctelemetry.org → Masvingo radar dashboard (SPA from staticfiles/)
  chirongo.com            → Mutare LoRa dashboard (SPA from staticfiles_mutare/)

API routing (shared backend, both domains proxy /api/ here):
  /api/auth/              → Shared authentication
  /api/account/           → Shared account management
  /api/admin/             → Shared admin panel
  /api/masvingo/          → Masvingo radar APIs (alias of existing /api/ endpoints)
  /api/mutare/            → Mutare LoRaWAN flow meter APIs
  /api/                   → Legacy Masvingo API (backward compatible)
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
    """Health check endpoint for monitoring."""
    return JsonResponse({
        'status': 'healthy',
        'service': 'hydrocloud-django',
        'timestamp': datetime.now().isoformat(),
    })


def lorawan_monitor(request):
    """Serve the LoRaWAN monitor HTML page."""
    html_path = os.path.join(BASE_DIR, 'lorawan_monitor.html')
    with open(html_path, 'r') as f:
        return HttpResponse(f.read(), content_type='text/html')


urlpatterns = [
    path('admin/', admin.site.urls),

    # Shared auth & account (no project prefix needed)
    path('api/', include('api.urls', namespace='api')),

    # Namespaced APIs — Masvingo (alias to existing api app, separate namespace)
    path('api/masvingo/', include(('api.urls', 'api'), namespace='api_masvingo')),

    # Namespaced APIs — Mutare LoRaWAN
    path('api/mutare/', include('mutare.urls')),

    # Health & debug
    path('health/', health_check, name='health_check'),
    path('lorawan-monitor/', lorawan_monitor, name='lorawan_monitor'),

    # Serve Masvingo SPA build assets (Vite outputs /assets/… and /log2.svg)
    re_path(
        r'^assets/(?P<path>.+)$',
        serve,
        {'document_root': os.path.join(BASE_DIR, 'staticfiles', 'assets')},
        name='spa-assets',
    ),
    re_path(
        r'^(?P<path>log2\.svg)$',
        serve,
        {'document_root': os.path.join(BASE_DIR, 'staticfiles')},
        name='spa-logo',
    ),

    # Masvingo SPA (default / catch-all)
    path('', TemplateView.as_view(template_name='index.html'), name='spa-index'),
    re_path(
        r'^(?!admin/|api/|health/|static/|assets/|lorawan-monitor/).*$',
        TemplateView.as_view(template_name='index.html'),
        name='spa-fallback'
    ),
]
