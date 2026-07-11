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
  params.set('page_size', '500');
  if (deviceId) params.set('device_id', String(deviceId));
  if (unacknowledgedOnly) params.set('unacknowledged', 'true');
  const response = await request<any>(`/api/alarms/events?${params}`);
  const events = Array.isArray(response) ? response : response.results || [];
  return events.filter(isMasvingoAlarmEvent);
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

// --------------------- Dashboard Telemetry & Operations API ---------------------

import {
  toLegacyTank,
  type Tank,
  type TankReading,
  type AnalyticsTrend,
  type Alert,
  type Report,
  type DashboardSummaryResponse,
  type ProposalTank,
  type AlertsResponse,
  type AlertItem,
  type AnalyticsTrendsResponse,
  type GeneratedReportData,
  type TankReadingPoint,
} from "@/data/mockData";

export type {
  Tank,
  TankReading,
  AnalyticsTrend,
  Alert,
  Report,
  DashboardSummaryResponse,
  ProposalTank,
  AlertsResponse,
  AlertItem,
  AnalyticsTrendsResponse,
  GeneratedReportData,
  TankReadingPoint,
};

const REPORTS_STORAGE_KEY = 'masvingo_generated_reports';
const LIVE_CONTEXT_CACHE_MS = 15000;
const MASVINGO_TANK_ORDER = ['Mucheke', 'Chesvingo', 'Runyararo', 'Rujeko A', 'Rujeko B'];
const MASVINGO_TANK_MAP: Record<string, { name: string; district: string; index: number }> = {
  '9YA123F0TFZ69A7T:I1': { name: 'Mucheke', district: 'Mucheke District', index: 0 },
  '9YA123F0TFZ69A7T:I2': { name: 'Chesvingo', district: 'Mucheke District', index: 1 },
  '9YA123F0TFZ69A7T:I3': { name: 'Runyararo', district: 'Mucheke District', index: 2 },
  'AZ805X1845U5C7DL:I1': { name: 'Rujeko A', district: 'Rujeko District', index: 3 },
  'AZ805X1845U5C7DL:I2': { name: 'Rujeko B', district: 'Rujeko District', index: 4 },
};
const MASVINGO_GATEWAY_IDS = new Set(Object.keys(MASVINGO_TANK_MAP).map((key) => key.split(':')[0]));

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

function aiSourceToChannel(aiSource: string): string {
  const normalized = aiSource.toUpperCase();
  if (normalized === 'AI1') return 'I1';
  if (normalized === 'AI2') return 'I2';
  if (normalized === 'AI3') return 'I3';
  return normalized;
}

function tankKey(gatewayId: string, channel: string): string {
  return `${gatewayId}:${channel.toUpperCase()}`;
}

function tankFilterParts(tankId?: string): { gatewayId: string; channel: string } | null {
  if (!tankId || tankId === 'all') return null;
  const directKey = MASVINGO_TANK_MAP[tankId] ? tankId : null;
  const mappedKey = directKey ?? Object.entries(MASVINGO_TANK_MAP).find(([, tank]) => tank.name === tankId)?.[0];
  if (!mappedKey) return null;
  const [gatewayId, channel] = mappedKey.split(':');
  return gatewayId && channel ? { gatewayId, channel } : null;
}

function readingLevelPercent(reading: CalibratedReading): number {
  return clampPercent((Number(reading.level_meters || 0) / Math.max(Number(reading.tank_height || 0), 0.001)) * 100);
}

function readingVolumeM3(reading: CalibratedReading): number {
  return Math.max(0, Number(reading.volume_liters || 0) / 1000);
}

function readingCapacityM3(reading: CalibratedReading): number {
  const radius = Math.max(Number(reading.tank_radius || 0), 0);
  const height = Math.max(Number(reading.tank_height || 0), 0);
  return Math.round(Math.PI * radius * radius * height * 10) / 10;
}

function displayTankName(reading: CalibratedReading): string {
  const mapped = MASVINGO_TANK_MAP[tankKey(reading.gateway_id, reading.channel)];
  if (mapped) return mapped.name;
  const name = (reading.sensor_name || '').trim();
  return name || `${reading.gateway_id} ${reading.channel}`;
}

function displayTankLocation(reading: CalibratedReading, devices: Device[]): string {
  const mapped = MASVINGO_TANK_MAP[tankKey(reading.gateway_id, reading.channel)];
  if (mapped) return mapped.district;
  const device = devices.find((d) => d.gateway_id === reading.gateway_id);
  return device?.location || device?.name || reading.gateway_id;
}

function sortMasvingoTanks<T extends { name: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ai = MASVINGO_TANK_ORDER.indexOf(a.name);
    const bi = MASVINGO_TANK_ORDER.indexOf(b.name);
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi) || a.name.localeCompare(b.name);
  });
}

function alarmTankKey(event: AlarmEvent): string {
  return tankKey(event.gateway_id, aiSourceToChannel(event.ai_source || 'AI1'));
}

function isMasvingoAlarmEvent(event: AlarmEvent): boolean {
  if (!event.gateway_id || event.gateway_id.toUpperCase().startsWith('LORAWAN_')) return false;
  if (event.event_type === 'gateway_offline') return MASVINGO_GATEWAY_IDS.has(event.gateway_id);
  return Boolean(MASVINGO_TANK_MAP[alarmTankKey(event)]);
}

function normalizePaginated<T>(response: T[] | { results?: T[] }): T[] {
  return Array.isArray(response) ? response : response.results || [];
}

async function getRecentAlarmEvents(options: { unacknowledgedOnly?: boolean } = {}): Promise<AlarmEvent[]> {
  const params = new URLSearchParams();
  params.set('page_size', '500');
  if (options.unacknowledgedOnly) params.set('unacknowledged', 'true');
  const response = await request<AlarmEvent[] | { results?: AlarmEvent[] }>(`/api/alarms/events?${params}`);
  return normalizePaginated(response).filter(isMasvingoAlarmEvent);
}

async function getLatestTankReadings(): Promise<CalibratedReading[]> {
  return request<CalibratedReading[]>('/api/readings/calibrated/latest');
}

let liveContextCache: {
  expiresAt: number;
  value: {
    tanks: ProposalTank[];
    latest: CalibratedReading[];
    devices: Device[];
    alarms: AlarmEvent[];
  };
} | null = null;

async function getHistoricalTankReadings(params: {
  startDate?: string;
  endDate?: string;
  gatewayId?: string;
  channel?: string;
  pageSize?: number;
  downsample?: string;
} = {}): Promise<CalibratedReading[]> {
  const query = new URLSearchParams();
  if (params.startDate) query.set('start_date', params.startDate);
  if (params.endDate) query.set('end_date', params.endDate);
  if (params.gatewayId) query.set('gateway_id', params.gatewayId);
  if (params.channel) query.set('channel', params.channel);
  if (params.downsample) query.set('downsample', params.downsample);
  query.set('page_size', String(params.pageSize || 500));
  const response = await request<CalibratedReading[] | { results?: CalibratedReading[] }>(`/api/readings/calibrated?${query}`);
  return normalizePaginated(response);
}

function buildProposalTank(
  reading: CalibratedReading,
  devices: Device[],
  alarms: AlarmEvent[],
): ProposalTank {
  const id = tankKey(reading.gateway_id, reading.channel);
  const activeAlerts = alarms.filter((event) => !event.acknowledged && alarmTankKey(event) === id).length;
  const device = devices.find((d) => d.gateway_id === reading.gateway_id);
  const level = readingLevelPercent(reading);
  const volume = readingVolumeM3(reading);
  const capacity = Math.max(readingCapacityM3(reading), volume);
  const lastCommunication = reading.timestamp || device?.last_seen || new Date().toISOString();
  const lastSeenMs = new Date(lastCommunication).getTime();
  const SENDING_GRACE_MS = 30 * 60 * 1000;
  const isOnline = Number.isFinite(lastSeenMs) && (Date.now() - lastSeenMs <= SENDING_GRACE_MS);
  const status = isOnline ? 'online' : 'offline';

  return {
    id,
    name: displayTankName(reading),
    location: displayTankLocation(reading, devices),
    capacity,
    currentLevel: level,
    status,
    batteryLevel: 100,
    signalStrength: device?.is_online === false ? 0 : 100,
    lastCommunication,
    trend: 'stable',
    activeAlerts,
    _count: { alerts: activeAlerts },
    latestReading: {
      id: String(reading.id),
      tankId: id,
      waterLevel: level,
      volume,
      timestamp: reading.timestamp,
    },
  };
}

async function getLiveTankContext() {
  const now = Date.now();
  if (liveContextCache && liveContextCache.expiresAt > now) {
    return liveContextCache.value;
  }

  const [latest, devices, alarms] = await Promise.all([
    getLatestTankReadings(),
    getDevices(),
    getRecentAlarmEvents({ unacknowledgedOnly: true }),
  ]);

  const tanks = sortMasvingoTanks(latest.map((reading) => buildProposalTank(reading, devices, alarms)));
  const value = { tanks, latest, devices, alarms };
  liveContextCache = { expiresAt: now + LIVE_CONTEXT_CACHE_MS, value };
  return value;
}

function buildDashboardSummaryFromTanks(tanks: ProposalTank[]): DashboardSummaryResponse {
  const totalTanks = tanks.length;
  const totalVolume = tanks.reduce((sum, tank) => sum + (tank.latestReading?.volume ?? 0), 0);
  const totalCapacity = tanks.reduce((sum, tank) => sum + tank.capacity, 0);
  const avgLevel = totalTanks ? tanks.reduce((sum, tank) => sum + tank.currentLevel, 0) / totalTanks : 0;

  return {
    tanks,
    summary: {
      totalTanks,
      onlineTanks: tanks.filter((tank) => tank.status === 'online').length,
      avgLevel: Math.round(avgLevel * 10) / 10,
      totalVolume: Math.round(totalVolume * 10) / 10,
      totalCapacity: Math.round(totalCapacity * 10) / 10,
      fillRate: totalCapacity > 0 ? Math.round((totalVolume / totalCapacity) * 1000) / 10 : 0,
      activeAlerts: tanks.reduce((sum, tank) => sum + tank.activeAlerts, 0),
    },
  };
}

function bucketTimestamp(iso: string, groupBy: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  if (groupBy === 'hourly') {
    date.setMinutes(0, 0, 0);
    return date.toISOString();
  }

  if (groupBy === 'weekly') {
    const day = date.getUTCDay();
    const diff = (day + 6) % 7;
    date.setUTCDate(date.getUTCDate() - diff);
  }

  if (groupBy === 'monthly') {
    date.setUTCDate(1);
  }

  if (groupBy === 'yearly') {
    date.setUTCMonth(0, 1);
  }

  date.setUTCHours(0, 0, 0, 0);
  return date.toISOString().slice(0, 10);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function eventToAlertItem(event: AlarmEvent, tankNameByKey: Map<string, string>): AlertItem {
  const key = alarmTankKey(event);
  const tankName = tankNameByKey.get(key) || event.gateway_id;
  const isOffline = event.event_type === 'gateway_offline';
  const isFullSupply = event.event_type === 'full_supply';
  const severity: AlertItem['severity'] = isOffline ? 'warning' : isFullSupply ? 'warning' : 'critical';
  const title = isOffline ? 'Communication Delay' : isFullSupply ? 'Full Supply Level' : 'Critical Low Level';

  return {
    id: String(event.id),
    tankId: key,
    type: event.event_type,
    severity,
    title,
    message: isOffline
      ? `${tankName} gateway has stopped communicating.`
      : `${tankName} ${isFullSupply ? 'has reached the configured full supply threshold' : 'is below the configured invert level threshold'}.`,
    status: event.acknowledged ? 'resolved' : 'active',
    resolvedAt: event.acknowledged_at,
    createdAt: event.triggered_at,
    updatedAt: event.acknowledged_at || event.triggered_at,
    tank: { name: tankName },
  };
}

export async function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  const { tanks, devices } = await getLiveTankContext();
  return {
    ...buildDashboardSummaryFromTanks(tanks),
    devices,
  };
}

export async function getTanks(): Promise<Tank[]> {
  const tanks = await getProposalTanks();
  return tanks.map(toLegacyTank);
}

export async function getProposalTanks(): Promise<ProposalTank[]> {
  const { tanks } = await getLiveTankContext();
  return tanks;
}

export async function getTankReadings(id: string, hours = 168): Promise<TankReading[]> {
  const raw = await getTankReadingsRaw(id, hours);
  return raw.map((reading) => ({
    id: reading.id,
    tankId: reading.tankId,
    timestamp: reading.timestamp,
    levelPercent: reading.waterLevel,
    volumeM3: reading.volume,
  }));
}

export async function getTankReadingsRaw(id: string, hours = 168): Promise<TankReadingPoint[]> {
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  const filterParts = tankFilterParts(id);
  const readings = await getHistoricalTankReadings({
    startDate: since,
    gatewayId: filterParts?.gatewayId,
    channel: filterParts?.channel,
    pageSize: 500,
  });
  let filtered = readings
    .filter((reading) => tankKey(reading.gateway_id, reading.channel) === id || displayTankName(reading) === id)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  if (filtered.length === 0) {
    const latest = await getLatestTankReadings();
    filtered = latest
      .filter((reading) => tankKey(reading.gateway_id, reading.channel) === id || displayTankName(reading) === id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  return filtered.map((reading) => ({
    id: String(reading.id),
    tankId: tankKey(reading.gateway_id, reading.channel),
    waterLevel: readingLevelPercent(reading),
    volume: readingVolumeM3(reading),
    timestamp: reading.timestamp,
  }));
}

export async function getAnalyticsTrends(params: {
  hours?: number;
  tankId?: string;
  groupBy?: string;
}): Promise<AnalyticsTrendsResponse> {
  const hours = params.hours || 168;
  const groupBy = params.groupBy && params.groupBy !== 'auto' ? params.groupBy : hours <= 48 ? 'hourly' : 'daily';
  const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
  const filterParts = tankFilterParts(params.tankId);
  const [readings, latest] = await Promise.all([
    getHistoricalTankReadings({
      startDate: since,
      gatewayId: filterParts?.gatewayId,
      channel: filterParts?.channel,
      pageSize: 500,
      downsample: groupBy,
    }),
    getLatestTankReadings(),
  ]);
  const visibleTankKeys = new Set(latest.map((reading) => tankKey(reading.gateway_id, reading.channel)));

  let filtered = readings.filter((reading) => {
    if (!visibleTankKeys.has(tankKey(reading.gateway_id, reading.channel))) return false;
    if (!params.tankId || params.tankId === 'all') return true;
    if (params.tankId.startsWith('district:')) {
      const targetDistrict = params.tankId.substring('district:'.length);
      const mapped = MASVINGO_TANK_MAP[tankKey(reading.gateway_id, reading.channel)];
      return mapped?.district === targetDistrict;
    }
    return tankKey(reading.gateway_id, reading.channel) === params.tankId || displayTankName(reading) === params.tankId;
  });

  if (filtered.length === 0) {
    filtered = latest.filter((reading) => {
      if (!params.tankId || params.tankId === 'all') return true;
      if (params.tankId.startsWith('district:')) {
        const targetDistrict = params.tankId.substring('district:'.length);
        const mapped = MASVINGO_TANK_MAP[tankKey(reading.gateway_id, reading.channel)];
        return mapped?.district === targetDistrict;
      }
      return tankKey(reading.gateway_id, reading.channel) === params.tankId || displayTankName(reading) === params.tankId;
    });
  }

  const buckets = new Map<string, { levels: number[]; volumes: number[] }>();
  const tankBuckets = new Map<string, Map<string, number[]>>();
  const tankStats = new Map<string, { levels: number[]; volumes: number[]; currentLevel: number }>();
  const hourly = new Map<string, number[]>();

  latest.forEach((reading) => {
    tankStats.set(displayTankName(reading), {
      levels: [],
      volumes: [],
      currentLevel: readingLevelPercent(reading),
    });
  });

  filtered.forEach((reading) => {
    const level = readingLevelPercent(reading);
    const volume = readingVolumeM3(reading);
    const bucket = bucketTimestamp(reading.timestamp, groupBy);
    const tankName = displayTankName(reading);
    const hour = `${new Date(reading.timestamp).getHours().toString().padStart(2, '0')}:00`;

    if (!buckets.has(bucket)) buckets.set(bucket, { levels: [], volumes: [] });
    buckets.get(bucket)!.levels.push(level);
    buckets.get(bucket)!.volumes.push(volume);

    if (!tankBuckets.has(bucket)) tankBuckets.set(bucket, new Map());
    const byTank = tankBuckets.get(bucket)!;
    if (!byTank.has(tankName)) byTank.set(tankName, []);
    byTank.get(tankName)!.push(level);

    if (!tankStats.has(tankName)) tankStats.set(tankName, { levels: [], volumes: [], currentLevel: level });
    tankStats.get(tankName)!.levels.push(level);
    tankStats.get(tankName)!.volumes.push(volume);

    if (!hourly.has(hour)) hourly.set(hour, []);
    hourly.get(hour)!.push(level);
  });

  const trend = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, values]) => ({
      time,
      avgLevel: round1(values.levels.reduce((sum, value) => sum + value, 0) / values.levels.length),
      minLevel: round1(Math.min(...values.levels)),
      maxLevel: round1(Math.max(...values.levels)),
      avgVolume: round1(values.volumes.reduce((sum, value) => sum + value, 0) / values.volumes.length),
      readingCount: values.levels.length,
    }));

  const perTank = Array.from(tankStats.entries())
    .filter(([, values]) => values.levels.length > 0)
    .map(([name, values]) => ({
      name,
      avgLevel: round1(values.levels.reduce((sum, value) => sum + value, 0) / values.levels.length),
      currentLevel: round1(values.currentLevel),
      minLevel: round1(Math.min(...values.levels)),
      maxLevel: round1(Math.max(...values.levels)),
      avgVolume: round1(values.volumes.reduce((sum, value) => sum + value, 0) / Math.max(values.volumes.length, 1)),
    }));

  const perTankTrend = Array.from(tankBuckets.entries()).flatMap(([time, byTank]) =>
    Array.from(byTank.entries()).map(([name, levels]) => ({
      time,
      name,
      avgLevel: round1(levels.reduce((sum, value) => sum + value, 0) / levels.length),
    }))
  );

  const hourlyPattern = Array.from(hourly.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hour, levels]) => ({
      hour,
      avgLevel: round1(levels.reduce((sum, value) => sum + value, 0) / levels.length),
      count: levels.length,
    }));

  return { trend, groupBy, perTank: sortMasvingoTanks(perTank), perTankTrend, hourlyPattern };
}

/** @deprecated use getAnalyticsTrends */
export async function getAnalyticsTrendsLegacy(params: { timeSpan: string; tankId?: string }): Promise<AnalyticsTrend[]> {
  const trends = await getAnalyticsTrends({ hours: 168, tankId: params.tankId });
  return trends.trend.map((point) => {
    const row: AnalyticsTrend = { name: point.time };
    trends.perTankTrend
      .filter((tankPoint) => tankPoint.time === point.time)
      .forEach((tankPoint) => {
        row[tankPoint.name] = tankPoint.avgLevel;
      });
    return row;
  });
}

export async function getAlertsResponse(params?: { status?: string; severity?: string }): Promise<AlertsResponse> {
  const { tanks, alarms } = await getLiveTankContext();
  const tankNameByKey = new Map(tanks.map((tank) => [tank.id, tank.name]));
  let alerts = alarms.map((event) => eventToAlertItem(event, tankNameByKey));

  if (params?.status === 'active') alerts = alerts.filter((alert) => alert.status === 'active');
  if (params?.status === 'resolved') alerts = alerts.filter((alert) => alert.status === 'resolved');
  if (params?.severity && params.severity !== 'all') {
    alerts = alerts.filter((alert) => alert.severity === params.severity);
  }

  const allAlerts = alarms.map((event) => eventToAlertItem(event, tankNameByKey));
  const stats = {
    total: allAlerts.length,
    active: allAlerts.filter((alert) => alert.status === 'active').length,
    critical: allAlerts.filter((alert) => alert.status === 'active' && alert.severity === 'critical').length,
    warning: allAlerts.filter((alert) => alert.status === 'active' && alert.severity === 'warning').length,
  };

  return { alerts, stats };
}

export async function getAlerts(params?: { status?: string; severity?: string }): Promise<Alert[]> {
  const response = await getAlertsResponse(params);
  return response.alerts.map((a) => ({
    id: a.id,
    tankId: a.tankId,
    tankName: a.tank.name,
    type: a.title,
    severity: a.severity === 'critical' ? 'Critical' : a.severity === 'warning' ? 'Warning' : 'Info',
    status: a.status === 'active' ? 'Triggered' : 'Resolved',
    triggeredAt: a.createdAt,
    triggeredAtText: new Date(a.createdAt).toLocaleDateString(),
    message: a.message,
    title: a.title,
  }));
}

export async function resolveAlert(id: string): Promise<AlertItem> {
  const event = await acknowledgeAlarm(Number(id));
  const { tanks } = await getLiveTankContext();
  const tankNameByKey = new Map(tanks.map((tank) => [tank.id, tank.name]));
  return eventToAlertItem(event, tankNameByKey);
}

export async function acknowledgeAlert(id: string): Promise<Alert> {
  const event = await acknowledgeAlarm(Number(id));
  const { tanks } = await getLiveTankContext();
  const tankNameByKey = new Map(tanks.map((tank) => [tank.id, tank.name]));
  const alert = eventToAlertItem(event, tankNameByKey);
  return {
    id: alert.id,
    tankId: alert.tankId,
    tankName: alert.tank.name,
    type: alert.title,
    severity: alert.severity === 'critical' ? 'Critical' : alert.severity === 'warning' ? 'Warning' : 'Info',
    status: 'Acknowledged',
    triggeredAt: alert.createdAt,
    triggeredAtText: new Date(alert.createdAt).toLocaleDateString(),
    message: alert.message,
    title: alert.title,
  };
}

export async function getReports(): Promise<Report[]> {
  try {
    const stored = localStorage.getItem(REPORTS_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export async function generateReport(data: {
  category: 'operational' | 'executive' | 'financial';
  startDate: string;
  endDate: string;
}, options: { persist?: boolean } = {}): Promise<GeneratedReportData> {
  const start = new Date(data.startDate);
  const end = new Date(data.endDate);
  const startIso = start.toISOString();
  const endIso = new Date(end.getFullYear(), end.getMonth(), end.getDate(), 23, 59, 59, 999).toISOString();
  const daysInPeriod = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);

  const [summary, trends, alertsResponse] = await Promise.all([
    getDashboardSummary(),
    getAnalyticsTrends({ hours: daysInPeriod * 24, groupBy: 'daily' }),
    getAlertsResponse(),
  ]);

  const visibleTankKeys = new Set(summary.tanks.map((tank) => tank.id));
  let historical = (await getHistoricalTankReadings({ startDate: startIso, endDate: endIso, pageSize: 500 }))
    .filter((reading) => visibleTankKeys.has(tankKey(reading.gateway_id, reading.channel)));

  if (historical.length === 0) {
    historical = (await getLatestTankReadings())
      .filter((reading) => visibleTankKeys.has(tankKey(reading.gateway_id, reading.channel)));
  }
  const byTank = new Map<string, CalibratedReading[]>();
  historical.forEach((reading) => {
    const name = displayTankName(reading);
    if (!byTank.has(name)) byTank.set(name, []);
    byTank.get(name)!.push(reading);
  });

  const tankStats = sortMasvingoTanks(summary.tanks.map((tank) => {
    const readings = byTank.get(tank.name) || [];
    const levels = readings.map(readingLevelPercent);
    const volumes = readings.map(readingVolumeM3);
    const avgLevel = levels.length ? levels.reduce((sum, value) => sum + value, 0) / levels.length : tank.currentLevel;
    const avgVolume = volumes.length ? volumes.reduce((sum, value) => sum + value, 0) / volumes.length : tank.latestReading?.volume || 0;
    const distributedM3 = volumes.length > 1
      ? volumes.slice(1).reduce((sum, value, index) => sum + Math.max(0, volumes[index] - value), 0)
      : avgVolume;
    const tankAlerts = alertsResponse.alerts.filter((alert) => alert.tank.name === tank.name);

    return {
      name: tank.name,
      avgLevel: round1(avgLevel),
      currentLevel: round1(tank.currentLevel),
      minLevel: round1(levels.length ? Math.min(...levels) : tank.currentLevel),
      maxLevel: round1(levels.length ? Math.max(...levels) : tank.currentLevel),
      avgVolume: round1(avgVolume),
      distributedM3: round1(distributedM3),
      uptimePct: tank.status === 'online' ? 100 : 0,
      alertCount: tankAlerts.length,
    };
  }));

  const criticalCount = alertsResponse.alerts.filter((alert) => alert.severity === 'critical').length;
  const totalAlerts = alertsResponse.alerts.length;
  const chartTrend = trends.trend.map((point) => {
    const row: GeneratedReportData['chartTrend'][number] = {
      date: point.time,
      avgLevel: point.avgLevel,
      minLevel: point.minLevel,
      maxLevel: point.maxLevel,
    };
    trends.perTankTrend
      .filter((tankPoint) => tankPoint.time === point.time)
      .forEach((tankPoint) => {
        row[tankPoint.name] = tankPoint.avgLevel;
      });
    return row;
  });

  const reportAlerts = alertsResponse.alerts.map((alert) => ({
    id: alert.id,
    title: alert.title,
    severity: alert.severity,
    message: alert.message,
    tankName: alert.tank.name,
    createdAt: alert.createdAt,
    status: alert.status,
  }));

  const result: GeneratedReportData = {
    category: data.category,
    summary: {
      totalTanks: summary.summary.totalTanks,
      onlineTanks: summary.summary.onlineTanks,
      avgLevel: summary.summary.avgLevel,
      totalVolume: summary.summary.totalVolume,
      totalAlerts,
      criticalCount,
      daysInPeriod,
      uptimePct: summary.summary.totalTanks ? round1((summary.summary.onlineTanks / summary.summary.totalTanks) * 100) : 0,
    },
    tankStats,
    alerts: reportAlerts,
    chartTrend,
  };

  if (data.category === 'executive') {
    result.summary.healthScore = Math.max(
      0,
      Math.min(100, Math.round(summary.summary.avgLevel * 0.5 + (result.summary.uptimePct || 0) * 0.3 + Math.max(0, 20 - criticalCount * 5)))
    );
    result.healthDistribution = [
      { name: 'Healthy (>=60%)', value: tankStats.filter((tank) => tank.avgLevel >= 60).length, fill: '#10b981' },
      { name: 'Moderate (30-59%)', value: tankStats.filter((tank) => tank.avgLevel >= 30 && tank.avgLevel < 60).length, fill: '#f59e0b' },
      { name: 'Critical (<30%)', value: tankStats.filter((tank) => tank.avgLevel < 30).length, fill: '#ef4444' },
    ].filter((item) => item.value > 0);
  }

  if (data.category === 'financial') {
    const perTankFinancial = tankStats.map((tank) => {
      const estimatedRevenue = Math.round(tank.distributedM3 * 1.5);
      const opsCost = Math.round(estimatedRevenue * 0.2);
      return {
        name: tank.name,
        distributedM3: tank.distributedM3,
        estimatedRevenue,
        opsCost,
        netContribution: estimatedRevenue - opsCost,
      };
    });
    result.perTankFinancial = perTankFinancial;
    result.summary.totalRevenue = perTankFinancial.reduce((sum, item) => sum + item.estimatedRevenue, 0);
    result.summary.totalOpsCost = perTankFinancial.reduce((sum, item) => sum + item.opsCost, 0);
    result.summary.netContribution = result.summary.totalRevenue - result.summary.totalOpsCost;
  }

  const reportRecord: Report = {
    id: `report-${Date.now()}`,
    name: `${data.category[0].toUpperCase()}${data.category.slice(1)} Period Report`,
    title: `${data.category[0].toUpperCase()}${data.category.slice(1)} Period Report`,
    type: 'PDF',
    status: 'Ready',
    generatedAt: new Date().toISOString(),
    dateRange: `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`,
    tanks: summary.tanks.map((tank) => tank.name),
    size: 'Live',
    category: data.category,
    reportType: 'period',
    startDate: startIso,
    endDate: endIso,
    reportData: result,
  };

  if (options.persist !== false) {
    try {
      const existing = await getReports();
      localStorage.setItem(REPORTS_STORAGE_KEY, JSON.stringify([reportRecord, ...existing].slice(0, 25)));
    } catch {
      // Ignore local report history persistence failures.
    }
  }

  return result;
}

export async function generateReportLegacy(data: {
  name: string;
  type: 'PDF' | 'CSV';
  dateRange: string;
  tanks: string[];
  category: 'operational' | 'executive' | 'financial';
}): Promise<Report> {
  const [startDate, endDate] = data.dateRange.split(' - ');
  await generateReport({
    category: data.category,
    startDate: startDate || new Date().toISOString(),
    endDate: endDate || new Date().toISOString(),
  });
  const newReport: Report = {
    id: `rep-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`,
    name: data.name,
    type: data.type,
    status: 'Ready',
    generatedAt: new Date().toISOString(),
    dateRange: data.dateRange,
    tanks: data.tanks,
    size: `${(Math.random() * 3 + 1).toFixed(1)} MB`,
    category: data.category,
  };
  return newReport;
}
