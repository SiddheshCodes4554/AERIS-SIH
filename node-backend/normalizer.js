/**
 * AERIS MAVLink Telemetry Normalizer
 * Normalizes raw MAVLink packets (GLOBAL_POSITION_INT, ATTITUDE, SYS_STATUS)
 * into a clean, unified JSON structure for robotic command centers.
 */

export class TelemetryNormalizer {
  constructor(droneId = 'AERIS-01') {
    this.droneId = droneId;
    this.source = 'ARDUPILOT_SITL';
    this.lastPacketTime = null;

    // Current normalized state
    this.state = {
      timestamp: new Date().toISOString(),
      droneId: this.droneId,
      source: this.source,
      connected: false,
      gps: {
        latitude: 30.4158,
        longitude: 79.3245,
        altitudeMsl: 0.0,
        altitudeRel: 0.0,
        groundSpeedMs: 0.0,
        headingDeg: 0.0,
        velocity: { vx: 0, vy: 0, vz: 0 }
      },
      attitude: {
        rollDeg: 0.0,
        pitchDeg: 0.0,
        yawDeg: 0.0,
        rates: {
          rollSpeedRadS: 0.0,
          pitchSpeedRadS: 0.0,
          yawSpeedRadS: 0.0
        }
      },
      battery: {
        remainingPercent: 100,
        voltageVolts: 0.0,
        currentAmperes: 0.0
      },
      system: {
        flightMode: 'AUTO',
        systemStatus: 'ONLINE',
        lastMessageReceived: null
      }
    };
  }

  setConnected(connected) {
    this.state.connected = connected;
  }

  /**
   * GLOBAL_POSITION_INT (ID: 33)
   * Fields:
   *  lat: Latitude, expressed as degrees * 1E7
   *  lon: Longitude, expressed as degrees * 1E7
   *  alt: Altitude in millimeters AMSL
   *  relativeAlt: Altitude above home in millimeters
   *  vx, vy, vz: Ground speed in cm/s
   *  hdg: Vehicle heading (yaw angle) in cdeg (0..35999)
   */
  updateGlobalPosition(packet) {
    this.lastPacketTime = Date.now();
    this.state.connected = true;

    const lat = packet.lat / 1e7;
    const lon = packet.lon / 1e7;
    const altMsl = packet.alt / 1000.0;
    const altRel = packet.relativeAlt / 1000.0;
    const heading = packet.hdg / 100.0;

    const vxMs = packet.vx / 100.0;
    const vyMs = packet.vy / 100.0;
    const vzMs = packet.vz / 100.0;
    const groundSpeed = Math.sqrt(vxMs * vxMs + vyMs * vyMs);

    this.state.gps = {
      latitude: Number(lat.toFixed(7)),
      longitude: Number(lon.toFixed(7)),
      altitudeMsl: Number(altMsl.toFixed(2)),
      altitudeRel: Number(altRel.toFixed(2)),
      groundSpeedMs: Number(groundSpeed.toFixed(2)),
      headingDeg: Number(heading.toFixed(1)),
      velocity: {
        vx: Number(vxMs.toFixed(2)),
        vy: Number(vyMs.toFixed(2)),
        vz: Number(vzMs.toFixed(2))
      }
    };
    this.state.system.lastMessageReceived = 'GLOBAL_POSITION_INT';
  }

  /**
   * ATTITUDE (ID: 30)
   * Fields:
   *  roll: Roll angle (-pi..+pi) in radians
   *  pitch: Pitch angle (-pi..+pi) in radians
   *  yaw: Yaw angle (-pi..+pi) in radians
   *  rollspeed, pitchspeed, yawspeed: Angular speeds in rad/s
   */
  updateAttitude(packet) {
    this.lastPacketTime = Date.now();
    this.state.connected = true;

    const toDeg = (rad) => (rad * 180.0) / Math.PI;

    this.state.attitude = {
      rollDeg: Number(toDeg(packet.roll).toFixed(2)),
      pitchDeg: Number(toDeg(packet.pitch).toFixed(2)),
      yawDeg: Number(((toDeg(packet.yaw) + 360) % 360).toFixed(2)),
      rates: {
        rollSpeedRadS: Number(packet.rollspeed.toFixed(3)),
        pitchSpeedRadS: Number(packet.pitchspeed.toFixed(3)),
        yawSpeedRadS: Number(packet.yawspeed.toFixed(3))
      }
    };
    this.state.system.lastMessageReceived = 'ATTITUDE';
  }

  /**
   * SYS_STATUS (ID: 1)
   * Fields:
   *  voltageBattery: Battery voltage, in millivolts (1 = 1 millivolt)
   *  currentBattery: Battery current, in 10*milliamperes (1 = 10 milliampere)
   *  batteryRemaining: Remaining battery energy (0%: 0, 100%: 100)
   */
  updateSysStatus(packet) {
    this.lastPacketTime = Date.now();
    this.state.connected = true;

    const voltage = packet.voltageBattery / 1000.0;
    const current = packet.currentBattery >= 0 ? packet.currentBattery / 100.0 : 0.0;
    const remaining = packet.batteryRemaining >= 0 ? packet.batteryRemaining : 100;

    this.state.battery = {
      remainingPercent: Math.max(0, Math.min(100, Math.round(remaining))),
      voltageVolts: Number(voltage.toFixed(2)),
      currentAmperes: Number(current.toFixed(2))
    };
    this.state.system.lastMessageReceived = 'SYS_STATUS';
  }

  /**
   * Returns clean, normalized JSON payload representing authoritative state.
   */
  getNormalizedPayload() {
    this.state.timestamp = new Date().toISOString();
    return JSON.parse(JSON.stringify(this.state));
  }

  /**
   * Generates WebSocket frames compatible with React tactical HUD dashboard
   * as well as standard robotics subscribers.
   */
  getBroadcastFrames() {
    const payload = this.getNormalizedPayload();

    return [
      // 1. Unified Clean Normalized Payload
      {
        type: 'mavlink_telemetry',
        timestamp: payload.timestamp,
        data: payload
      },
      // 2. React Tactical HUD Telemetry Message
      {
        type: 'telemetry',
        data: {
          droneId: payload.droneId,
          timestamp: payload.timestamp,
          source: payload.source,
          locationSource: 'ARDUPILOT_SITL',
          flightMode: payload.system.flightMode,
          connectionState: payload.connected ? 'CONNECTED' : 'WAITING_FOR_SITL',
          isOffline: !payload.connected,
          battery: payload.battery.remainingPercent,
          voltage: payload.battery.voltageVolts,
          currentDraw: payload.battery.currentAmperes,
          altitude: `${payload.gps.altitudeRel}m`,
          altitudeM: payload.gps.altitudeRel,
          speed: `${payload.gps.groundSpeedMs} m/s`,
          speedMs: payload.gps.groundSpeedMs,
          heading: payload.gps.headingDeg,
          pitch: payload.attitude.pitchDeg,
          roll: payload.attitude.rollDeg,
          yaw: payload.attitude.yawDeg,
          latitude: payload.gps.latitude,
          longitude: payload.gps.longitude,
          lat: payload.gps.latitude,
          lng: payload.gps.longitude,
          coordinates: `${payload.gps.latitude}° N, ${payload.gps.longitude}° E`
        }
      },
      // 3. React Tactical HUD Authoritative Location Message
      {
        type: 'location',
        data: {
          latitude: payload.gps.latitude,
          longitude: payload.gps.longitude,
          altitude: payload.gps.altitudeRel,
          speed: payload.gps.groundSpeedMs,
          heading: payload.gps.headingDeg,
          source: 'ARDUPILOT_SITL'
        }
      }
    ];
  }
}
