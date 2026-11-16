# 🛰️ AERIS ArduPilot SITL MAVLink Telemetry Backend

High-performance Node.js companion telemetry bridge that connects to **ArduPilot SITL (Software-In-The-Loop)** over TCP/UDP via `node-mavlink`, parses incoming MAVLink packets, extracts real-time flight metrics, normalizes the data, and broadcasts clean JSON payloads to the React tactical command center over WebSockets every **1 second (1 Hz)**.

---

## 🏗️ Architecture & Data Pipeline

```
┌─────────────────────────────────┐
│     ArduPilot SITL Simulator    │
│     (ArduCopter / ArduPlane)    │
│   Outputs MAVLink on TCP 5760   │
└───────────────┬─────────────────┘
                │ MAVLink v2 binary stream
                ▼
┌─────────────────────────────────┐
│     AERIS Node.js Backend       │
│  1. MavLinkPacketSplitter       │
│  2. MavLinkPacketParser         │
│  3. Packet Normalizer:          │
│     - GLOBAL_POSITION_INT (33)  │
│     - ATTITUDE (30)             │
│     - SYS_STATUS (1)            │
└───────────────┬─────────────────┘
                │ WebSocket broadcast (1 Hz)
                ▼
┌─────────────────────────────────┐
│     React Tactical HUD (UI)     │
│  - Live Drone Geolocation Map   │
│  - Pitch / Roll / Yaw Reticles  │
│  - Battery & Power Diagnostics  │
└─────────────────────────────────┘
```

---

## 📡 MAVLink Packet Extraction & Normalization

| MAVLink Message | Message ID | Extracted Fields | Normalization / Conversion Formula |
| :--- | :---: | :--- | :--- |
| **`GLOBAL_POSITION_INT`** | `33` | `lat`, `lon` | Degrees: `lat / 1e7`, `lon / 1e7` |
| | | `alt`, `relativeAlt` | Meters: `alt / 1000.0` (AMSL), `relativeAlt / 1000.0` (AGL) |
| | | `hdg` | Degrees: `hdg / 100.0` (0° – 360°) |
| | | `vx`, `vy`, `vz` | Ground Speed: `√(vx² + vy²) / 100.0` m/s |
| **`ATTITUDE`** | `30` | `roll`, `pitch`, `yaw` | Degrees: `(rad × 180.0) / π` |
| | | `rollspeed`, `pitchspeed`, `yawspeed` | Rad/s angular velocity rates |
| **`SYS_STATUS`** | `1` | `voltageBattery` | Volts: `voltageBattery / 1000.0` V |
| | | `currentBattery` | Amperes: `currentBattery / 100.0` A |
| | | `batteryRemaining` | Battery percentage remaining: `0% – 100%` |

---

## 📦 Normalized WebSocket JSON Schema (1 Hz Broadcast)

Every second, connected clients receive the clean, normalized payload:

```json
{
  "type": "mavlink_telemetry",
  "timestamp": "2026-11-16T06:00:00.000Z",
  "data": {
    "droneId": "AERIS-01",
    "source": "ARDUPILOT_SITL",
    "connected": true,
    "gps": {
      "latitude": 30.4158021,
      "longitude": 79.3245145,
      "altitudeMsl": 1425.2,
      "altitudeRel": 45.5,
      "groundSpeedMs": 8.6,
      "headingDeg": 142.0,
      "velocity": {
        "vx": 6.2,
        "vy": 4.1,
        "vz": -0.5
      }
    },
    "attitude": {
      "rollDeg": 1.25,
      "pitchDeg": -0.85,
      "yawDeg": 142.0,
      "rates": {
        "rollSpeedRadS": 0.01,
        "pitchSpeedRadS": 0.01,
        "yawSpeedRadS": 0.02
      }
    },
    "battery": {
      "remainingPercent": 84,
      "voltageVolts": 22.4,
      "currentAmperes": 14.5
    },
    "system": {
      "flightMode": "AUTO",
      "systemStatus": "ONLINE",
      "lastMessageReceived": "GLOBAL_POSITION_INT"
    }
  }
}
```

---

## 🚀 How to Run

### Method 1: All-In-One with Docker Compose (Recommended)

Spins up the **ArduPilot SITL container**, **Node backend**, and **React HUD** with one single command:

```bash
docker compose up --build
```

- **Frontend Dashboard**: `http://localhost:3000`
- **Node Telemetry Stream**: `ws://localhost:8000/ws/live`
- **ArduPilot SITL TCP**: `localhost:5760`
- **ArduPilot SITL UDP**: `localhost:14550`

### Method 2: Running Node Backend Locally

1. Install dependencies:
   ```bash
   cd node-backend
   npm install
   ```

2. Start the backend:
   ```bash
   node server.js
   ```

3. Environment Variables:
   - `PORT`: HTTP and WebSocket port (default: `8000`)
   - `SITL_HOST`: Host of the ArduPilot SITL instance (default: `127.0.0.1`)
   - `SITL_PORT`: Port of the SITL instance (default: `5760` for TCP, `14550` for UDP)
   - `MAVLINK_PROTOCOL`: Connection protocol, `tcp` or `udp` (default: `tcp`)
   - `BROADCAST_INTERVAL_MS`: Telemetry broadcast period (default: `1000` ms)
   - `ENABLE_MOCK_FALLBACK`: Whether to simulate MAVLink packets when SITL is disconnected (default: `true`)
