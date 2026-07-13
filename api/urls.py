"""
API URL configuration.
"""

from django.urls import path
from rest_framework.authtoken.views import obtain_auth_token
from . import views
from . import admin_views
from . import billing_views
from . import ai_views

app_name = 'api'

urlpatterns = [
    # AI-assisted, database-grounded forecasts and reports
    path('ai/status', ai_views.ai_status, name='ai_status'),
    path('ai/forecast-report', ai_views.ai_forecast_report, name='ai_forecast_report'),
    path('ai/chat', ai_views.ai_chat, name='ai_chat'),

    # Auth / Registration
    path('auth/register', views.register, name='register'),
    path('auth/login', views.login_user, name='login'),
    path('auth/logout', views.logout_user, name='logout'),
    path('auth/verify-email', views.verify_email, name='verify_email'),
    path('auth/resend-verification', views.resend_verification, name='resend_verification'),
    path('auth/mfa/verify', views.mfa_verify, name='mfa_verify'),
    path('auth/token/', obtain_auth_token, name='token'),  # Legacy token endpoint
    
    # Account
    path('account/me', views.me, name='me'),
    path('account/password', views.change_password, name='change_password'),
    path('account/device-sessions', views.device_sessions, name='device_sessions'),

    # Billing documents
    path('billing/documents', billing_views.documents, name='billing_documents'),
    path('billing/documents/<int:document_id>', billing_views.document_detail, name='billing_document_detail'),
    path('billing/documents/<int:document_id>/status', billing_views.document_status, name='billing_document_status'),
    path('billing/share/<str:share_token>', billing_views.shared_document, name='billing_shared_document'),

    # Admin User Management
    path('admin/users', admin_views.admin_list_users, name='admin_list_users'),
    path('admin/users/create', admin_views.admin_create_user, name='admin_create_user'),
    path('admin/users/<int:user_id>', admin_views.admin_user_detail, name='admin_user_detail'),
    path('admin/users/<int:user_id>/reset-password', admin_views.admin_reset_password, name='admin_reset_password'),
    
    # Admin Stats
    path('admin/stats', admin_views.admin_dashboard_stats, name='admin_dashboard_stats'),
    
    # Admin MFA
    path('admin/mfa/setup', admin_views.admin_mfa_setup, name='admin_mfa_setup'),
    path('admin/mfa/enable', admin_views.admin_mfa_enable, name='admin_mfa_enable'),
    path('admin/mfa/disable', admin_views.admin_mfa_disable, name='admin_mfa_disable'),

    # Devices
    path('devices', views.devices, name='devices'),
    path('devices/<int:device_id>', views.device_detail, name='device_detail'),
    path('devices/tank-settings', views.update_tank_settings, name='update_tank_settings'),

    # Readings (AI1-AI3)
    path('readings/latest', views.latest_ai_reading, name='latest_ai_reading'),
    path('readings/history', views.ai_history, name='ai_history'),
    
    # Calibrated readings (with volume)
    path('readings/calibrated', views.calibrated_readings, name='calibrated_readings'),
    path('readings/calibrated/latest', views.calibrated_latest_per_tank, name='calibrated_latest_per_tank'),

    # Alarms
    path('alarms/config', views.alarm_config, name='alarm_config'),
    path('alarms/events', views.alarm_events, name='alarm_events'),
    path('alarms/events/<int:event_id>/ack', views.alarm_ack, name='alarm_ack'),
    path('alarms/summary', views.alarms_summary, name='alarms_summary'),
    path('alarms/recipients', views.alarm_recipients, name='alarm_recipients'),
    path('alarms/recipients/<int:recipient_id>', views.alarm_recipient_delete, name='alarm_recipient_delete'),

    # Legacy endpoints (kept for compatibility)
    path('latest/', views.latest_readings, name='latest'),
    path('history/', views.history, name='history'),
    path('gateways/', views.gateway_status_list, name='gateways'),
    path('gateways/<str:gateway_id>', views.gateway_status_detail, name='gateway_detail'),
    path('messages/', views.raw_messages, name='messages'),
    
    # User settings (cross-device sync)
    path('settings', views.user_settings, name='user_settings'),

    # Storage stats (dashboard)
    path('storage/stats', views.storage_stats, name='storage_stats'),

    # Dashboard
    path('dashboard/activity', views.dashboard_activity, name='dashboard_activity'),
    path('dashboard/signal-strength', views.dashboard_signal_strength, name='dashboard_signal_strength'),
    path('dashboard/volume-trend', views.dashboard_volume_trend, name='dashboard_volume_trend'),

    # LoRaWAN Flow Meters (Public - No Auth)
    path('flow-meters/devices', views.flow_meter_devices, name='flow_meter_devices'),
    path('flow-meters/readings/latest', views.flow_meter_readings_latest, name='flow_meter_readings_latest'),
    path('flow-meters/summary', views.flow_meter_summary, name='flow_meter_summary'),
    path('flow-meters/messages', views.flow_meter_messages, name='flow_meter_messages'),
]
