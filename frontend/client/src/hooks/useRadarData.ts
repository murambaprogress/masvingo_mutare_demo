/**
 * React Hook for consuming HK308/HR2000 radar data
 * Connects via WebSocket for real-time updates
 */

import { useState, useEffect, useCallback, useRef } from "react";
import type { RadarMeasurement, RadarDataEvent } from "../../../shared/radar-types";
import { WS_BASE_URL } from "@/lib/api";

interface UseRadarDataOptions {
  autoConnect?: boolean;
  reconnectInterval?: number;
  onError?: (error: Error) => void;
  onMeasurement?: (measurement: RadarMeasurement) => void;
}

interface UseRadarDataReturn {
  measurements: Map<string, RadarMeasurement>;
  latestMeasurement: RadarMeasurement | null;
  isConnected: boolean;
  isLoading: boolean;
  error: Error | null;
  connect: () => void;
  disconnect: () => void;
  getHistory: (deviceId: string) => Promise<RadarMeasurement[]>;
  getMeasurement: (deviceId: string) => RadarMeasurement | undefined;
}

const WS_URL = `${WS_BASE_URL}/ws/radar`;
const API_BASE = "/api/radar";

export function useRadarData(options: UseRadarDataOptions = {}): UseRadarDataReturn {
  const {
    autoConnect = true,
    reconnectInterval = 5000,
    onError,
    onMeasurement,
  } = options;

  const [measurements, setMeasurements] = useState<Map<string, RadarMeasurement>>(new Map());
  const [latestMeasurement, setLatestMeasurement] = useState<RadarMeasurement | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    try {
      setIsLoading(true);
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("📡 Connected to radar WebSocket");
        setIsConnected(true);
        setIsLoading(false);
        setError(null);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);

          if (data.type === "initial" && Array.isArray(data.data)) {
            // Initial data load
            const newMeasurements = new Map<string, RadarMeasurement>();
            data.data.forEach((m: RadarMeasurement) => {
              newMeasurements.set(m.deviceId, m);
            });
            setMeasurements(newMeasurements);
            if (data.data.length > 0) {
              setLatestMeasurement(data.data[data.data.length - 1]);
            }
          } else if (data.type === "measurement") {
            // Real-time update
            const measurement = data.data as RadarMeasurement;
            setMeasurements((prev) => {
              const next = new Map(prev);
              next.set(measurement.deviceId, measurement);
              return next;
            });
            setLatestMeasurement(measurement);
            onMeasurement?.(measurement);
          }
        } catch (e) {
          console.error("Failed to parse WebSocket message:", e);
        }
      };

      ws.onerror = (event) => {
        const err = new Error("WebSocket error");
        console.error("📡 WebSocket error:", event);
        setError(err);
        onError?.(err);
      };

      ws.onclose = () => {
        console.log("📡 WebSocket disconnected");
        setIsConnected(false);
        wsRef.current = null;

        // Auto-reconnect
        if (autoConnect) {
          reconnectTimeoutRef.current = setTimeout(() => {
            console.log("📡 Attempting to reconnect...");
            connect();
          }, reconnectInterval);
        }
      };
    } catch (e) {
      const err = e instanceof Error ? e : new Error("Connection failed");
      setError(err);
      setIsLoading(false);
      onError?.(err);
    }
  }, [autoConnect, reconnectInterval, onError, onMeasurement]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const getHistory = useCallback(async (deviceId: string): Promise<RadarMeasurement[]> => {
    try {
      const response = await fetch(`${API_BASE}/${deviceId}/history?limit=100`);
      const result = await response.json();
      return result.success ? result.data : [];
    } catch (e) {
      console.error("Failed to fetch history:", e);
      return [];
    }
  }, []);

  const getMeasurement = useCallback(
    (deviceId: string): RadarMeasurement | undefined => {
      return measurements.get(deviceId);
    },
    [measurements]
  );

  // Auto-connect on mount
  useEffect(() => {
    if (autoConnect) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoConnect, connect, disconnect]);

  return {
    measurements,
    latestMeasurement,
    isConnected,
    isLoading,
    error,
    connect,
    disconnect,
    getHistory,
    getMeasurement,
  };
}

// Utility hook for a single device
export function useDeviceRadarData(deviceId: string) {
  const { measurements, isConnected, isLoading, error, getHistory } = useRadarData();
  const [history, setHistory] = useState<RadarMeasurement[]>([]);

  const measurement = measurements.get(deviceId);

  useEffect(() => {
    if (isConnected && deviceId) {
      getHistory(deviceId).then(setHistory);
    }
  }, [isConnected, deviceId, getHistory]);

  return {
    measurement,
    history,
    isConnected,
    isLoading,
    error,
  };
}
