/**
 * Holykell HK308 Modbus Gateway + HR2000 Radar Level Sensor
 * Shared types for radar data processing
 */

// Raw Modbus register data from HK308
export interface HK308RawData {
  registers: number[];
  timestamp: number;
}

// Processed radar measurement from HR2000
export interface RadarMeasurement {
  id: string;
  deviceId: string;
  deviceName: string;
  
  // Level measurements
  level: number;           // Current water level (mm)
  distance: number;        // Distance from sensor to surface (mm)
  emptyDistance: number;   // Distance when tank is empty (mm)
  fullDistance: number;    // Distance when tank is full (mm)
  
  // Calculated values
  percentFull: number;     // Tank fill percentage (0-100)
  volume?: number;         // Calculated volume (if tank dimensions known)
  
  // Signal quality
  signalStrength: number;  // Echo signal strength (dB)
  signalQuality: 'excellent' | 'good' | 'fair' | 'poor';
  
  // Device status
  status: 'online' | 'offline' | 'error' | 'calibrating';
  errorCode?: number;
  errorMessage?: string;
  
  // Timestamps
  timestamp: Date;
  lastUpdate: Date;
}

// Real-time stream event
export interface RadarDataEvent {
  type: 'measurement' | 'status' | 'alarm' | 'error';
  data: RadarMeasurement;
  source: 'hk308' | 'hr2000';
}

// Alarm thresholds configuration
export interface RadarAlarmConfig {
  deviceId: string;
  highLevelThreshold: number;   // mm - trigger alarm if level exceeds
  lowLevelThreshold: number;    // mm - trigger alarm if level drops below
  rateOfChangeThreshold: number; // mm/hour - rapid change detection
  signalLossTimeout: number;     // seconds - offline detection
}

// Historical data point for charts
export interface RadarHistoryPoint {
  timestamp: Date;
  level: number;
  distance: number;
  percentFull: number;
  signalStrength: number;
}

// Device configuration
export interface HK308Config {
  port: string;           // COM port or /dev/ttyUSB*
  baudRate: number;       // Default: 9600
  slaveId: number;        // Modbus slave address (default: 1)
  pollInterval: number;   // milliseconds between reads
  registers: {
    level: number;        // Register address for level reading
    distance: number;     // Register address for distance
    signal: number;       // Register address for signal strength
    status: number;       // Register address for device status
  };
}

// HR2000 Radar specific settings
export interface HR2000Config {
  measurementRange: number;    // Max measurement range (mm)
  deadZone: number;            // Near-field dead zone (mm)
  resolution: number;          // Measurement resolution (mm)
  beamAngle: number;           // Radar beam angle (degrees)
  frequency: number;           // Operating frequency (GHz)
}

// Tank/vessel configuration for volume calculation
export interface TankConfig {
  id: string;
  name: string;
  shape: 'cylindrical' | 'rectangular' | 'spherical' | 'custom';
  dimensions: {
    height: number;       // mm
    diameter?: number;    // mm (for cylindrical/spherical)
    length?: number;      // mm (for rectangular)
    width?: number;       // mm (for rectangular)
  };
  sensorMountHeight: number;  // Height of sensor above tank bottom (mm)
  volumeUnit: 'liters' | 'gallons' | 'cubic_meters';
}

// Utility functions
export function calculatePercentFull(
  distance: number,
  emptyDistance: number,
  fullDistance: number
): number {
  if (emptyDistance <= fullDistance) return 0;
  const range = emptyDistance - fullDistance;
  const currentLevel = emptyDistance - distance;
  return Math.max(0, Math.min(100, (currentLevel / range) * 100));
}

export function getSignalQuality(signalStrength: number): RadarMeasurement['signalQuality'] {
  if (signalStrength >= -40) return 'excellent';
  if (signalStrength >= -60) return 'good';
  if (signalStrength >= -80) return 'fair';
  return 'poor';
}

export function parseHK308Registers(raw: HK308RawData): Partial<RadarMeasurement> {
  // HK308 typically sends distance in register 0-1 as 32-bit float
  // This parsing depends on device configuration
  const [reg0, reg1] = raw.registers;
  
  // Convert two 16-bit registers to 32-bit float (IEEE 754)
  const buffer = new ArrayBuffer(4);
  const view = new DataView(buffer);
  view.setUint16(0, reg0, false); // Big-endian
  view.setUint16(2, reg1, false);
  const distance = view.getFloat32(0, false);
  
  return {
    distance: Math.round(distance),
    timestamp: new Date(raw.timestamp * 1000),
    lastUpdate: new Date(),
  };
}

// Default configuration
export const DEFAULT_HK308_CONFIG: HK308Config = {
  port: 'COM3',
  baudRate: 9600,
  slaveId: 1,
  pollInterval: 2000,
  registers: {
    level: 0,
    distance: 0,
    signal: 2,
    status: 4,
  },
};

export const DEFAULT_HR2000_CONFIG: HR2000Config = {
  measurementRange: 20000,  // 20 meters
  deadZone: 500,            // 0.5 meter dead zone
  resolution: 1,            // 1mm resolution
  beamAngle: 8,             // 8 degree beam
  frequency: 26,            // 26 GHz
};
