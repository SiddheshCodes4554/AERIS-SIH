/**
 * AERIS MAVLink SITL Integration Service
 * Connects to ArduPilot SITL via TCP or UDP, parses MAVLink v1/v2 packet streams,
 * and extracts GLOBAL_POSITION_INT, ATTITUDE, and SYS_STATUS telemetry.
 */

import net from 'net';
import dgram from 'dgram';
import { 
  MavLinkPacketSplitter, 
  MavLinkPacketParser, 
  MavLinkProtocolV2,
  minimal, 
  common, 
  ardupilotmega 
} from 'node-mavlink';

// Registry of MAVLink packet message classes
const REGISTRY = {
  ...minimal.REGISTRY,
  ...common.REGISTRY,
  ...ardupilotmega.REGISTRY
};

export class MavlinkSitlService {
  constructor(normalizer, options = {}) {
    this.normalizer = normalizer;
    this.protocolType = (options.protocol || process.env.MAVLINK_PROTOCOL || 'tcp').toLowerCase();
    this.host = options.host || process.env.SITL_HOST || '127.0.0.1';
    this.port = parseInt(options.port || process.env.SITL_PORT || (this.protocolType === 'udp' ? '14550' : '5760'), 10);
    this.enableFallback = options.enableFallback !== undefined 
      ? options.enableFallback 
      : (process.env.ENABLE_MOCK_FALLBACK !== 'false');

    this.isConnected = false;
    this.tcpSocket = null;
    this.udpSocket = null;
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
    this.mockFallbackTimer = null;
    this.mavProtocol = new MavLinkProtocolV2();
    this.seq = 0;

    // Set up parsing pipeline
    this.splitter = new MavLinkPacketSplitter();
    this.parser = new MavLinkPacketParser();
    this.splitter.pipe(this.parser);

    this._setupPacketHandler();
  }

  start() {
    console.log(`[MavlinkSitl] Initializing MAVLink connection via ${this.protocolType.toUpperCase()} to ${this.host}:${this.port}...`);
    
    if (this.protocolType === 'udp') {
      this._startUdp();
    } else {
      this._startTcp();
    }

    this._startHeartbeatLoop();

    if (this.enableFallback) {
      this._startMockFallbackWatcher();
    }
  }

  stop() {
    if (this.reconnectTimer) clearInterval(this.reconnectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.mockFallbackTimer) clearInterval(this.mockFallbackTimer);

    if (this.tcpSocket) {
      this.tcpSocket.destroy();
      this.tcpSocket = null;
    }
    if (this.udpSocket) {
      this.udpSocket.close();
      this.udpSocket = null;
    }
    this.isConnected = false;
    this.normalizer.setConnected(false);
  }

  // ==========================================
  // TCP CONNECTION MANAGEMENT
  // ==========================================

  _startTcp() {
    if (this.tcpSocket) {
      this.tcpSocket.destroy();
      this.tcpSocket = null;
    }

    const socket = new net.Socket();
    this.tcpSocket = socket;

    socket.connect(this.port, this.host, () => {
      console.log(`[MavlinkSitl] Connected successfully to ArduPilot SITL TCP at ${this.host}:${this.port}`);
      this.isConnected = true;
      this.normalizer.setConnected(true);
      this._requestDataStreams();
    });

    socket.on('data', (chunk) => {
      this.splitter.write(chunk);
    });

    socket.on('error', (err) => {
      if (this.isConnected) {
        console.warn(`[MavlinkSitl] TCP Socket error: ${err.message}`);
      }
    });

    socket.on('close', () => {
      if (this.isConnected) {
        console.warn(`[MavlinkSitl] Connection to ArduPilot SITL closed. Reconnecting in 3s...`);
      }
      this.isConnected = false;
      this.normalizer.setConnected(false);
      this._scheduleTcpReconnect();
    });
  }

  _scheduleTcpReconnect() {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isConnected) {
        this._startTcp();
      }
    }, 3000);
  }

  // ==========================================
  // UDP CONNECTION MANAGEMENT
  // ==========================================

  _startUdp() {
    this.udpSocket = dgram.createSocket('udp4');

    this.udpSocket.on('message', (msg, rinfo) => {
      if (!this.isConnected) {
        console.log(`[MavlinkSitl] Ingesting UDP MAVLink stream from ${rinfo.address}:${rinfo.port}`);
        this.isConnected = true;
        this.normalizer.setConnected(true);
      }
      this.splitter.write(msg);
    });

    this.udpSocket.on('error', (err) => {
      console.error(`[MavlinkSitl] UDP error:`, err);
    });

    // Bind to listen for SITL UDP broadcasts
    this.udpSocket.bind(this.port, () => {
      console.log(`[MavlinkSitl] Listening for ArduPilot SITL UDP packets on 0.0.0.0:${this.port}`);
    });
  }

  // ==========================================
  // MAVLINK PACKET HANDLER
  // ==========================================

  _setupPacketHandler() {
    this.parser.on('data', (packet) => {
      const msgId = packet.header.msgid;
      const clazz = REGISTRY[msgId];

      if (!clazz) return;

      try {
        const data = packet.protocol.data(packet.payload, clazz);

        switch (msgId) {
          // GLOBAL_POSITION_INT (ID: 33)
          case common.GlobalPositionInt.MSG_ID:
            this.normalizer.updateGlobalPosition(data);
            break;

          // ATTITUDE (ID: 30)
          case common.Attitude.MSG_ID:
            this.normalizer.updateAttitude(data);
            break;

          // SYS_STATUS (ID: 1)
          case common.SysStatus.MSG_ID:
            this.normalizer.updateSysStatus(data);
            break;

          // HEARTBEAT (ID: 0)
          case minimal.Heartbeat.MSG_ID:
            this.normalizer.setConnected(true);
            break;

          default:
            break;
        }
      } catch (err) {
        // Silently ignore corrupted or mismatched packets
      }
    });
  }

  // ==========================================
  // GCS COMPANION HEARTBEAT & DATA REQUESTS
  // ==========================================

  _startHeartbeatLoop() {
    this.heartbeatTimer = setInterval(() => {
      try {
        const hb = new minimal.Heartbeat();
        hb.type = minimal.MavType.GCS || 6; // MAV_TYPE_GCS
        hb.autopilot = minimal.MavAutopilot.INVALID || 8;
        hb.baseMode = 0;
        hb.customMode = 0;
        hb.systemStatus = minimal.MavState.ACTIVE || 4;
        hb.mavlinkVersion = 3;

        const buffer = this.mavProtocol.serialize(hb, this.seq++);
        this.seq &= 255;

        if (this.protocolType === 'tcp' && this.tcpSocket && this.isConnected) {
          this.tcpSocket.write(buffer);
        } else if (this.protocolType === 'udp' && this.udpSocket) {
          this.udpSocket.send(buffer, this.port, this.host);
        }
      } catch (e) {
        // Ignore heartbeat transmission hiccups
      }
    }, 1000);
  }

  _requestDataStreams() {
    try {
      // Request all data streams at 4 Hz from SITL
      const req = new common.RequestDataStream();
      req.targetSystem = 1;
      req.targetComponent = 1;
      req.reqStreamId = 0; // ALL STREAMS
      req.reqMessageRate = 4; // 4 Hz
      req.startStop = 1; // START

      const buffer = this.mavProtocol.serialize(req, this.seq++);
      this.seq &= 255;

      if (this.tcpSocket && this.isConnected) {
        this.tcpSocket.write(buffer);
      }
    } catch (e) {
      console.warn('[MavlinkSitl] Could not send RequestDataStream:', e.message);
    }
  }

  // ==========================================
  // EMBEDDED MAVLINK FALLBACK GENERATOR
  // ==========================================

  /**
   * Generates valid encoded MAVLink binary packets into the parser pipeline
   * if no external SITL simulator is connected, allowing developers to test
   * MAVLink ingestion and UI updates immediately before booting full SITL.
   */
  _startMockFallbackWatcher() {
    let mockStep = 0;
    this.mockFallbackTimer = setInterval(() => {
      // Only generate fallback packets if live SITL has not sent data in > 3 seconds
      const now = Date.now();
      const isLiveReceiving = this.normalizer.lastPacketTime && (now - this.normalizer.lastPacketTime < 3000);

      if (!this.isConnected && !isLiveReceiving) {
        mockStep += 1;
        const t = mockStep * 0.1;

        // 1. Construct and encode GLOBAL_POSITION_INT (ID: 33)
        const pos = new common.GlobalPositionInt();
        pos.timeBootMs = (Date.now() % 1000000000) >>> 0;
        pos.lat = Math.round((30.4158 + 0.0003 * Math.sin(t * 0.2)) * 1e7);
        pos.lon = Math.round((79.3245 + 0.0003 * Math.cos(t * 0.2)) * 1e7);
        pos.alt = Math.round((1420 + 5 * Math.sin(t * 0.5)) * 1000);
        pos.relativeAlt = Math.round((45.5 + 2 * Math.sin(t * 0.5)) * 1000);
        pos.vx = Math.round(620 * Math.cos(t * 0.2));
        pos.vy = Math.round(620 * Math.sin(t * 0.2));
        pos.vz = -50;
        pos.hdg = Math.round(((t * 15) % 360) * 100);

        // 2. Construct and encode ATTITUDE (ID: 30)
        const att = new common.Attitude();
        att.timeBootMs = pos.timeBootMs;
        att.roll = 0.05 * Math.sin(t * 1.5);
        att.pitch = 0.03 * Math.cos(t * 1.2);
        att.yaw = ((t * 15 * Math.PI) / 180.0) % (2 * Math.PI);
        att.rollspeed = 0.01;
        att.pitchspeed = 0.01;
        att.yawspeed = 0.02;

        // 3. Construct and encode SYS_STATUS (ID: 1)
        const sys = new common.SysStatus();
        sys.voltageBattery = 22400 - (mockStep % 100) * 10; // ~22.4V
        sys.currentBattery = 1450; // ~14.5A
        sys.batteryRemaining = Math.max(20, 88 - Math.floor(mockStep / 200));

        // Serialize and pipe real MAVLink v2 binary bytes through the exact same parser
        const posBuf = this.mavProtocol.serialize(pos, this.seq++);
        this.seq &= 255;
        const attBuf = this.mavProtocol.serialize(att, this.seq++);
        this.seq &= 255;
        const sysBuf = this.mavProtocol.serialize(sys, this.seq++);
        this.seq &= 255;

        this.splitter.write(Buffer.concat([posBuf, attBuf, sysBuf]));
      }
    }, 250); // 4 Hz
  }
}
