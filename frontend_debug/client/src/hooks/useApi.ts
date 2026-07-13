/**
 * Custom hooks for data fetching and real-time updates
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import * as api from '@/lib/api';

// --------------------- useDevices ---------------------

export function useDevices() {
  const [devices, setDevices] = useState<api.Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDevices();
      setDevices(data);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { devices, loading, error, refetch };
}

// --------------------- useDevice ---------------------

export function useDevice(id: number | null) {
  const [device, setDevice] = useState<api.Device | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (id === null) {
      setDevice(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    api.getDevice(id)
      .then(setDevice)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [id]);

  return { device, loading, error };
}

// --------------------- useLatestReading ---------------------

export function useLatestReading(deviceId: number | null) {
  const [reading, setReading] = useState<api.LatestReading | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    if (deviceId === null) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getLatestReading(deviceId);
      setReading(data);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    if (deviceId !== null) {
      refetch();
    } else {
      setReading(null);
      setLoading(false);
    }
  }, [deviceId, refetch]);

  return { reading, loading, error, refetch };
}

// --------------------- useReadingHistory ---------------------

export function useReadingHistory(
  deviceId: number | null,
  options?: { start?: string; end?: string; limit?: number }
) {
  const [history, setHistory] = useState<api.HistoryReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (deviceId === null) {
      setHistory([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    api.getReadingHistory(deviceId, options?.start, options?.end, options?.limit)
      .then(setHistory)
      .catch(setError)
      .finally(() => setLoading(false));
  }, [deviceId, options?.start, options?.end, options?.limit]);

  return { history, loading, error };
}

// --------------------- useAlarmConfig ---------------------

export function useAlarmConfig(deviceId: number | null) {
  const [config, setConfig] = useState<api.AlarmConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    if (deviceId === null) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAlarmConfig(deviceId);
      setConfig(data);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => {
    if (deviceId !== null) {
      refetch();
    } else {
      setConfig(null);
      setLoading(false);
    }
  }, [deviceId, refetch]);

  const updateConfig = useCallback(async (data: Partial<api.AlarmConfig>) => {
    if (deviceId === null) return;
    const updated = await api.updateAlarmConfig(deviceId, data);
    setConfig(updated);
    return updated;
  }, [deviceId]);

  return { config, loading, error, refetch, updateConfig };
}

// --------------------- useAlarmEvents ---------------------

export function useAlarmEvents(deviceId?: number, unacknowledgedOnly?: boolean) {
  const [events, setEvents] = useState<api.AlarmEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getAlarmEvents(deviceId, unacknowledgedOnly);
      setEvents(data);
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, [deviceId, unacknowledgedOnly]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const acknowledge = useCallback(async (eventId: number) => {
    const updated = await api.acknowledgeAlarm(eventId);
    setEvents(prev => prev.map(e => e.id === eventId ? updated : e));
    return updated;
  }, []);

  return { events, loading, error, refetch, acknowledge };
}

// --------------------- useRealtimeReadings ---------------------

interface RealtimeReading {
  device_id: number;
  gateway_id: string;
  timestamp: string;
  AI1: number | null;
  AI2: number | null;
  AI3: number | null;
  alarms: { invert_level: string; full_supply: string };
}

export function useRealtimeReadings(deviceId?: number) {
  const [latestReading, setLatestReading] = useState<RealtimeReading | null>(null);
  const [connected, setConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const ws = api.subscribeToReadings((data) => {
      setLatestReading(data);
    }, deviceId);

    ws.onopen = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    wsRef.current = ws;

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [deviceId]);

  return { latestReading, connected };
}

// --------------------- useDashboardStats ---------------------

export interface DashboardStats {
  totalDevices: number;
  onlineDevices: number;
  activeAlarms: number;
  devices: api.Device[];
}

export function useDashboardStats() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [devices, alarmEvents] = await Promise.all([
        api.getDevices(),
        api.getAlarmEvents(undefined, true), // unacknowledged only
      ]);

      setStats({
        totalDevices: devices.length,
        onlineDevices: devices.filter(d => d.is_online).length,
        activeAlarms: alarmEvents.length,
        devices,
      });
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { stats, loading, error, refetch };
}
