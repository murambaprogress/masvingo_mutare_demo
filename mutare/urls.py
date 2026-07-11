"""
Mutare LoRaWAN Flow Meter API URLs.

All endpoints are prefixed with /api/mutare/ in the root URL config.
Uses shared authentication from the api app.
"""

from django.urls import path
from . import views

app_name = 'mutare'

urlpatterns = [
    # Flow Meter Devices
    path('devices', views.devices, name='devices'),
    path('devices/<str:dev_eui>', views.device_detail, name='device_detail'),

    # Flow Meter Readings
    path('readings/latest', views.readings_latest, name='readings_latest'),
    path('readings/history', views.readings_history, name='readings_history'),

    # Summary / Dashboard
    path('summary', views.summary, name='summary'),

    # Raw LoRaWAN Messages (Debug)
    path('messages', views.messages, name='messages'),

    # Flow Meter Settings (per-device config)
    path('settings', views.flow_settings, name='flow_settings'),
    path('settings/<str:dev_eui>', views.flow_settings_detail, name='flow_settings_detail'),

    # Dashboard (for LoRa frontend)
    path('dashboard/stats', views.dashboard_stats, name='dashboard_stats'),
    path('dashboard/activity', views.dashboard_activity, name='dashboard_activity'),
    path('dashboard/volume-trend', views.dashboard_volume_trend, name='dashboard_volume_trend'),
    path('dashboard/total-volume', views.dashboard_total_volume, name='dashboard_total_volume'),

    # Gateway status (LoRaWAN devices as gateways)
    path('gateways', views.gateways, name='gateways'),

    # Gateway config (editable metadata)
    path('gateway-config', views.gateway_config_list, name='gateway_config_list'),
    path('gateway-config/<str:gateway_id>', views.gateway_config_update, name='gateway_config_update'),

    # Alarm config (per-device thresholds)
    path('alarm-config', views.alarm_config_list, name='alarm_config_list'),
    path('alarm-config/<str:dev_eui>', views.alarm_config_detail, name='alarm_config_detail'),

    # Alarm events (history + acknowledge)
    path('alarm-events', views.alarm_events, name='alarm_events'),
    path('alarm-events/<int:event_id>/ack', views.alarm_event_acknowledge, name='alarm_event_ack'),

    # Alarm summary
    path('alarm-summary', views.alarm_summary, name='alarm_summary'),

    # Report data
    path('report/devices', views.report_devices, name='report_devices'),
    path('report/data', views.report_data, name='report_data'),
]
