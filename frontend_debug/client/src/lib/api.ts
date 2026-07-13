/**
 * API Client for HydroCloud Django Backend
 * Handles authentication, requests, and WebSocket connections
 */

// Backend API base URL
// Default to same-origin so frontend and backend share the same server.
// In dev, Vite proxies /api and /ws to the Django backend.
const defaultOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:3000';
const defaultWsProto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss' : 'ws';
const defaultWsHost = typeof window !== 'undefined' ? window.location.host : '127.0.0.1:3000';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || defaultOrigin;
export const WS_BASE_URL = import.meta.env.VITE_WS_BASE_URL || `${defaultWsProto}://${defaultWsHost}`;

// Token storage key
const TOKEN_KEY = 'hydrocloud_token';

// Event fired when the API determines the current auth session is invalid.
// AuthContext listens for this to clear user state and trigger a clean re-login flow.
export const AUTH_INVALID_EVENT = 'hydrocloud_auth_invalid';

// --------------------- Token Management ---------------------

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

// --------------------- HTTP Client ---------------------

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
}

async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuth = false, headers: customHeaders, ...fetchOptions } = options;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  // Add auth token if available and not skipped
  if (!skipAuth) {
    const token = getToken();
    if (token) {
      headers['Authorization'] = `Token ${token}`;
    }
  }

  const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...fetchOptions,
      headers,
    });
  } catch (e: any) {
    // Browser throws TypeError: Failed to fetch for network errors, DNS issues, blocked ports, mixed-content, etc.
    const hint =
      typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
        ? 'If you are using localhost, make sure you have an SSH tunnel/port-forward to the server.'
        : 'Check that the backend/frontend ports are reachable from your network (and not blocked by a firewall).';
    const err = new Error(`Network error while fetching ${url}. ${hint}`);
    (err as any).cause = e;
    throw err;
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));

    const isAuthProblem = (status: number, data: any) => {
      if (status === 401) return true;
      if (status !== 403) return false;

      const detail = typeof data?.detail === 'string' ? data.detail.toLowerCase() : '';
      // DRF commonly returns 403 for both permission denials and authentication failures.
      // Only treat it as an auth/session problem when the payload indicates missing/invalid credentials.
      return (
        detail.includes('authentication credentials were not provided') ||
        detail.includes('not authenticated') ||
        detail.includes('invalid token') ||
        detail.includes('token is invalid') ||
        detail.includes('token has expired')
      );
    };

    // If the backend says our token is invalid/expired, clear local session so the UI can re-login cleanly.
    // Important: do NOT log the user out for ordinary permission denials (403).
    if (!skipAuth && isAuthProblem(response.status, errorData)) {
      try {
        clearToken();
        if (typeof window !== 'undefined') {
          localStorage.removeItem('chirongo_user');
          window.dispatchEvent(new CustomEvent(AUTH_INVALID_EVENT, { detail: { status: response.status } }));
        }
      } catch {
        // ignore cleanup errors
      }
    }

    const error = new Error(errorData.detail || `HTTP ${response.status}`);
    (error as any).status = response.status;
    (error as any).data = errorData;
    throw error;
  }

  // Handle empty responses
  const text = await response.text();
  return text ? JSON.parse(text) : ({} as T);
}

// --------------------- Auth API ---------------------

export interface LoginResponse {
  token: string | null;
  user: UserWithProfile;
  must_change_password?: boolean;
  mfa_required?: boolean;
  mfa_challenge_id?: string;
  mfa_setup_required?: boolean;
}

export interface User {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
}

export interface UserWithProfile extends User {
  is_admin?: boolean;
  is_viewer?: boolean;
  entity_name?: string;
  contact?: string;
  location?: string;
  representative?: string;
  address?: string;
  is_verified?: boolean;
  project?: string;
}

export interface RegisterData {
  email: string;
  password: string;
  entity_name: string;
  contact: string;
  location: string;
  representative: string;
  address: string;
}

export interface RegisterResponse {
  message: string;
  email: string;
  requires_verification: boolean;
}

export interface VerifyEmailResponse {
  message: string;
  token: string;
  user: UserWithProfile;
}

// New registration endpoint
export async function register(data: RegisterData): Promise<RegisterResponse> {
  return request<RegisterResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(data),
    skipAuth: true,
  });
}

// New login endpoint (with user profile)
export async function loginWithEmail(email: string, password: string): Promise<LoginResponse> {
  const response = await request<LoginResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
    skipAuth: true,
  });
  // Only set token if login is complete (no MFA required)
  if (response.token && !response.mfa_required) {
    setToken(response.token);
  }
  return response;
}

// Verify email with code
export async function verifyEmail(email: string, code: string): Promise<VerifyEmailResponse> {
  const response = await request<VerifyEmailResponse>('/api/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
    skipAuth: true,
  });
  if (response.token) {
    setToken(response.token);
  }
  return response;
}

// Resend verification code
export async function resendVerification(email: string): Promise<{ message: string }> {
  return request<{ message: string }>('/api/auth/resend-verification', {
    method: 'POST',
    body: JSON.stringify({ email }),
    skipAuth: true,
  });
}

// Legacy login (for backwards compatibility)
export async function login(username: string, password: string): Promise<LoginResponse> {
  const response = await request<LoginResponse>('/api/auth/token/', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
    skipAuth: true,
  });
  if (response.token) setToken(response.token);
  return response;
}

export async function getMe(): Promise<User> {
  return request<User>('/api/account/me');
}

export async function updateMe(data: Partial<User>): Promise<User> {
  return request<User>('/api/account/me', {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export interface ChangePasswordResponse {
  detail: string;
  token: string;
  must_change_password: boolean;
}

export async function changePassword(oldPassword: string, newPassword: string): Promise<ChangePasswordResponse> {
  const response = await request<ChangePasswordResponse>('/api/account/password', {
    method: 'POST',
    body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
  });
  // Update token with the new rotated token
  if (response.token) {
    setToken(response.token);
  }
  return response;
}

export interface DeviceSession {
  id: number;
  device_info: string;
  ip_address: string | null;
  created_at: string;
  last_active: string;
  is_current: boolean;
}

export interface DeviceSessionsResponse {
  count: number;
  max: number;
  sessions: DeviceSession[];
}

export async function getDeviceSessions(): Promise<DeviceSessionsResponse> {
  return request<DeviceSessionsResponse>('/api/account/device-sessions');
}

export function logout(): void {
  clearToken();
}

// --------------------- Devices API ---------------------

export interface Device {
  id: number;
  name: string;
  gateway_id: string;
  device_id: string; // Alias for gateway_id, for convenience
  description: string;
  location: string;
  is_active: boolean;

  // Tank calibration
  ai1_tank_height: number;
  ai2_tank_height: number;
  ai3_tank_height: number;
  ai1_tank_radius: number;
  ai2_tank_radius: number;
  ai3_tank_radius: number;

  // Alarm thresholds (meters)
  ai1_invert_level_alarm: number | null;
  ai2_invert_level_alarm: number | null;
  ai3_invert_level_alarm: number | null;
  ai1_full_supply_alarm: number | null;
  ai2_full_supply_alarm: number | null;
  ai3_full_supply_alarm: number | null;

  created_at: string;
  updated_at: string;
  is_online: boolean;
  last_seen: string | null;
}

// Transform API response to add device_id alias
function normalizeDevice(device: Omit<Device, 'device_id'> & { gateway_id: string }): Device {
  return {
    ...device,
    device_id: device.gateway_id,
  };
}

export async function getDevices(): Promise<Device[]> {
  const devices = await request<Omit<Device, 'device_id'>[]>('/api/devices');
  return devices.map(normalizeDevice);
}

export async function getDevice(id: number): Promise<Device> {
  const device = await request<Omit<Device, 'device_id'>>(`/api/devices/${id}`);
  return normalizeDevice(device);
}

export async function createDevice(data: Partial<Device>): Promise<Device> {
  return request<Device>('/api/devices', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateDevice(id: number, data: Partial<Device>): Promise<Device> {
  return request<Device>(`/api/devices/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deleteDevice(id: number): Promise<void> {
  await request(`/api/devices/${id}`, { method: 'DELETE' });
}

// --------------------- Readings API ---------------------

export interface LatestReading {
  device_id: number;
  gateway_id: string;
  timestamp: string;
  AI1: number | null;
  AI2: number | null;
  AI3: number | null;
  alarms: {
    invert_level: 'OK' | 'TRIGGERED';
    full_supply: 'OK' | 'TRIGGERED';
  };
}

export interface HistoryReading {
  received_at: string;
  ai1: number | null;
  ai2: number | null;
  ai3: number | null;
}

export interface AnalogueReading {
  id: number;
  gateway_id: string;
  channel: string;
  raw_value: number;
  level_meters: number;
  received_at: string;
}

export interface CalibratedReading {
  id: number;
  gateway_id: string;
  channel: string;
  sensor_name: string;
  level_meters: number;
  volume_liters: number;
  tank_height: number;
  tank_radius: number;
  raw_value: number;
  timestamp: string;
}

export interface HistoryParams {
  gateway_id?: string;
  channel?: string;
  start_date?: string;
  end_date?: string;
  page?: number;
  page_size?: number;
}

export async function getLatestReading(deviceId: number): Promise<LatestReading> {
  return request<LatestReading>(`/api/readings/latest?device_id=${deviceId}`);
}

export async function getLatestReadingByGateway(gatewayId: string): Promise<LatestReading> {
  return request<LatestReading>(`/api/readings/latest?gateway_id=${gatewayId}`);
}

export async function getReadingHistory(
  deviceId: number,
  startDate?: string,
  endDate?: string,
  limit?: number
): Promise<HistoryReading[]> {
  const params = new URLSearchParams({ device_id: String(deviceId) });
  if (startDate) params.set('start', startDate);
  if (endDate) params.set('end', endDate);
  if (limit) params.set('limit', String(limit));
  return request<HistoryReading[]>(`/api/readings/history?${params}`);
}

export async function getHistory(params: HistoryParams): Promise<AnalogueReading[]> {
  const queryParams = new URLSearchParams();
  if (params.gateway_id) queryParams.set('gateway_id', params.gateway_id);
  if (params.channel) queryParams.set('channel', params.channel);
  if (params.start_date) queryParams.set('start_date', params.start_date);
  if (params.end_date) queryParams.set('end_date', params.end_date);
  if (params.page) queryParams.set('page', String(params.page));
  if (params.page_size) queryParams.set('page_size', String(params.page_size));

  const response = await request<any>(`/api/history?${queryParams}`);
  // Handle both paginated response {results: [...]} and direct array [...]
  if (Array.isArray(response)) {
    return response;
  }
  return response.results || [];
}

export async function getCalibratedReadings(params: HistoryParams): Promise<CalibratedReading[]> {
  const queryParams = new URLSearchParams();
  if (params.gateway_id) queryParams.set('gateway_id', params.gateway_id);
  if (params.channel) queryParams.set('channel', params.channel);
  if (params.start_date) queryParams.set('start_date', params.start_date);
  if (params.end_date) queryParams.set('end_date', params.end_date);
  if (params.page) queryParams.set('page', String(params.page));
  if (params.page_size) queryParams.set('page_size', String(params.page_size));

  const response = await request<any>(`/api/readings/calibrated?${queryParams}`);
  // Handle both paginated response {results: [...]} and direct array [...]
  if (Array.isArray(response)) {
    return response;
  }
  return response.results || [];
}

/** Get the latest calibrated reading for every gateway+channel (one per tank). */
export async function getCalibratedLatestPerTank(): Promise<CalibratedReading[]> {
  return request<CalibratedReading[]>('/api/readings/calibrated/latest');
}

// --------------------- Alarms API ---------------------

export interface AlarmConfig {
  device: number;
  enabled: boolean;
  ai_source: 'AI1' | 'AI2' | 'AI3';
  invert_level: number | null;
  full_supply: number | null;
  updated_at: string;
}

export interface AlarmEvent {
  id: number;
  device: number;
  gateway_id: string;
  event_type: 'invert_level' | 'full_supply' | 'gateway_offline';
  triggered_at: string;
  current_value: number;
  ai_source: string;
  acknowledged: boolean;
  acknowledged_at: string | null;
}

export async function getAlarmConfig(deviceId: number): Promise<AlarmConfig> {
  return request<AlarmConfig>(`/api/alarms/config?device_id=${deviceId}`);
}

export async function updateAlarmConfig(deviceId: number, data: Partial<AlarmConfig>): Promise<AlarmConfig> {
  return request<AlarmConfig>(`/api/alarms/config?device_id=${deviceId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function getAlarmEvents(deviceId?: number, unacknowledgedOnly?: boolean): Promise<AlarmEvent[]> {
  const params = new URLSearchParams();
  if (deviceId) params.set('device_id', String(deviceId));
  if (unacknowledgedOnly) params.set('unacknowledged', 'true');
  const response = await request<any>(`/api/alarms/events?${params}`);
  if (Array.isArray(response)) {
    return response;
  }
  return response.results || [];
}

// --------------------- Alarm Notification Recipients API ---------------------

export interface AlarmNotificationRecipient {
  id: number;
  device: number;
  email: string;
  name?: string;
  is_active: boolean;
  created_at: string;
}

export async function listAlarmNotificationRecipients(deviceId?: number): Promise<AlarmNotificationRecipient[]> {
  const params = new URLSearchParams();
  if (deviceId != null) params.set('device_id', String(deviceId));
  return request<AlarmNotificationRecipient[]>(`/api/alarms/recipients?${params}`);
}

export async function addAlarmNotificationRecipient(data: {
  device: number;
  email: string;
  name?: string;
  is_active?: boolean;
}): Promise<AlarmNotificationRecipient> {
  return request<AlarmNotificationRecipient>(`/api/alarms/recipients`, {
    method: 'POST',
    body: JSON.stringify({ ...data, is_active: data.is_active ?? true }),
  });
}

export async function deleteAlarmNotificationRecipient(recipientId: number): Promise<void> {
  await request(`/api/alarms/recipients/${recipientId}`, { method: 'DELETE' });
}

export async function acknowledgeAlarm(eventId: number): Promise<AlarmEvent> {
  return request<AlarmEvent>(`/api/alarms/events/${eventId}/ack`, {
    method: 'POST',
  });
}

export interface AlarmsSummaryTrendDay {
  date: string; // YYYY-MM-DD
  weekday: string; // Mon..Sun
  triggered: number;
  resolved: number;
  active: number;
}

export interface AlarmsSummary {
  window_days: number;
  start_date: string; // YYYY-MM-DD
  end_date: string; // YYYY-MM-DD
  distribution: {
    communication_error: number;
    level_alarm: number;
  };
  lifecycle: {
    triggered_devices: number;
    resolved_recent_devices: number;
    historical_devices: number;
    monitoring_devices: number;
    total_devices: number;
  };
  trend: AlarmsSummaryTrendDay[];
  computed_at: string;
}

export async function getAlarmsSummary(days: number = 7): Promise<AlarmsSummary> {
  const params = new URLSearchParams();
  params.set('days', String(days));
  return request<AlarmsSummary>(`/api/alarms/summary?${params}`);
}

// --------------------- Legacy API (for compatibility) ---------------------

export interface LegacyLatestReading {
  gateway_id: string;
  timestamp: string;
  tanks: Record<string, number>;
}

export async function getLegacyLatest(gatewayId?: string): Promise<LegacyLatestReading[]> {
  const url = gatewayId ? `/api/latest/?gateway_id=${gatewayId}` : '/api/latest/';
  return request<LegacyLatestReading[]>(url);
}

// --------------------- WebSocket ---------------------

export type ReadingsEventHandler = (data: {
  device_id: number;
  gateway_id: string;
  timestamp: string;
  AI1: number | null;
  AI2: number | null;
  AI3: number | null;
  alarms: { invert_level: string; full_supply: string };
}) => void;

export function subscribeToReadings(
  onMessage: ReadingsEventHandler,
  deviceId?: number
): WebSocket {
  const path = deviceId ? `/ws/readings/${deviceId}/` : '/ws/readings/';
  const ws = new WebSocket(`${WS_BASE_URL}${path}`);

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onMessage(data);
    } catch (e) {
      console.error('WebSocket parse error:', e);
    }
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };

  return ws;
}

// --------------------- Health Check ---------------------

export async function healthCheck(): Promise<{ status: string; service: string; timestamp: string }> {
  return request('/health/', { skipAuth: true });
}

export type AiAnalysisType = 'operational_outlook' | 'depletion_risk' | 'data_quality';

export interface AiForecastItem {
  horizon_hours: number;
  level_percent: number;
  uncertainty_percent: number;
}

export interface AiTankForecast {
  tank: string;
  status: 'ok' | 'no_data';
  data_points: number;
  latest_timestamp: string | null;
  current_level_percent?: number;
  hourly_slope_percent?: number;
  trend?: 'rising' | 'falling' | 'stable';
  confidence_percent?: number;
  baseline_rmse_percent?: number;
  projected_critical_hours?: number | null;
  forecasts: AiForecastItem[];
}

export interface AiForecastReport {
  forecast: {
    generated_at: string;
    history_days: number;
    method: string;
    tanks: AiTankForecast[];
  };
  ai: {
    available: boolean;
    model: string;
    error?: string;
    report?: {
      summary: string;
      system_outlook: string;
      risks: Array<{ tank: string; severity: string; finding: string; evidence: string }>;
      recommended_actions: Array<{ priority: string; tank: string; action: string; reason: string }>;
      data_quality_notes: string[];
    };
  };
  analysis_type: AiAnalysisType;
  analysis_label: string;
  cached: boolean;
  advisory_only: boolean;
}

export async function getAiStatus(): Promise<{
  model: string;
  advisory_only: boolean;
  analysis_presets: Record<AiAnalysisType, { label: string; history_days: number }>;
}> {
  return request('/api/ai/status');
}

export async function generateAiForecastReport(
  analysisType: AiAnalysisType,
  historyDays: number,
  force = false,
): Promise<AiForecastReport> {
  return request('/api/ai/forecast-report', {
    method: 'POST',
    body: JSON.stringify({ analysis_type: analysisType, history_days: historyDays, force }),
  });
}

export interface HydroTwinChatResponse {
  answer: string;
  source: 'system_navigation' | 'scope_guard' | 'database_fast_path' | 'qwen2_database_context';
  model?: string;
  cited_tanks?: string[];
  navigation: { label: string; route: string } | null;
  suggestions: string[];
  latency_ms: number;
  data_generated_at?: string;
}

export async function askHydroTwin(question: string): Promise<HydroTwinChatResponse> {
  return request('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

// --------------------- Storage Stats (Dashboard) ---------------------

export interface StorageStats {
  total_db_bytes: number | null;
  received_total_bytes: number;
  received_bytes_by_gateway: Record<string, number>;
}

export async function getStorageStats(): Promise<StorageStats> {
  return request<StorageStats>('/api/storage/stats');
}

export interface DashboardActivityDay {
  date: string; // YYYY-MM-DD
  level_alerts: number;
  offline_alerts: number;
}

export async function getDashboardActivity(days = 7): Promise<{ days: DashboardActivityDay[] }> {
  const params = new URLSearchParams();
  params.set('days', String(days));
  return request<{ days: DashboardActivityDay[] }>(`/api/dashboard/activity?${params}`);
}

export interface DashboardSignalStrength {
  hours: number;
  avg_signal_strength_percent: number;
  per_gateway: Array<{ gateway_id: string; up_hours: number; percent: number }>;
  computed_at: string;
}

export async function getDashboardSignalStrength(hours = 24): Promise<DashboardSignalStrength> {
  const params = new URLSearchParams();
  params.set('hours', String(hours));
  return request<DashboardSignalStrength>(`/api/dashboard/signal-strength?${params}`);
}

export interface DashboardVolumeTrendDay {
  date: string; // YYYY-MM-DD
  total_ml: number;
}

export async function getDashboardVolumeTrend(days = 7): Promise<{ days: DashboardVolumeTrendDay[] }> {
  const params = new URLSearchParams();
  params.set('days', String(days));
  return request<{ days: DashboardVolumeTrendDay[] }>(`/api/dashboard/volume-trend?${params}`);
}

// --------------------- User Settings (Cross-Device Sync) ---------------------

export interface UserSettings {
  gateway_names: Record<string, string>;
  sensor_names: Record<string, string>;
  sensor_settings: Record<string, {
    tankHeight: number;
    tankRadius: number;
    invertLevelAlarm: number;
    fullSupplyAlarm: number;
    alarmReminderIntervalSeconds?: number;
  }>;
  alarm_recipients?: Record<string, string[]>;
  updated_at?: string;
}

export async function getUserSettings(): Promise<UserSettings> {
  return request('/api/settings');
}

export async function saveUserSettings(settings: Partial<UserSettings>): Promise<UserSettings> {
  return request('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify(settings),
  });
}

// --------------------- Tank Settings Sync ---------------------

export interface TankSettingsSyncResponse {
  detail: string;
  updated_gateways: string[];
}

export async function syncTankSettings(
  settings: Record<string, { tankHeight: number; tankRadius: number; invertLevelAlarm?: number; fullSupplyAlarm?: number; alarmReminderIntervalSeconds?: number }>,
  alarmRecipientsByGateway?: Record<string, string[]>
): Promise<TankSettingsSyncResponse> {
  return request('/api/devices/tank-settings', {
    method: 'POST',
    body: JSON.stringify({ settings, alarm_recipients: alarmRecipientsByGateway }),
  });
}

// --------------------- Admin User Management ---------------------

export interface AdminUser {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_active: boolean;
  is_staff: boolean;
  date_joined: string;
  last_login: string | null;
  must_change_password: boolean;
  mfa_enabled: boolean;
}

export interface CreateUserRequest {
  username: string;
  email: string;
  password: string;
  first_name?: string;
  last_name?: string;
  is_staff?: boolean;
}

export interface CreateUserResponse {
  detail: string;
  user: AdminUser;
  temporary_password: string;
}

export async function adminListUsers(): Promise<{ users: AdminUser[] }> {
  const response = await request<{ results: AdminUser[] }>('/api/admin/users');
  return { users: response.results };
}

export async function adminCreateUser(data: CreateUserRequest): Promise<CreateUserResponse> {
  return request('/api/admin/users/create', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function adminGetUser(userId: number): Promise<{ user: AdminUser }> {
  return request(`/api/admin/users/${userId}`);
}

export async function adminUpdateUser(
  userId: number,
  data: Partial<Pick<AdminUser, 'username' | 'email' | 'first_name' | 'last_name' | 'is_active' | 'is_staff'>>
): Promise<{ detail: string; user: AdminUser }> {
  return request(`/api/admin/users/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function adminDeleteUser(userId: number): Promise<{ detail: string }> {
  return request(`/api/admin/users/${userId}`, {
    method: 'DELETE',
  });
}

export interface ResetPasswordResponse {
  detail: string;
  temporary_password: string;
}

export async function adminResetPassword(userId: number): Promise<ResetPasswordResponse> {
  return request(`/api/admin/users/${userId}/reset-password`, {
    method: 'POST',
  });
}

// --------------------- Admin MFA (TOTP) ---------------------

export interface MfaSetupResponse {
  secret: string;
  provisioning_uri: string;
  qr_code_base64: string;
  recovery_codes: string[];
}

export async function adminMfaSetup(): Promise<MfaSetupResponse> {
  return request('/api/admin/mfa/setup', {
    method: 'POST',
  });
}

export async function adminMfaEnable(code: string): Promise<{ detail: string }> {
  return request('/api/admin/mfa/enable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export async function adminMfaDisable(code: string): Promise<{ detail: string }> {
  return request('/api/admin/mfa/disable', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

// --------------------- Admin Dashboard Stats ---------------------

export interface AdminDashboardStats {
  total_users: number;
  new_users: number;
  total_projects: number;
  new_projects: number;
  total_devices: number;
  active_alarms: number;
  recent_users: Array<{
    id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    date_joined: string;
    is_staff: boolean;
  }>;
  recent_alarms: Array<{
    id: number;
    device__name: string;
    device__gateway_id: string;
    alarm_type: string;
    status: string;
    triggered_at: string;
    cleared_at: string | null;
  }>;
  user_distribution: {
    admin: number;
    regular: number;
  };
}

export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  return request('/api/admin/stats');
}

// --------------------- MFA Verify (Login Flow) ---------------------

export interface MfaVerifyRequest {
  challenge_id: string;
  code: string;
}

export async function mfaVerify(data: MfaVerifyRequest): Promise<LoginResponse> {
  const response = await request<LoginResponse>('/api/auth/mfa/verify', {
    method: 'POST',
    body: JSON.stringify(data),
    skipAuth: true,
  });
  // After successful MFA verification, set the token
  if (response.token) {
    setToken(response.token);
  }
  return response;
}
