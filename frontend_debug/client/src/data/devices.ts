/**
 * Shared device data for the application
 * This serves as the mock database for devices
 */

export interface Device {
  id: string;
  name: string;
  location: string;
  status: "triggered" | "set" | "none";
  lat: number;
  lng: number;
  battery: number;
  signal: number;
  project?: string;
}

// Mock device data
export const devices: Device[] = [
  {
    id: "LS576041",
    name: "BH4 Middle Sabi",
    location: "Middle Sabi",
    status: "triggered",
    lat: -20.15,
    lng: 32.45,
    battery: 85,
    signal: 4,
    project: "save-catchment"
  },
  {
    id: "LS576048",
    name: "BH20 Musikavanhu South",
    location: "Save",
    status: "set",
    lat: -20.25,
    lng: 32.35,
    battery: 92,
    signal: 5,
    project: "save-catchment"
  },
  {
    id: "LS576049",
    name: "BH13 Chibuwe Water Supply",
    location: "Chibuwe",
    status: "triggered",
    lat: -20.35,
    lng: 32.25,
    battery: 78,
    signal: 3,
    project: "save-catchment"
  },
  {
    id: "LS576051",
    name: "D3B Chibuwe",
    location: "Save",
    status: "set",
    lat: -20.45,
    lng: 32.15,
    battery: 95,
    signal: 5,
    project: "save-catchment"
  },
  {
    id: "LS576054",
    name: "BH4 Chibuwe",
    location: "Save",
    status: "set",
    lat: -20.55,
    lng: 32.05,
    battery: 88,
    signal: 4,
    project: "save-catchment"
  },
  {
    id: "LS576057",
    name: "BH31 Middle Sabi",
    location: "Middle Sabi",
    status: "triggered",
    lat: -20.65,
    lng: 31.95,
    battery: 72,
    signal: 3,
    project: "save-catchment"
  },
  {
    id: "LS576059",
    name: "D6A Musikavanhu South",
    location: "Save",
    status: "set",
    lat: -20.75,
    lng: 31.85,
    battery: 90,
    signal: 4,
    project: "save-catchment"
  },
  {
    id: "LS576063",
    name: "BH24C Musikavanhu South",
    location: "Musikavanhu",
    status: "set",
    lat: -20.85,
    lng: 31.75,
    battery: 83,
    signal: 5,
    project: "save-catchment"
  },
  {
    id: "LS576065",
    name: "NaN",
    location: "Middle Sabi",
    status: "none",
    lat: -20.95,
    lng: 31.65,
    battery: 67,
    signal: 2,
    project: "save-catchment"
  },
];

// Get devices for a specific project
export function getDevicesByProject(projectId: string): Device[] {
  return devices.filter(device => device.project === projectId);
}

// Get all devices with location data
export function getDevicesWithLocation(): Device[] {
  return devices.filter(device => device.lat && device.lng);
}

// Get device by ID
export function getDeviceById(id: string): Device | undefined {
  return devices.find(device => device.id === id);
}
