/**
 * Server with MQTT subscriber for HK308 Modbus Gateway
 * Receives radar data and broadcasts via WebSocket to clients
 */

import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import { fileURLToPath } from "url";
import mqtt from "mqtt";
import {
  RadarMeasurement,
  RadarDataEvent,
  HK308RawData,
  parseHK308Registers,
  calculatePercentFull,
  getSignalQuality,
} from "../shared/radar-types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration
const MQTT_BROKER = process.env.MQTT_BROKER || "mqtt://test.mosquitto.org";
const MQTT_TOPIC = process.env.MQTT_TOPIC || "sensor/radar/data";
const PORT = process.env.PORT || 3000;

// Store latest measurements
const latestMeasurements: Map<string, RadarMeasurement> = new Map();
const measurementHistory: Map<string, RadarMeasurement[]> = new Map();
const MAX_HISTORY = 1000; // Keep last 1000 readings per device

// Tank configuration (would come from database in production)
const tankConfigs = new Map([
  ["HR2000-001", { emptyDistance: 5000, fullDistance: 500, name: "Tank A - Main Storage" }],
  ["HR2000-002", { emptyDistance: 3000, fullDistance: 300, name: "Tank B - Reserve" }],
]);

async function startServer() {
  const app = express();
  const server = createServer(app);
  
  // WebSocket server for real-time updates
  const wss = new WebSocketServer({ server, path: "/ws/radar" });
  
  // Track connected clients
  const clients = new Set<WebSocket>();
  
  wss.on("connection", (ws) => {
    console.log("📡 New WebSocket client connected");
    clients.add(ws);
    
    // Send current data to new client
    const currentData = Array.from(latestMeasurements.values());
    ws.send(JSON.stringify({
      type: "initial",
      data: currentData,
      timestamp: new Date().toISOString(),
    }));
    
    ws.on("close", () => {
      clients.delete(ws);
      console.log("📡 WebSocket client disconnected");
    });
    
    ws.on("message", (message) => {
      try {
        const request = JSON.parse(message.toString());
        
        // Handle history requests
        if (request.type === "getHistory" && request.deviceId) {
          const history = measurementHistory.get(request.deviceId) || [];
          ws.send(JSON.stringify({
            type: "history",
            deviceId: request.deviceId,
            data: history.slice(-100), // Last 100 readings
          }));
        }
      } catch (e) {
        console.error("WebSocket message error:", e);
      }
    });
  });
  
  // Broadcast to all connected clients
  function broadcast(event: RadarDataEvent) {
    const message = JSON.stringify(event);
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }
  
  // Connect to MQTT broker for HK308 data
  console.log(`🔄 Connecting to MQTT broker: ${MQTT_BROKER}`);
  const mqttClient = mqtt.connect(MQTT_BROKER);
  
  mqttClient.on("connect", () => {
    console.log(`✅ Connected to MQTT broker: ${MQTT_BROKER}`);
    mqttClient.subscribe(MQTT_TOPIC, (err) => {
      if (err) {
        console.error(`❌ MQTT subscribe error: ${err}`);
      } else {
        console.log(`📡 Subscribed to topic: ${MQTT_TOPIC}`);
      }
    });
    
    // Also subscribe to device-specific topics
    mqttClient.subscribe("sensor/+/data");
    mqttClient.subscribe("holykell/+/measurement");
  });
  
  mqttClient.on("message", (topic, message) => {
    try {
      const payload = JSON.parse(message.toString());
      console.log(`📥 Received data on ${topic}:`, payload);
      
      // Process HK308 raw data
      const rawData: HK308RawData = {
        registers: payload.registers || [payload.distance || 0, 0],
        timestamp: payload.timestamp || Date.now() / 1000,
      };
      
      // Extract device ID from topic or payload
      const deviceId = payload.deviceId || topic.split("/")[1] || "HR2000-001";
      const config = tankConfigs.get(deviceId) || { emptyDistance: 5000, fullDistance: 500, name: "Unknown Device" };
      
      // Parse and calculate measurements
      const parsed = parseHK308Registers(rawData);
      const distance = parsed.distance || (rawData.registers[0] || 0);
      
      const measurement: RadarMeasurement = {
        id: `${deviceId}-${Date.now()}`,
        deviceId,
        deviceName: config.name,
        level: config.emptyDistance - distance,
        distance,
        emptyDistance: config.emptyDistance,
        fullDistance: config.fullDistance,
        percentFull: calculatePercentFull(distance, config.emptyDistance, config.fullDistance),
        signalStrength: payload.signalStrength || -50,
        signalQuality: getSignalQuality(payload.signalStrength || -50),
        status: "online",
        timestamp: new Date(rawData.timestamp * 1000),
        lastUpdate: new Date(),
      };
      
      // Store latest measurement
      latestMeasurements.set(deviceId, measurement);
      
      // Add to history
      if (!measurementHistory.has(deviceId)) {
        measurementHistory.set(deviceId, []);
      }
      const history = measurementHistory.get(deviceId)!;
      history.push(measurement);
      if (history.length > MAX_HISTORY) {
        history.shift();
      }
      
      // Broadcast to all connected WebSocket clients
      broadcast({
        type: "measurement",
        data: measurement,
        source: "hk308",
      });
      
      console.log(`✅ Processed: ${deviceId} - Level: ${measurement.level}mm (${measurement.percentFull.toFixed(1)}%)`);
      
    } catch (error) {
      console.error("❌ Error processing MQTT message:", error);
    }
  });
  
  mqttClient.on("error", (error) => {
    console.error(`❌ MQTT error: ${error}`);
  });
  
  // REST API endpoints
  app.use(express.json());
  
  // Get all current measurements
  app.get("/api/radar/current", (_req, res) => {
    res.json({
      success: true,
      data: Array.from(latestMeasurements.values()),
      timestamp: new Date().toISOString(),
    });
  });
  
  // Get specific device measurement
  app.get("/api/radar/:deviceId", (req, res) => {
    const { deviceId } = req.params;
    const measurement = latestMeasurements.get(deviceId);
    
    if (measurement) {
      res.json({ success: true, data: measurement });
    } else {
      res.status(404).json({ success: false, error: "Device not found" });
    }
  });
  
  // Get device history
  app.get("/api/radar/:deviceId/history", (req, res) => {
    const { deviceId } = req.params;
    const limit = parseInt(req.query.limit as string) || 100;
    const history = measurementHistory.get(deviceId) || [];
    
    res.json({
      success: true,
      deviceId,
      data: history.slice(-limit),
      total: history.length,
    });
  });
  
  // Get all configured devices
  app.get("/api/radar/devices", (_req, res) => {
    const devices = Array.from(tankConfigs.entries()).map(([id, config]) => ({
      id,
      ...config,
      latestMeasurement: latestMeasurements.get(id),
    }));
    res.json({ success: true, data: devices });
  });
  
  // Serve static files
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use(express.static(staticPath));

  // Handle client-side routing
  app.get("*", (_req, res) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });

  server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}/`);
    console.log(`📡 WebSocket endpoint: ws://localhost:${PORT}/ws/radar`);
    console.log(`📊 REST API: http://localhost:${PORT}/api/radar/current`);
  });
  
  // Generate simulated data for development/testing
  if (process.env.SIMULATE_DATA === "true") {
    console.log("🎮 Simulation mode enabled - generating test data");
    setInterval(() => {
      const deviceId = Math.random() > 0.5 ? "HR2000-001" : "HR2000-002";
      const config = tankConfigs.get(deviceId)!;
      
      // Simulate varying water level
      const baseDistance = 2500;
      const variance = Math.sin(Date.now() / 10000) * 500 + Math.random() * 100;
      const distance = Math.round(baseDistance + variance);
      
      const measurement: RadarMeasurement = {
        id: `${deviceId}-${Date.now()}`,
        deviceId,
        deviceName: config.name,
        level: config.emptyDistance - distance,
        distance,
        emptyDistance: config.emptyDistance,
        fullDistance: config.fullDistance,
        percentFull: calculatePercentFull(distance, config.emptyDistance, config.fullDistance),
        signalStrength: -45 + Math.random() * 10,
        signalQuality: "good",
        status: "online",
        timestamp: new Date(),
        lastUpdate: new Date(),
      };
      
      latestMeasurements.set(deviceId, measurement);
      
      if (!measurementHistory.has(deviceId)) {
        measurementHistory.set(deviceId, []);
      }
      measurementHistory.get(deviceId)!.push(measurement);
      
      broadcast({
        type: "measurement",
        data: measurement,
        source: "hk308",
      });
    }, 2000);
  }
}

startServer().catch(console.error);
