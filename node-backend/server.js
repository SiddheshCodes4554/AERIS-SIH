/**
 * AERIS Node.js Robotics & Telemetry Backend
 * Connects to ArduPilot SITL simulation via MAVLink (TCP/UDP),
 * normalizes GPS, attitude, and battery telemetry,
 * and broadcasts clean JSON to the React frontend via WebSockets every 1 second.
 */

import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { TelemetryNormalizer } from './normalizer.js';
import { MavlinkSitlService } from './mavlink-sitl.js';

const PORT = parseInt(process.env.PORT || '8000', 10);
const BROADCAST_INTERVAL_MS = parseInt(process.env.BROADCAST_INTERVAL_MS || '1000', 10);

// Initialize telemetry normalizer and SITL MAVLink service
const normalizer = new TelemetryNormalizer('AERIS-01');
const sitlService = new MavlinkSitlService(normalizer, {
  protocol: process.env.MAVLINK_PROTOCOL || 'tcp',
  host: process.env.SITL_HOST || '127.0.0.1',
  port: process.env.SITL_PORT || (process.env.MAVLINK_PROTOCOL === 'udp' ? 14550 : 5760),
  enableFallback: process.env.ENABLE_MOCK_FALLBACK !== 'false'
});

// Create HTTP server for REST & health endpoints
const server = http.createServer((req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === '/' || url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      service: 'aeris-node-mavlink-backend',
      status: 'healthy',
      sitl: {
        connected: sitlService.isConnected,
        protocol: sitlService.protocolType.toUpperCase(),
        target: `${sitlService.host}:${sitlService.port}`
      },
      latestTelemetry: normalizer.getNormalizedPayload()
    }, null, 2));
    return;
  }

  if (url.pathname === '/api/telemetry') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(normalizer.getNormalizedPayload(), null, 2));
    return;
  }

  if (url.pathname === '/api/location/current') {
    const payload = normalizer.getNormalizedPayload();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'active',
      source: 'ARDUPILOT_SITL',
      latitude: payload.gps.latitude,
      longitude: payload.gps.longitude,
      altitude: payload.gps.altitudeRel,
      speed: payload.gps.groundSpeedMs,
      heading: payload.gps.headingDeg
    }, null, 2));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

// Create WebSocket server attached to HTTP server
const wss = new WebSocketServer({ server });

wss.on('connection', (ws, req) => {
  const clientIp = req.socket.remoteAddress;
  console.log(`[WebSocket] Client connected from ${clientIp}`);

  // Send initial frame immediately upon connection
  const initFrames = normalizer.getBroadcastFrames();
  initFrames.forEach(frame => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(frame));
    }
  });

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message.toString());
      console.log('[WebSocket Received]', data);
    } catch (e) {
      // Ignore unparseable client messages
    }
  });

  ws.on('close', () => {
    console.log(`[WebSocket] Client disconnected (${clientIp})`);
  });

  ws.on('error', (err) => {
    console.error(`[WebSocket Error] ${err.message}`);
  });
});

/**
 * Broadcast normalized telemetry payload to all connected React clients every 1 second
 */
let broadcastCount = 0;
const broadcastInterval = setInterval(() => {
  if (wss.clients.size === 0) return;

  const frames = normalizer.getBroadcastFrames();
  const normalized = normalizer.getNormalizedPayload();

  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      // Broadcast the normalized messages
      frames.forEach(frame => {
        client.send(JSON.stringify(frame));
      });
    }
  });

  broadcastCount += 1;
  if (broadcastCount % 5 === 0) {
    console.log(
      `[Broadcast 1s] SITL:${normalized.connected ? 'ONLINE' : 'FALLBACK'} | ` +
      `GPS: (${normalized.gps.latitude.toFixed(5)}, ${normalized.gps.longitude.toFixed(5)}) Alt: ${normalized.gps.altitudeRel}m | ` +
      `Attitude: [Roll: ${normalized.attitude.rollDeg}°, Pitch: ${normalized.attitude.pitchDeg}°, Yaw: ${normalized.attitude.yawDeg}°] | ` +
      `Battery: ${normalized.battery.remainingPercent}% (${normalized.battery.voltageVolts}V) | Clients: ${wss.clients.size}`
    );
  }
}, BROADCAST_INTERVAL_MS);

// Start server
server.listen(PORT, '0.0.0.0', () => {
  console.log(`================================================================`);
  console.log(`🛰️  AERIS MAVLink Telemetry Node.js Backend is LIVE`);
  console.log(`📡 HTTP Server: http://0.0.0.0:${PORT}`);
  console.log(`🔌 WebSocket Stream: ws://0.0.0.0:${PORT}/ws/live`);
  console.log(`🎮 SITL Target: ${sitlService.protocolType.toUpperCase()} ${sitlService.host}:${sitlService.port}`);
  console.log(`⏱️  Broadcast Interval: ${BROADCAST_INTERVAL_MS}ms (1 Hz)`);
  console.log(`================================================================`);

  // Start SITL MAVLink listener
  sitlService.start();
});

// Graceful shutdown
const cleanup = () => {
  console.log('\n[Shutdown] Shutting down AERIS Node backend...');
  clearInterval(broadcastInterval);
  sitlService.stop();
  wss.close(() => {
    server.close(() => {
      console.log('[Shutdown] Server closed cleanly.');
      process.exit(0);
    });
  });
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
