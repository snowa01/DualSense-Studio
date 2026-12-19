import { EventEmitter } from 'events';
import HID from 'node-hid';
import { BtBridgeSourceInfo, VIRTUAL_USB_SERIAL } from './btWiredBridge';
import {
  BatteryState,
  ButtonStates,
  ConnectionType,
  ControllerDeviceInfo,
  ControllerInputState,
  ControllerProfile,
  CurveType,
  HapticsConfig,
  StickTuningConfig,
  TouchPointState,
  TriggerEffectConfig,
} from './types';
import { dualsenseCrc32, PS_OUTPUT_CRC32_SEED } from './crc32';
import { encodeTriggerEffect } from './triggerEffects';

const SONY_VID = 0x054c;
const DUALSENSE_PID = 0x0ce6;
const DUALSENSE_EDGE_PID = 0x0df2;
const DS_ACC_RES_PER_G = 8192;

// Fixed-size O(1) ring buffer for 1000Hz+ polling rate & jitter stats (zero GC/shift overhead)
const RING_CAP = 1280;

interface ImuCalibration {
  gyroBias: [number, number, number];
  gyroScale: [number, number, number];
  accelBias: [number, number, number];
  accelScale: [number, number, number];
}

interface PollingMetrics {
  pollingRateHz: number;
  avgIntervalMs: number;
  minIntervalMs: number;
  maxIntervalMs: number;
  jitterMs: number;
}

interface ManagedController {
  info: ControllerDeviceInfo;
  device: HID.HID;
  btSeq: number;
  calibration: ImuCalibration;
  lastState: ControllerInputState | null;
  tsRing: Float64Array;
  tsHead: number;
  tsCount: number;
  lastMetricsAt: number;
  metrics: PollingMetrics;
  lastPacketAt: number;
  lastEmitAt: number;
  lastTouchEmitAt: number;
  lastActivityAt: number;
  rumbleOverride: { left: number; right: number; until: number } | null;
  locateUntil: number;
  rumblePattern: { type: 'none' | 'pulse' | 'heartbeat' | 'engine' | 'wave'; until: number };
  lastRumbleActive: boolean;
  dirtyHardware: boolean;
  lastMuteBtnDown: boolean;
  lastMutePressAt: number;
  featureReports: Map<number, Buffer>;
}

function defaultCalibration(): ImuCalibration {
  return {
    gyroBias: [0, 0, 0],
    gyroScale: [1 / 16, 1 / 16, 1 / 16],
    accelBias: [0, 0, 0],
    accelScale: [1 / DS_ACC_RES_PER_G, 1 / DS_ACC_RES_PER_G, 1 / DS_ACC_RES_PER_G],
  };
}

function parseCalibrationReport(buf: Buffer): ImuCalibration {
  if (buf.length < 37) return defaultCalibration();
  try {
    const gyroPitchBias = buf.readInt16LE(1);
    const gyroYawBias = buf.readInt16LE(3);
    const gyroRollBias = buf.readInt16LE(5);
    const gyroPitchPlus = buf.readInt16LE(7);
    const gyroPitchMinus = buf.readInt16LE(9);
    const gyroYawPlus = buf.readInt16LE(11);
    const gyroYawMinus = buf.readInt16LE(13);
    const gyroRollPlus = buf.readInt16LE(15);
    const gyroRollMinus = buf.readInt16LE(17);
    const gyroSpeedPlus = buf.readInt16LE(19);
    const gyroSpeedMinus = buf.readInt16LE(21);

    const accXPlus = buf.readInt16LE(23);
    const accXMinus = buf.readInt16LE(25);
    const accYPlus = buf.readInt16LE(27);
    const accYMinus = buf.readInt16LE(29);
    const accZPlus = buf.readInt16LE(31);
    const accZMinus = buf.readInt16LE(33);

    const speed2x = gyroSpeedPlus + gyroSpeedMinus;
    const calcGyroScale = (plus: number, minus: number): number => {
      const denom = plus - minus;
      if (!denom || !speed2x) return 1 / 16;
      return speed2x / denom;
    };

    const calcAccAxis = (plus: number, minus: number): { bias: number; scale: number } => {
      const range2g = plus - minus;
      if (!range2g) return { bias: 0, scale: 1 / DS_ACC_RES_PER_G };
      const bias = plus - range2g / 2;
      return { bias, scale: 2 / range2g };
    };

    const ax = calcAccAxis(accXPlus, accXMinus);
    const ay = calcAccAxis(accYPlus, accYMinus);
    const az = calcAccAxis(accZPlus, accZMinus);

    return {
      gyroBias: [gyroPitchBias, gyroYawBias, gyroRollBias],
      gyroScale: [
        calcGyroScale(gyroPitchPlus, gyroPitchMinus),
        calcGyroScale(gyroYawPlus, gyroYawMinus),
        calcGyroScale(gyroRollPlus, gyroRollMinus),
      ],
      accelBias: [ax.bias, ay.bias, az.bias],
      accelScale: [ax.scale, ay.scale, az.scale],
    };
  } catch {
    return defaultCalibration();
  }
}

function applyStickCurve(
  rawX: number,
  rawY: number,
  innerPct: number,
  outerPct: number,
  curve: CurveType
): [number, number] {
  const nx = (rawX - 127.5) / 127.5;
  const ny = (rawY - 127.5) / 127.5;
  const mag = Math.hypot(nx, ny);
  const inner = Math.max(0, Math.min(0.45, innerPct / 100));
  const outer = Math.max(inner + 0.1, Math.min(1, outerPct / 100));
  if (mag <= inner) return [0, 0];
  let norm = Math.min(1, (mag - inner) / (outer - inner));
  if (curve === 'precise') {
    norm = Math.pow(norm, 1.8);
  } else if (curve === 'aggressive') {
    norm = Math.pow(norm, 0.65);
  } else if (curve === 'sCurve') {
    norm = norm * norm * (3 - 2 * norm);
  }
  const scale = norm / mag;
  return [
    Math.max(-1, Math.min(1, nx * scale)),
    Math.max(-1, Math.min(1, ny * scale)),
  ];
}

function isBluetoothPath(dev: HID.Device): boolean {
  const path = dev.path || '';
  return dev.interface === -1 || /00001124|bthenum|vid&0002054c/i.test(path);
}

function makeDeviceId(dev: HID.Device, conn: ConnectionType): string {
  const raw = dev.path || `${dev.vendorId}-${dev.productId}-${conn}`;
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  return `${conn}-${(hash >>> 0).toString(16)}`;
}

function roundTo(v: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(v * f) / f;
}

export class DualSenseManager extends EventEmitter {
  private controllers = new Map<string, ManagedController>();
  private selectedDeviceId: string | null = null;
  private activeProfile: ControllerProfile | null = null;
  private autoApplyOnConnect = true;
  private scanTimer: NodeJS.Timeout | null = null;
  private effectTimer: NodeJS.Timeout | null = null;
  private startTime = Date.now();
  private initialScanDone = false;
  private destroyed = false;
  private btRawListener: ((deviceId: string, data: Buffer) => void) | null = null;

  public setBluetoothRawListener(cb: ((deviceId: string, data: Buffer) => void) | null): void {
    this.btRawListener = cb;
  }

  public getPureBluetoothBridgeSource(): (BtBridgeSourceInfo & { id: string }) | null {
    for (const ctrl of this.controllers.values()) {
      if (ctrl.info.connection !== 'bluetooth') continue;
      // Do not spawn a virtual USB bridge if the exact same physical controller is already plugged in via USB!
      const hasUsbPeer =
        ctrl.info.macAddress &&
        ctrl.info.macAddress !== '未知' &&
        Array.from(this.controllers.values()).some(
          (o) => o.info.connection === 'usb' && o.info.macAddress === ctrl.info.macAddress
        );
      if (hasUsbPeer) continue;
      return {
        id: ctrl.info.id,
        isEdge: ctrl.info.isEdge,
        hidPath: ctrl.info.path,
        featureReports: ctrl.featureReports,
      };
    }
    return null;
  }

  public sendRawCommonToBluetooth(common: Uint8Array): void {
    for (const ctrl of this.controllers.values()) {
      if (ctrl.info.connection === 'bluetooth') {
        this.writeCommonReport(ctrl, common);
        return;
      }
    }
  }

  public start(initialProfile: ControllerProfile, autoApply = true): void {
    this.activeProfile = initialProfile;
    this.autoApplyOnConnect = autoApply;
    this.scanDevices();
    this.initialScanDone = true;
    this.scanTimer = setInterval(() => this.scanDevices(), 1500);
    this.effectTimer = setInterval(() => this.tickEffects(), 33);
  }

  public stop(): void {
    this.destroyed = true;
    if (this.scanTimer) clearInterval(this.scanTimer);
    if (this.effectTimer) clearInterval(this.effectTimer);
    for (const ctrl of this.controllers.values()) {
      this.safeResetAndClose(ctrl);
    }
    this.controllers.clear();
  }

  public setAutoApplyOnConnect(enabled: boolean): void {
    this.autoApplyOnConnect = enabled;
  }

  public getDevices(): ControllerDeviceInfo[] {
    const list = Array.from(this.controllers.values()).map((c) => ({ ...c.info }));
    for (const item of list) {
      if (item.macAddress && item.macAddress !== '未知') {
        item.sharedMacPeerIds = list
          .filter((o) => o.id !== item.id && o.macAddress === item.macAddress)
          .map((o) => o.id);
      } else {
        item.sharedMacPeerIds = [];
      }
    }
    list.sort((a, b) => {
      if (a.connection !== b.connection) return a.connection === 'usb' ? -1 : 1;
      return a.id.localeCompare(b.id);
    });
    return list;
  }

  public getSelectedDeviceId(): string | null {
    return this.selectedDeviceId;
  }

  public selectDevice(deviceId: string | null): void {
    if (deviceId && this.controllers.has(deviceId)) {
      this.selectedDeviceId = deviceId;
      this.applyProfileToSelected();
    } else if (!deviceId) {
      this.selectedDeviceId = null;
    }
    this.emit('devicesChanged', this.getDevices(), this.selectedDeviceId);
  }

  public setProfile(profile: ControllerProfile): void {
    this.activeProfile = profile;
    this.applyProfileToSelected();
  }

  public applyProfileToSelected(): void {
    const ctrl = this.getSelectedController();
    if (!ctrl || !this.activeProfile) return;
    ctrl.dirtyHardware = true;
    this.sendOutputReport(ctrl, this.activeProfile, true);
    ctrl.dirtyHardware = false;
  }

  public testRumble(left: number, right: number, durationMs = 0): void {
    const ctrl = this.getSelectedController();
    if (!ctrl || !this.activeProfile) return;
    ctrl.rumblePattern = { type: 'none', until: 0 };
    if (durationMs > 0) {
      ctrl.rumbleOverride = {
        left: Math.max(0, Math.min(255, Math.round(left))),
        right: Math.max(0, Math.min(255, Math.round(right))),
        until: Date.now() + durationMs,
      };
    } else if (left === 0 && right === 0) {
      ctrl.rumbleOverride = null;
    } else {
      ctrl.rumbleOverride = {
        left: Math.max(0, Math.min(255, Math.round(left))),
        right: Math.max(0, Math.min(255, Math.round(right))),
        until: Date.now() + 60000,
      };
    }
    this.sendOutputReport(ctrl, this.activeProfile, false);
  }

  public playRumblePattern(
    type: 'none' | 'pulse' | 'heartbeat' | 'engine' | 'wave',
    durationMs = 3500
  ): void {
    const ctrl = this.getSelectedController();
    if (!ctrl) return;
    ctrl.rumbleOverride = null;
    ctrl.rumblePattern = {
      type,
      until: type === 'none' ? 0 : Date.now() + durationMs,
    };
    if (type === 'none' && this.activeProfile) {
      this.sendOutputReport(ctrl, this.activeProfile, false);
    }
  }

  public locateController(): void {
    const ctrl = this.getSelectedController();
    if (!ctrl) return;
    ctrl.locateUntil = Date.now() + 2400;
  }

  public resetTriggers(): void {
    const ctrl = this.getSelectedController();
    if (!ctrl || !this.activeProfile) return;
    const off: TriggerEffectConfig = {
      ...this.activeProfile.leftTrigger,
      mode: 'off',
    };
    const temp: ControllerProfile = {
      ...this.activeProfile,
      leftTrigger: off,
      rightTrigger: off,
    };
    this.sendOutputReport(ctrl, temp, true);
  }

  /**
   * Single-shot, zero-flicker control of ONLY the built-in orange Mic Mute LED.
   * valid_flag1 bit 0 (0x01) = MIC_MUTE_LED_CONTROL_ENABLE; common[8] = 0x00 (off) | 0x01 (solid orange).
   * Does NOT touch RGB lightbar, player LEDs, audio routing, or mic volume.
   */
  public setMuteLed(muted: boolean): void {
    const ctrl = this.getSelectedController();
    if (!ctrl) return;
    const common = new Uint8Array(47);
    common[1] = 0x01; // MIC_MUTE_LED_CONTROL_ENABLE ONLY
    common[8] = muted ? 0x01 : 0x00;
    this.writeCommonReport(ctrl, common);
  }

  public refreshDevices(): ControllerDeviceInfo[] {
    this.scanDevices();
    return this.getDevices();
  }

  public getBluetoothIdleController(): { id: string; macAddress: string; idleSeconds: number } | null {
    const now = Date.now();
    for (const ctrl of this.controllers.values()) {
      if (ctrl.info.connection === 'bluetooth' && ctrl.info.macAddress && ctrl.info.macAddress !== '未知') {
        const hasUsbPeer = Array.from(this.controllers.values()).some(
          (o) => o.info.connection === 'usb' && o.info.macAddress === ctrl.info.macAddress
        );
        if (!hasUsbPeer) {
          return {
            id: ctrl.info.id,
            macAddress: ctrl.info.macAddress,
            idleSeconds: Math.max(0, Math.floor((now - ctrl.lastActivityAt) / 1000)),
          };
        }
      }
    }
    return null;
  }

  private getSelectedController(): ManagedController | null {
    if (this.selectedDeviceId && this.controllers.has(this.selectedDeviceId)) {
      return this.controllers.get(this.selectedDeviceId)!;
    }
    const first = this.getDevices()[0];
    if (first && this.controllers.has(first.id)) {
      this.selectedDeviceId = first.id;
      return this.controllers.get(first.id)!;
    }
    return null;
  }

  private scanDevices(): void {
    if (this.destroyed) return;
    let hidList: HID.Device[] = [];
    try {
      hidList = HID.devices().filter(
        (d) =>
          d.vendorId === SONY_VID &&
          (d.productId === DUALSENSE_PID || d.productId === DUALSENSE_EDGE_PID) &&
          (d.usagePage === undefined || d.usagePage === 1) &&
          (d.usage === undefined || d.usage === 5) &&
          // Never open our own USB/IP virtual wired DualSense bridge (prevents loopback!)
          (d.serialNumber || '').toUpperCase() !== VIRTUAL_USB_SERIAL &&
          !/dsstudiovusb/i.test(d.path || '')
      );
    } catch {
      return;
    }

    const activePaths = new Set<string>();
    let changed = false;

    for (const devInfo of hidList) {
      if (!devInfo.path) continue;
      const conn: ConnectionType = isBluetoothPath(devInfo) ? 'bluetooth' : 'usb';
      const id = makeDeviceId(devInfo, conn);
      activePaths.add(id);

      if (this.controllers.has(id)) continue;

      try {
        const hid = new HID.HID(devInfo.path);
        const isEdge = devInfo.productId === DUALSENSE_EDGE_PID;

        let calibration = defaultCalibration();
        let macAddress = '未知';
        let firmwareVersion = '未知';
        let firmwareBuildDate = '未知';
        let hardwareVersion = '未知';
        let updateVersion = 0x0630;
        const featureReports = new Map<number, Buffer>();

        // Feature Report 0x05: IMU Calibration + Switches Bluetooth to Extended 0x31 Mode
        try {
          const f05 = Buffer.from(hid.getFeatureReport(0x05, 41));
          featureReports.set(0x05, f05);
          calibration = parseCalibrationReport(f05);
        } catch {
          // non-fatal
        }

        // Feature Report 0x09: MAC Address
        try {
          const f09 = Buffer.from(hid.getFeatureReport(0x09, 20));
          featureReports.set(0x09, f09);
          if (f09.length >= 7) {
            macAddress = Array.from(f09.subarray(1, 7))
              .reverse()
              .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
              .join(':');
          }
        } catch {
          if (devInfo.serialNumber && devInfo.serialNumber.length === 12) {
            macAddress =
              devInfo.serialNumber
                .toUpperCase()
                .match(/.{1,2}/g)
                ?.join(':') || '未知';
          }
        }

        // Feature Report 0x20: Firmware & Hardware Info
        try {
          const f20 = Buffer.from(hid.getFeatureReport(0x20, 64));
          featureReports.set(0x20, f20);
          if (f20.length >= 46) {
            const dateStr = f20.subarray(1, 12).toString('ascii').replace(/\0/g, '').trim();
            const timeStr = f20.subarray(12, 20).toString('ascii').replace(/\0/g, '').trim();
            firmwareBuildDate = `${dateStr} ${timeStr}`.trim() || '未知';
            const hwVer = f20.readUInt32LE(24);
            const fwVer = f20.readUInt32LE(28);
            updateVersion = f20.readUInt16LE(44);
            hardwareVersion = `0x${hwVer.toString(16).toUpperCase().padStart(4, '0')}`;
            firmwareVersion = `v${updateVersion.toString(16).toUpperCase().padStart(4, '0')} (0x${fwVer.toString(16).toUpperCase()})`;
          }
        } catch {
          // non-fatal
        }

        const info: ControllerDeviceInfo = {
          id,
          path: devInfo.path,
          productName: isEdge
            ? 'DualSense Edge Wireless Controller'
            : devInfo.product || 'DualSense Wireless Controller',
          isEdge,
          connection: conn,
          macAddress,
          firmwareVersion,
          firmwareBuildDate,
          hardwareVersion,
          updateVersion,
          connected: true,
          sharedMacPeerIds: [],
        };

        const managed: ManagedController = {
          info,
          device: hid,
          btSeq: 0,
          calibration,
          lastState: null,
          tsRing: new Float64Array(RING_CAP),
          tsHead: 0,
          tsCount: 0,
          lastMetricsAt: 0,
          metrics: { pollingRateHz: 0, avgIntervalMs: 0, minIntervalMs: 0, maxIntervalMs: 0, jitterMs: 0 },
          lastPacketAt: Date.now(),
          lastEmitAt: 0,
          lastTouchEmitAt: 0,
          lastActivityAt: Date.now(),
          rumbleOverride: null,
          locateUntil: 0,
          rumblePattern: { type: 'none', until: 0 },
          lastRumbleActive: false,
          dirtyHardware: true,
          lastMuteBtnDown: false,
          lastMutePressAt: 0,
          featureReports,
        };

        hid.on('data', (data: Buffer) => {
          this.handleInputPacket(managed, data);
        });

        hid.on('error', () => {
          this.removeController(id);
        });

        this.controllers.set(id, managed);
        changed = true;

        if (this.initialScanDone && conn === 'usb') {
          this.emit('usbHotplugged', info);
        }

        // Prefer USB over Bluetooth when same controller is connected on both
        if (
          !this.selectedDeviceId ||
          !this.controllers.has(this.selectedDeviceId) ||
          (conn === 'usb' &&
            this.controllers.get(this.selectedDeviceId)?.info.connection === 'bluetooth' &&
            this.controllers.get(this.selectedDeviceId)?.info.macAddress === macAddress)
        ) {
          this.selectedDeviceId = id;
        }

        if (this.autoApplyOnConnect && this.activeProfile && this.selectedDeviceId === id) {
          setTimeout(() => {
            if (this.controllers.has(id) && this.activeProfile) {
              this.sendOutputReport(managed, this.activeProfile, true);
              managed.dirtyHardware = false;
            }
          }, 120);
        }
      } catch {
        // Offline paired Bluetooth devices fail open; ignore cleanly
      }
    }

    for (const id of Array.from(this.controllers.keys())) {
      if (!activePaths.has(id)) {
        this.removeController(id);
        changed = true;
      }
    }

    if (changed) {
      if (this.selectedDeviceId && !this.controllers.has(this.selectedDeviceId)) {
        const next = this.getDevices()[0];
        this.selectedDeviceId = next ? next.id : null;
      }
      this.emit('devicesChanged', this.getDevices(), this.selectedDeviceId);
    }
  }

  private removeController(id: string): void {
    const ctrl = this.controllers.get(id);
    if (!ctrl) return;
    this.controllers.delete(id);
    try {
      ctrl.device.close();
    } catch {
      // ignore
    }
    if (this.selectedDeviceId === id) {
      const next = this.getDevices()[0];
      this.selectedDeviceId = next ? next.id : null;
    }
    this.emit('devicesChanged', this.getDevices(), this.selectedDeviceId);
  }

  private safeResetAndClose(ctrl: ManagedController): void {
    try {
      const common = new Uint8Array(47);
      common[0] = 0x01 | 0x02 | 0x04 | 0x08;
      common[2] = 0;
      common[3] = 0;
      common[10] = 0x05; // Right trigger Off
      common[21] = 0x05; // Left trigger Off
      this.writeCommonReport(ctrl, common);
    } catch {
      // ignore
    }
    try {
      ctrl.device.close();
    } catch {
      // ignore
    }
  }

  private recomputeMetrics(ctrl: ManagedController, now: number): void {
    const n = ctrl.tsCount;
    if (n < 12) return;

    // Walk backward from newest sample over last 1000ms window
    const newestIdx = (ctrl.tsHead - 1 + RING_CAP) % RING_CAP;
    const newest = ctrl.tsRing[newestIdx];
    let samples = 1;
    let oldest = newest;
    for (let k = 1; k < n; k++) {
      const idx = (newestIdx - k + RING_CAP) % RING_CAP;
      const t = ctrl.tsRing[idx];
      if (now - t > 1000) break;
      oldest = t;
      samples++;
    }

    const spanMs = newest - oldest;
    if (samples < 10 || spanMs <= 100) return;

    const intervals = samples - 1;
    const mean = spanMs / intervals;
    let minDt = Infinity;
    let maxDt = 0;
    let sumSq = 0;
    let prev = oldest;

    for (let k = samples - 2; k >= 0; k--) {
      const idx = (newestIdx - k + RING_CAP) % RING_CAP;
      const t = ctrl.tsRing[idx];
      const dt = t - prev;
      prev = t;
      if (dt < minDt) minDt = dt;
      if (dt > maxDt) maxDt = dt;
      const diff = dt - mean;
      sumSq += diff * diff;
    }

    ctrl.metrics = {
      pollingRateHz: Math.round((intervals * 1000) / spanMs),
      avgIntervalMs: roundTo(mean, 2),
      minIntervalMs: roundTo(minDt, 2),
      maxIntervalMs: roundTo(maxDt, 2),
      jitterMs: roundTo(Math.sqrt(sumSq / intervals), 3),
    };
  }

  private handleInputPacket(ctrl: ManagedController, data: Buffer): void {
    const now = performance.now();

    // O(1) ring buffer insert (zero allocations at 1000Hz!)
    ctrl.tsRing[ctrl.tsHead] = now;
    ctrl.tsHead = (ctrl.tsHead + 1) % RING_CAP;
    if (ctrl.tsCount < RING_CAP) ctrl.tsCount++;

    // Recompute polling Hz & jitter at 5Hz (every 200ms) instead of 1000Hz!
    if (now - ctrl.lastMetricsAt >= 200) {
      ctrl.lastMetricsAt = now;
      this.recomputeMetrics(ctrl, now);
    }

    const reportId = data[0];
    let payloadOffset = -1;
    let minimalBt = false;

    // Immediately forward raw Bluetooth HID packets to the virtual USB/IP wired bridge (0ms latency)
    if (ctrl.info.connection === 'bluetooth' && this.btRawListener) {
      this.btRawListener(ctrl.info.id, data);
    }

    if (ctrl.info.connection === 'usb' && reportId === 0x01 && data.length >= 64) {
      payloadOffset = 1;
    } else if (ctrl.info.connection === 'bluetooth' && reportId === 0x31 && data.length >= 78) {
      payloadOffset = 2;
    } else if (ctrl.info.connection === 'bluetooth' && reportId === 0x01 && data.length >= 10) {
      minimalBt = true;
    } else {
      return;
    }

    const lx = minimalBt ? data[1] : data[payloadOffset + 0];
    const ly = minimalBt ? data[2] : data[payloadOffset + 1];
    const rx = minimalBt ? data[3] : data[payloadOffset + 2];
    const ry = minimalBt ? data[4] : data[payloadOffset + 3];
    const l2 = minimalBt ? data[8] : data[payloadOffset + 4];
    const r2 = minimalBt ? data[9] : data[payloadOffset + 5];
    const b0 = minimalBt ? data[5] : data[payloadOffset + 7];
    const b1 = minimalBt ? data[6] : data[payloadOffset + 8];
    const b2 = minimalBt ? data[7] : data[payloadOffset + 9];

    // Fast raw activity detection for Bluetooth idle sleep (runs at full rate, zero allocations)
    const t0ActiveRaw = !minimalBt && (data[payloadOffset + 32] & 0x80) === 0;
    const t1ActiveRaw = !minimalBt && (data[payloadOffset + 36] & 0x80) === 0;
    const anyBtn = (b0 & 0x0f) !== 8 || (b0 & 0xf0) !== 0 || b1 !== 0 || (b2 & 0x07) !== 0;
    const stickDeflected =
      Math.abs(lx - 128) > 22 ||
      Math.abs(ly - 128) > 22 ||
      Math.abs(rx - 128) > 22 ||
      Math.abs(ry - 128) > 22;
    if (anyBtn || stickDeflected || l2 > 20 || r2 > 20 || t0ActiveRaw || t1ActiveRaw) {
      ctrl.lastActivityAt = Date.now();
    }

    // Rising-edge physical Mic Mute button detection at full HID rate (220ms debounce)
    if (ctrl.info.id === this.selectedDeviceId) {
      const muteDown = (b2 & 0x04) !== 0;
      if (muteDown && !ctrl.lastMuteBtnDown && now - ctrl.lastMutePressAt >= 220) {
        ctrl.lastMutePressAt = now;
        this.emit('muteButtonPressed', ctrl.info.id);
      }
      ctrl.lastMuteBtnDown = muteDown;
    }

    // Skip full object parsing for unselected controllers or between 8ms/16ms emit ticks!
    if (ctrl.info.id !== this.selectedDeviceId) return;
    const needTouchTick = now - ctrl.lastTouchEmitAt >= 8;
    const needUiTick = now - ctrl.lastEmitAt >= 16;
    if (!needTouchTick && !needUiTick) return;

    ctrl.lastPacketAt = Date.now();

    let gyroX = 0, gyroY = 0, gyroZ = 0;
    let accelX = 0, accelY = 0, accelZ = 0;
    let pitch = 0, roll = 0;
    let touch0: TouchPointState = { active: false, id: 0, x: 0, y: 0 };
    let touch1: TouchPointState = { active: false, id: 0, x: 0, y: 0 };
    let l2Status = 0, r2Status = 0;
    let batteryPercent = ctrl.lastState?.battery.percent ?? 0;
    let batteryState: BatteryState = ctrl.lastState?.battery.state ?? 'unknown';
    let headphonePlugged = false, micPlugged = false, micMuted = false;

    if (!minimalBt) {
      const o = payloadOffset;
      const rawGx = data.readInt16LE(o + 15);
      const rawGy = data.readInt16LE(o + 17);
      const rawGz = data.readInt16LE(o + 19);
      const rawAx = data.readInt16LE(o + 21);
      const rawAy = data.readInt16LE(o + 23);
      const rawAz = data.readInt16LE(o + 25);

      const cal = ctrl.calibration;
      gyroX = roundTo((rawGx - cal.gyroBias[0]) * cal.gyroScale[0], 1);
      gyroY = roundTo((rawGy - cal.gyroBias[1]) * cal.gyroScale[1], 1);
      gyroZ = roundTo((rawGz - cal.gyroBias[2]) * cal.gyroScale[2], 1);

      accelX = roundTo((rawAx - cal.accelBias[0]) * cal.accelScale[0], 3);
      accelY = roundTo((rawAy - cal.accelBias[1]) * cal.accelScale[1], 3);
      accelZ = roundTo((rawAz - cal.accelBias[2]) * cal.accelScale[2], 3);

      roll = roundTo(Math.atan2(accelX, Math.hypot(accelY, accelZ)) * (180 / Math.PI), 1);
      pitch = roundTo(Math.atan2(-accelZ, Math.hypot(accelX, accelY)) * (180 / Math.PI), 1);

      const parseTouch = (base: number): TouchPointState => {
        const contact = data[base];
        return {
          active: (contact & 0x80) === 0,
          id: contact & 0x7f,
          x: data[base + 1] | ((data[base + 2] & 0x0f) << 8),
          y: ((data[base + 2] & 0xf0) >> 4) | (data[base + 3] << 4),
        };
      };
      touch0 = parseTouch(o + 32);
      touch1 = parseTouch(o + 36);

      r2Status = data[o + 41] & 0x0f;
      l2Status = data[o + 42] & 0x0f;

      const status0 = data[o + 52];
      const status1 = data[o + 53];
      const capNibble = status0 & 0x0f;
      const chargeNibble = (status0 >> 4) & 0x0f;

      if (chargeNibble === 0x0) {
        batteryPercent = Math.min(capNibble * 10 + 5, 100);
        batteryState = 'discharging';
      } else if (chargeNibble === 0x1) {
        batteryPercent = Math.min(capNibble * 10 + 5, 100);
        batteryState = 'charging';
      } else if (chargeNibble === 0x2) {
        batteryPercent = 100;
        batteryState = 'full';
      } else if (chargeNibble === 0xa || chargeNibble === 0xb || chargeNibble === 0xf) {
        batteryPercent = 0;
        batteryState = 'error';
      } else {
        batteryPercent = Math.min(capNibble * 10 + 5, 100);
        batteryState = 'unknown';
      }

      headphonePlugged = (status1 & 0x01) !== 0;
      micPlugged = (status1 & 0x02) !== 0;
      micMuted = (status1 & 0x04) !== 0;
    }

    const hat = b0 & 0x0f;
    const buttons: ButtonStates = {
      dpadUp: hat === 0 || hat === 1 || hat === 7,
      dpadRight: hat === 1 || hat === 2 || hat === 3,
      dpadDown: hat === 3 || hat === 4 || hat === 5,
      dpadLeft: hat === 5 || hat === 6 || hat === 7,
      square: (b0 & 0x10) !== 0,
      cross: (b0 & 0x20) !== 0,
      circle: (b0 & 0x40) !== 0,
      triangle: (b0 & 0x80) !== 0,
      l1: (b1 & 0x01) !== 0,
      r1: (b1 & 0x02) !== 0,
      l2Digital: (b1 & 0x04) !== 0,
      r2Digital: (b1 & 0x08) !== 0,
      create: (b1 & 0x10) !== 0,
      options: (b1 & 0x20) !== 0,
      l3: (b1 & 0x40) !== 0,
      r3: (b1 & 0x80) !== 0,
      ps: (b2 & 0x01) !== 0,
      touchpad: (b2 & 0x02) !== 0,
      mute: (b2 & 0x04) !== 0,
      fn1: (b2 & 0x10) !== 0,
      fn2: (b2 & 0x20) !== 0,
      leftPaddle: (b2 & 0x40) !== 0,
      rightPaddle: (b2 & 0x80) !== 0,
    };

    const tuning: StickTuningConfig = this.activeProfile?.tuning ?? {
      leftInnerDeadzone: 5,
      leftOuterDeadzone: 98,
      leftCurve: 'linear',
      rightInnerDeadzone: 5,
      rightOuterDeadzone: 98,
      rightCurve: 'linear',
      l2Deadzone: 0,
      r2Deadzone: 0,
    };

    const [lxTuned, lyTuned] = applyStickCurve(
      lx,
      ly,
      tuning.leftInnerDeadzone,
      tuning.leftOuterDeadzone,
      tuning.leftCurve
    );
    const [rxTuned, ryTuned] = applyStickCurve(
      rx,
      ry,
      tuning.rightInnerDeadzone,
      tuning.rightOuterDeadzone,
      tuning.rightCurve
    );

    const state: ControllerInputState = {
      deviceId: ctrl.info.id,
      timestamp: ctrl.lastPacketAt,
      pollingRateHz: ctrl.metrics.pollingRateHz,
      avgIntervalMs: ctrl.metrics.avgIntervalMs,
      minIntervalMs: ctrl.metrics.minIntervalMs,
      maxIntervalMs: ctrl.metrics.maxIntervalMs,
      jitterMs: ctrl.metrics.jitterMs,
      sticks: {
        lx,
        ly,
        rx,
        ry,
        lxNorm: roundTo((lx - 127.5) / 127.5, 4),
        lyNorm: roundTo((ly - 127.5) / 127.5, 4),
        rxNorm: roundTo((rx - 127.5) / 127.5, 4),
        ryNorm: roundTo((ry - 127.5) / 127.5, 4),
        lxTuned: roundTo(lxTuned, 4),
        lyTuned: roundTo(lyTuned, 4),
        rxTuned: roundTo(rxTuned, 4),
        ryTuned: roundTo(ryTuned, 4),
      },
      triggers: {
        l2,
        r2,
        l2Norm: roundTo(l2 / 255, 4),
        r2Norm: roundTo(r2 / 255, 4),
        l2Status,
        r2Status,
      },
      buttons,
      touchpad: [touch0, touch1],
      imu: { gyroX, gyroY, gyroZ, accelX, accelY, accelZ, pitch, roll },
      battery: { percent: batteryPercent, state: batteryState },
      audio: { headphonePlugged, micPlugged, micMuted },
    };

    ctrl.lastState = state;

    if (needTouchTick) {
      ctrl.lastTouchEmitAt = now;
      this.emit('liveInput', state);
    }

    if (needUiTick) {
      ctrl.lastEmitAt = now;
      this.emit('inputState', state);
    }
  }

  private computeDynamicRumble(ctrl: ManagedController, haptics: HapticsConfig, nowMs: number): [number, number] {
    if (ctrl.locateUntil > nowMs) {
      const pulse = Math.floor((nowMs / 250) % 2) === 0;
      return pulse ? [170, 170] : [0, 0];
    }

    if (ctrl.rumbleOverride) {
      if (nowMs <= ctrl.rumbleOverride.until) {
        return [ctrl.rumbleOverride.left, ctrl.rumbleOverride.right];
      }
      ctrl.rumbleOverride = null;
    }

    if (ctrl.rumblePattern.type !== 'none') {
      if (nowMs > ctrl.rumblePattern.until) {
        ctrl.rumblePattern = { type: 'none', until: 0 };
        return [0, 0];
      }
      const t = (nowMs - this.startTime) / 1000;
      switch (ctrl.rumblePattern.type) {
        case 'pulse':
          return Math.floor(t * 4) % 2 === 0 ? [180, 180] : [0, 0];
        case 'heartbeat': {
          const phase = (t * 1.2) % 1;
          if (phase < 0.12) return [210, 90];
          if (phase > 0.2 && phase < 0.32) return [130, 160];
          return [0, 0];
        }
        case 'engine': {
          const rev = Math.round(90 + 130 * (0.5 + 0.5 * Math.sin(t * 3.5)));
          const buzz = Math.round(60 + 150 * (0.5 + 0.5 * Math.sin(t * 18)));
          return [rev, buzz];
        }
        case 'wave': {
          const l = Math.round(220 * (0.5 + 0.5 * Math.sin(t * 4)));
          const r = Math.round(220 * (0.5 + 0.5 * Math.cos(t * 4)));
          return [l, r];
        }
      }
    }

    return [
      Math.max(0, Math.min(255, Math.round(haptics.leftMotor))),
      Math.max(0, Math.min(255, Math.round(haptics.rightMotor))),
    ];
  }

  private tickEffects(): void {
    const ctrl = this.getSelectedController();
    if (!ctrl || !this.activeProfile) return;
    const now = Date.now();

    const hasActiveEffect =
      ctrl.locateUntil > now ||
      ctrl.rumblePattern.type !== 'none' ||
      ctrl.rumbleOverride !== null ||
      ctrl.lastRumbleActive ||
      ctrl.dirtyHardware;

    if (!hasActiveEffect) return;

    this.sendOutputReport(ctrl, this.activeProfile, ctrl.dirtyHardware);
    ctrl.dirtyHardware = false;
  }

  private sendOutputReport(
    ctrl: ManagedController,
    profile: ControllerProfile,
    includeTriggersAndAudio: boolean
  ): void {
    const now = Date.now();
    const common = new Uint8Array(47);
    let hasPayload = false;

    // 1. Rumble motors (guarantees clean final [0,0] stop packet whenever locate/pattern/override finishes!)
    const [motorLeft, motorRight] = this.computeDynamicRumble(ctrl, profile.haptics, now);
    const isNowRumbling = motorLeft > 0 || motorRight > 0;
    const needsStopPacket = !isNowRumbling && ctrl.lastRumbleActive;

    if (isNowRumbling || needsStopPacket) {
      common[0] |= 0x02; // HAPTICS_SELECT
      if (profile.haptics.useV2Rumble && ctrl.info.updateVersion >= 0x0224) {
        common[38] |= 0x04; // COMPATIBLE_VIBRATION2
      } else {
        common[0] |= 0x01; // COMPATIBLE_VIBRATION
      }
      common[2] = motorRight;
      common[3] = motorLeft;
      ctrl.lastRumbleActive = isNowRumbling;
      hasPayload = true;
    }

    // 2. Adaptive Triggers (L2 & R2)
    if (includeTriggersAndAudio) {
      common[0] |= 0x04 | 0x08;
      const rightCfg = profile.linkTriggers ? profile.leftTrigger : profile.rightTrigger;
      common.set(encodeTriggerEffect(rightCfg), 10);
      common.set(encodeTriggerEffect(profile.leftTrigger), 21);
      hasPayload = true;
    }

    // 3. Speaker / Headphone Volume & Speaker Preamp Gain ONLY
    // Never touch microphone volume, power_save_control, or LED/lightbar registers.
    if (includeTriggersAndAudio) {
      common[0] |= 0x10 | 0x20 | 0x80;
      common[4] = Math.round((profile.haptics.headphoneVolume / 100) * 0x7f);
      common[5] =
        profile.haptics.speakerVolume <= 0
          ? 0x00
          : Math.round(0x3d + (profile.haptics.speakerVolume / 100) * (0x64 - 0x3d));

      const hpPlugged = ctrl.lastState?.audio.headphonePlugged ?? false;
      const micKeepBit = ctrl.lastState?.audio.micPlugged ? 0x02 : 0x01;
      if (profile.haptics.audioOutput === 'speaker') {
        common[7] = 0x30 | micKeepBit;
      } else if (profile.haptics.audioOutput === 'headphone') {
        common[7] = 0x00 | micKeepBit;
      } else if (profile.haptics.audioOutput === 'both') {
        common[7] = 0x20 | micKeepBit;
      } else {
        common[7] = (hpPlugged ? 0x00 : 0x30) | micKeepBit;
      }

      const preampGain = Math.max(0, Math.min(7, Math.round(profile.haptics.speakerPreampGain ?? 4)));
      common[1] |= 0x80; // AUDIO_CONTROL2_ENABLE
      common[37] = preampGain & 0x07;
      hasPayload = true;
    }

    if (hasPayload) {
      this.writeCommonReport(ctrl, common);
    }
  }

  private writeCommonReport(ctrl: ManagedController, common: Uint8Array): void {
    try {
      if (ctrl.info.connection === 'usb') {
        const buf = new Uint8Array(48);
        buf[0] = 0x02;
        buf.set(common, 1);
        ctrl.device.write(Array.from(buf));
      } else {
        const buf = new Uint8Array(78);
        buf[0] = 0x31;
        buf[1] = (ctrl.btSeq << 4) & 0xf0;
        ctrl.btSeq = (ctrl.btSeq + 1) & 0x0f;
        buf[2] = 0x10;
        buf.set(common, 3);
        const crc = dualsenseCrc32(PS_OUTPUT_CRC32_SEED, buf, 74);
        buf[74] = crc & 0xff;
        buf[75] = (crc >>> 8) & 0xff;
        buf[76] = (crc >>> 16) & 0xff;
        buf[77] = (crc >>> 24) & 0xff;
        ctrl.device.write(Array.from(buf));
      }
    } catch {
      // Device may have been unplugged mid-write; scan loop will clean it up
    }
  }
}
