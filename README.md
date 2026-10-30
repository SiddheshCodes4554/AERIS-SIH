<div align="center">

# 🛰️ AERIS — Autonomous Edge Rescue & Intelligence System
### Autonomous Disaster Response UAV Command Center & Edge AI Intelligence Platform

[![Smart India Hackathon](https://img.shields.io/badge/SIH-Disaster%20Response%20UAV-00C9A7?style=for-the-badge&logo=drone)](https://github.com/SiddheshCodes4554/AERIS-SIH)
[![YOLOv8 Edge Vision](https://img.shields.io/badge/YOLOv8-Concurrent%20Dual--Model%20AI-FF6B6B?style=for-the-badge&logo=ultralytics)](https://github.com/SiddheshCodes4554/AERIS-SIH)
[![PX4 Autopilot](https://img.shields.io/badge/PX4-Gazebo%20%2F%20ROS%202%20Integrated-3B8EDB?style=for-the-badge&logo=drone)](https://github.com/SiddheshCodes4554/AERIS-SIH)
[![FastAPI](https://img.shields.io/badge/FastAPI-Async%20WebSocket%20Backend-009688?style=for-the-badge&logo=fastapi)](https://github.com/SiddheshCodes4554/AERIS-SIH)
[![React Vite](https://img.shields.io/badge/React%2018-Tactical%20HUD%20Dashboard-61DAFB?style=for-the-badge&logo=react)](https://github.com/SiddheshCodes4554/AERIS-SIH)

<br/>

**AERIS** is a mission-critical autonomous aerial reconnaissance and Edge AI search-and-rescue platform designed for GPS-denied, high-consequence disaster environments. Combining real-time computer vision, multi-hazard fire and human detection, authoritative PX4 drone telemetry, spatial clustering, and autonomous signal-loss backtracking, AERIS delivers situational intelligence to emergency disaster response operators in real time.

</div>

---

## 📸 System Overview

<div align="center">
  <img src="docs/screenshots/aeris_command_center_overview.png" alt="AERIS Command Center Overview" width="100%" />
  <p><em>Figure 1: AERIS Autonomous Disaster Response UAV Unified Command Center in active dual-reconnaissance mode over Chamoli Gorge.</em></p>
</div>

---

## 🌟 Core System Capabilities

### 1. Concurrent Dual-Model Edge AI Vision (People + Fire)
AERIS deploys a concurrent dual-model neural vision pipeline operating on a single shared camera frame, eliminating the latency and memory overhead of duplicate streams.

<div align="center">
  <img src="docs/screenshots/live_ai_camera_feed.png" alt="Live AI Camera Feed" width="90%" />
  <p><em>Figure 2: Real-time Edge AI vision feed showing multi-target tactical HUD detection boxes and live telemetry telemetry badges.</em></p>
</div>

- **Concurrent Inference**: Evaluates every video frame simultaneously against:
  - **Human & Object Detection**: Ultralytics YOLOv8 network optimized for human survivors (`PERSON`), emergency transports (`CAR`, `TRUCK`, `AIRCRAFT`), and rescue equipment.
  - **Dedicated Fire & Hazard Detection**: Specialized fire model (`fire_smoke_yolov8n.pt`) identifying active flames and combustion hazards.
- **Tactical HUD Reticle**: Bounding boxes feature exponential moving average (EMA) jitter smoothing, corner brackets, crosshairs, and confidence callout badges.
  - **Survivor / Person**: Vivid neon green HUD (`#70EB78`).
  - **Active Fire / Flames**: High-visibility fiery orange-red HUD (`#FF4B1E`).
- **Multi-Hazard Threat State Machine**:
  - `CRITICAL`: Fire detected **and** one or more survivors in immediate danger (`fire_count > 0` and `person_count > 0`).
  - `HAZARD`: Active fire detected in the reconnaissance zone (`fire_count > 0`).
  - `WATCH`: Survivor located without immediate fire hazard (`person_count > 0`).
  - `NORMAL`: Search sweep nominal, no anomalies detected.
- **Failover Protection**: In the event that the secondary fire model is missing or unreadable, the system issues a warning log and automatically preserves survivor detection without crashing the backend or interrupting mission flight feeds.

---

### 2. Tactical Mission Map & Haversine Spatial Clustering
The AERIS Live Mission Map provides drone geolocation and survivor coordinate georeferencing against dark satellite basemap imagery.

<div align="center">
  <img src="docs/screenshots/live_mission_map.png" alt="Live Mission Map" width="90%" />
  <p><em>Figure 3: Satellite GIS mapping layer displaying flight path breadcrumbs, disaster risk heatmap zones, and clustered target observation markers.</em></p>
</div>

- **Authoritative Drone GPS Pipeline**: High-frequency drone coordinates are ingested from the PX4 Autopilot / Gazebo simulation stack via dedicated REST and WebSocket location endpoints. Generic non-spatial telemetry is prohibited from modifying GPS coordinates, eliminating telemetry overwrite anomalies.
- **Spatial Target Clustering**: To prevent visual map clutter caused by continuous 30 FPS camera hits over stationary targets, AERIS employs a Haversine clustering engine:
  - Observations within a **25-meter radius** are consolidated into a single unified Target Zone Pin (`🎯 PERSON (14x) • 94% [HIGH]`).
  - Markers dynamically position at the **weighted spatial centroid** of all sightings.
  - High-visibility hit badges show exact sighting frequencies, while an interactive HUD popup displays the complete chronological log with individual confidence ratings and UTC timestamps.
- **Disaster Hazard Heatmap Layers**: Visualizes geofenced danger sectors with risk radii, including flash-flood spillways, unstable avalanche slopes, and active debris fields.

---

### 3. Rescue Intelligence & Georeferenced Observation Logging
Every confirmed visual acquisition is logged with the drone's position at the instant of detection.

<div align="center">
  <img src="docs/screenshots/rescue_intelligence_telemetry.png" alt="Rescue Intelligence" width="90%" />
  <p><em>Figure 4: Real-time event log and survivor observation cards with georeferenced coordinates and sensor status.</em></p>
</div>

- **Georeferenced Target Extraction**: When a survivor or hazard is confirmed, the system tags the observation with the drone's current latitude, longitude, barometric altitude, speed, and heading.
- **Debounced Incident Stream**: An event cooldown engine prevents duplicate notification spam while guaranteeing that confidence spikes (+10%) trigger immediate priority alerts.
- **Priority Classification**: Automated rule-based assessment categorizing sightings into `HIGH PRIORITY` (≥85%), `MEDIUM PRIORITY` (≥65%), and `LOW PRIORITY`.

---

### 4. Multi-Sensor Fusion & Risk Matrix
To maximize target acquisition fidelity during degraded atmospheric conditions, AERIS incorporates a multi-modal sensor fusion pipeline.

<div align="center">
  <img src="docs/screenshots/sensor_fusion_risk_heatmap.png" alt="Sensor Fusion and Risk Heatmap" width="90%" />
  <p><em>Figure 5: Multi-spectral sensor fusion breakdown (RGB + Thermal Ironbow) and real-time survivor probability matrix.</em></p>
</div>

- **Fused Target Probability**: Dynamically weights visible light (RGB) and long-wave infrared (Thermal EO/IR) streams to derive a combined target confidence score (e.g. RGB 91% + Thermal 94% $\rightarrow$ Fused 97% Target Survivor).
- **Thermal Mode Emulation**: Rapid switching between standard RGB optical, simulated high-contrast Ironbow thermal palettes, and tactical AI overlay modes.

---

### 5. Autonomous Backtracking & Edge Failover Resilience
In extreme disaster zones, communication links between the UAV and ground stations frequently suffer total signal degradation.

- **Offline Edge Autonomy**: When RF telemetry drops, the onboard edge node enters `AUTONOMOUS BACKTRACKING` mode.
- **Telemetry Buffering**: Telemetry points and detection coordinates are cached locally into on-device ring buffers without frame dropping.
- **Reverse Waypoint Tracing**: The drone navigates in reverse along its recorded breadcrumb path back to the Last Known Connected Checkpoint until ground station telemetry is re-established.

---

## 🏗️ System Architecture & Data Flow

```
┌────────────────────────────────────────────────────────────────────────┐
│                        AERIS ONBOARD EDGE UAV                          │
│                                                                        │
│   ┌────────────────────────┐            ┌──────────────────────────┐   │
│   │   PX4 Autopilot v1.14  │            │  EO / IR Camera Payload  │   │
│   │   (Gazebo / Hardware)  │            │  (OBS / USB / PhoneCam)  │   │
│   └───────────┬────────────┘            └────────────┬─────────────┘   │
│               │ MAVLink / ROS 2                      │ OpenCV DirectShow│
│               ▼                                      ▼                 │
│   ┌────────────────────────┐            ┌──────────────────────────┐   │
│   │    Telemetry Service   │            │   Camera Frame Service   │   │
│   │  (Kinematics & GPS)    │            │   (Double-Buffered Mat)  │   │
│   └───────────┬────────────┘            └────────────┬─────────────┘   │
│               │                                      │ Shared Frame    │
│               │                                      ▼                 │
│               │                         ┌──────────────────────────┐   │
│               │                         │  Concurrent Edge Engine  │   │
│               │                         │  ├─ YOLOv8 (Human/Obj)   │   │
│               │                         │  └─ YOLOv8 (Fire/Smoke)  │   │
│               │                         └────────────┬─────────────┘   │
│               │                                      │ Annotated JPEGs │
│               ▼                                      ▼                 │
│   ┌────────────────────────────────────────────────────────────────┐   │
│   │                 AERIS FastAPI Backend Server                   │   │
│   │   - REST Endpoints (/api/telemetry, /api/location, /api/ai)    │   │
│   │   - MJPEG Streaming (/api/video/detection-feed)                │   │
│   │   - WebSocket Live Stream (/ws/live)                           │   │
│   └───────────────────────────────┬────────────────────────────────┘   │
└───────────────────────────────────┼────────────────────────────────────┘
                                    │ Wi-Fi / LTE / Radio Mesh
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                  AERIS TACTICAL COMMAND DASHBOARD                      │
│                                                                        │
│  ┌───────────────────────┐ ┌──────────────────────┐ ┌────────────────┐ │
│  │    Live Mission Map   │ │  Live AI Camera Feed │ │  Rescue Intel  │ │
│  │  - Esri Satellite GIS │ │  - Tactical Bounding │ │  - Target Log  │ │
│  │  - Spatial Clustering │ │  - Multi-Hazard HUD  │ │  - GPS Georef │ │
│  │  - Flight Trail (PX4) │ │  - Model / Conf Dial │ │  - Fused Risk  │ │
│  └───────────────────────┘ └──────────────────────┘ └────────────────┘ │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 📡 API & Communication Specifications

### WebSocket Live Stream (`/ws/live`)
The unified WebSocket channel multiplexes real-time telemetry, location, and AI detections:

| Message Type | Direction | Description |
| :--- | :--- | :--- |
| `init` | Server $\rightarrow$ Client | Transmits baseline drone status, mission configuration, and AI engine metadata. |
| `telemetry` | Server $\rightarrow$ Client | Kinematic telemetry updates (Battery, Speed, Altitude, Heading, Mission State). *Stripped of spatial GPS coordinates to preserve location authority.* |
| `location` | Server $\rightarrow$ Client | Authoritative PX4 drone coordinates (`latitude`, `longitude`, `altitude`, `source`). |
| `detections_update`| Server $\rightarrow$ Client | Real-time array of active bounding boxes, confidence values, person counts, fire counts, and hazard level. |
| `detection` | Server $\rightarrow$ Client | Debounced target acquisition event containing georeferenced drone GPS observation point. |

### REST Endpoints Summary

- `GET /api/health` — System status, camera availability, and telemetry heartbeat.
- `GET /api/location/current` — Authoritative drone GPS position from PX4 / simulator bridge.
- `GET /api/location/path` — Complete breadcrumb flight trail history for path rendering.
- `GET /api/video/detection-feed` — Low-latency MJPEG video stream with tactical HUD bounding box annotations.
- `GET /api/ai/status` — Inference frame rate (FPS), latency (ms), active models, and hazard state.
- `POST /api/ai/config` — Dynamic adjustment of YOLO model architecture, confidence threshold, fire threshold, or target filter.
- `GET /api/detections/history` — Chronological record of confirmed target sightings.
- `POST /api/telemetry/simulator` — Ingestion endpoint for external ROS 2 / Gazebo simulation nodes.

---

## 🗺️ Operational Disaster Profiles

AERIS includes pre-configured operational theater profiles calibrated for immediate tactical deployment:

1. **Sector B-4: Chamoli Gorge (Flood Reconnaissance)**
   - *Environment*: Steep mountainous terrain with raging water flow and high cloud cover.
   - *Key Hazards*: Flash flooding, isolated survivors stranded on river embankments, severed road access.
2. **Sector R-2: Rishikesh Basin (Landslide Assessment)**
   - *Environment*: Forested foothills with extensive mudslides and rockfalls.
   - *Key Hazards*: Buried infrastructure, blocked evacuation arteries, trapped transport vehicles.
3. **Sector K-1: Kedarnath Valley (Avalanche Search)**
   - *Environment*: High-altitude sub-zero alpine zone with low optical contrast.
   - *Key Hazards*: Hypothermia risks, whiteout conditions, rapid survivor burial requiring thermal/optical fusion.

---

## 🛡️ Data Integrity & Safety Systems

- **GPS Authority Separation**: Spatial telemetry is strictly separated from general mission metrics. Telemetry streams cannot override the authoritative PX4 simulator navigation pipeline.
- **Fail-Safe Video Pipeline**: If an input camera device disconnects, the video engine switches to a synthesized tactical standby canvas, continuously polling for reconnection without crashing active mission listeners.
- **Persistence Filtering**: Low-confidence candidate detections require multi-frame temporal persistence (2 consecutive frames) to eliminate transient false positives before triggering alert dispatchers.

---

## ⚖️ License & Attribution

Developed for the **Smart India Hackathon (SIH)** — Autonomous Disaster Response & Aerial Search-and-Rescue UAV Division.  
Distributed under the MIT License. See `LICENSE` for details.
