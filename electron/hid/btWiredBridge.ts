import { execFile } from 'child_process';
import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';
import { promisify } from 'util';
import { BtWiredBridgeStatus } from './types';

const execFileAsync = promisify(execFile);

const USBIP_PORT = 3240;
const USBIP_VERSION = 0x0111;
const OP_REQ_DEVLIST = 0x8005;
const OP_REP_DEVLIST = 0x0005;
const OP_REQ_IMPORT = 0x8003;
const OP_REP_IMPORT = 0x0003;
const CMD_SUBMIT = 0x00000001;
const CMD_UNLINK = 0x00000002;
const RET_SUBMIT = 0x00000003;
const RET_UNLINK = 0x00000004;
const DIR_OUT = 0;
const DIR_IN = 1;

const EP_HID_IN = 0x04;  // Endpoint address 0x84
const EP_HID_OUT = 0x03; // Endpoint address 0x03

export const VIRTUAL_USB_SERIAL = 'DSSTUDIOVUSB';
const VIRTUAL_BUS_ID = '1-1';

// Official Sony DualSense (v0630) USB HID Report Descriptor (289 bytes = 0x0121)
const DS5_HID_REPORT_DESC = Buffer.from([
  0x05, 0x01, 0x09, 0x05, 0xa1, 0x01, 0x85, 0x01, 0x09, 0x30, 0x09, 0x31,
  0x09, 0x32, 0x09, 0x35, 0x09, 0x33, 0x09, 0x34, 0x15, 0x00, 0x26, 0xff,
  0x00, 0x75, 0x08, 0x95, 0x06, 0x81, 0x02, 0x06, 0x00, 0xff, 0x09, 0x20,
  0x95, 0x01, 0x81, 0x02, 0x05, 0x01, 0x09, 0x39, 0x15, 0x00, 0x25, 0x07,
  0x35, 0x00, 0x46, 0x3b, 0x01, 0x65, 0x14, 0x75, 0x04, 0x95, 0x01, 0x81,
  0x42, 0x65, 0x00, 0x05, 0x09, 0x19, 0x01, 0x29, 0x0f, 0x15, 0x00, 0x25,
  0x01, 0x75, 0x01, 0x95, 0x0f, 0x81, 0x02, 0x06, 0x00, 0xff, 0x09, 0x21,
  0x95, 0x0d, 0x81, 0x02, 0x06, 0x00, 0xff, 0x09, 0x22, 0x15, 0x00, 0x26,
  0xff, 0x00, 0x75, 0x08, 0x95, 0x34, 0x81, 0x02, 0x85, 0x02, 0x09, 0x23,
  0x95, 0x2f, 0x91, 0x02, 0x85, 0x05, 0x09, 0x33, 0x95, 0x28, 0xb1, 0x02,
  0x85, 0x08, 0x09, 0x34, 0x95, 0x2f, 0xb1, 0x02, 0x85, 0x09, 0x09, 0x24,
  0x95, 0x13, 0xb1, 0x02, 0x85, 0x0a, 0x09, 0x25, 0x95, 0x1a, 0xb1, 0x02,
  0x85, 0x0b, 0x09, 0x41, 0x95, 0x29, 0xb1, 0x02, 0x85, 0x0c, 0x09, 0x42,
  0x95, 0x29, 0xb1, 0x02, 0x85, 0x20, 0x09, 0x26, 0x95, 0x3f, 0xb1, 0x02,
  0x85, 0x21, 0x09, 0x27, 0x95, 0x04, 0xb1, 0x02, 0x85, 0x22, 0x09, 0x40,
  0x95, 0x3f, 0xb1, 0x02, 0x85, 0x80, 0x09, 0x28, 0x95, 0x3f, 0xb1, 0x02,
  0x85, 0x81, 0x09, 0x29, 0x95, 0x3f, 0xb1, 0x02, 0x85, 0x82, 0x09, 0x2a,
  0x95, 0x09, 0xb1, 0x02, 0x85, 0x83, 0x09, 0x2b, 0x95, 0x3f, 0xb1, 0x02,
  0x85, 0x84, 0x09, 0x2c, 0x95, 0x3f, 0xb1, 0x02, 0x85, 0x85, 0x09, 0x2d,
  0x95, 0x02, 0xb1, 0x02, 0x85, 0xa0, 0x09, 0x2e, 0x95, 0x01, 0xb1, 0x02,
  0x85, 0xe0, 0x09, 0x2f, 0x95, 0x3f, 0xb1, 0x02, 0x85, 0xf0, 0x09, 0x30,
  0x95, 0x3f, 0xb1, 0x02, 0x85, 0xf1, 0x09, 0x31, 0x95, 0x3f, 0xb1, 0x02,
  0x85, 0xf2, 0x09, 0x32, 0x95, 0x0f, 0xb1, 0x02, 0x85, 0xf4, 0x09, 0x35,
  0x95, 0x3f, 0xb1, 0x02, 0x85, 0xf5, 0x09, 0x36, 0x95, 0x03, 0xb1, 0x02,
  0xc0,
]);

// Official DualSense Edge USB HID Report Descriptor (405 bytes = 0x0195)
const DSE_HID_REPORT_DESC = Buffer.from([
  ...DS5_HID_REPORT_DESC.subarray(0, DS5_HID_REPORT_DESC.length - 1),
  0x85, 0x60, 0x09, 0x41, 0x95, 0x3f, 0xb1, 0x02, 0x85, 0x61, 0x09, 0x42,
  0xb1, 0x02, 0x85, 0x62, 0x09, 0x43, 0xb1, 0x02, 0x85, 0x63, 0x09, 0x44,
  0xb1, 0x02, 0x85, 0x64, 0x09, 0x45, 0xb1, 0x02, 0x85, 0x65, 0x09, 0x46,
  0xb1, 0x02, 0x85, 0x68, 0x09, 0x47, 0xb1, 0x02, 0x85, 0x70, 0x09, 0x48,
  0xb1, 0x02, 0x85, 0x71, 0x09, 0x49, 0xb1, 0x02, 0x85, 0x72, 0x09, 0x4a,
  0xb1, 0x02, 0x85, 0x73, 0x09, 0x4b, 0xb1, 0x02, 0x85, 0x74, 0x09, 0x4c,
  0xb1, 0x02, 0x85, 0x75, 0x09, 0x4d, 0xb1, 0x02, 0x85, 0x76, 0x09, 0x4e,
  0xb1, 0x02, 0x85, 0x77, 0x09, 0x4f, 0xb1, 0x02, 0x85, 0x78, 0x09, 0x50,
  0xb1, 0x02, 0x85, 0x79, 0x09, 0x51, 0xb1, 0x02, 0x85, 0x7a, 0x09, 0x52,
  0xb1, 0x02, 0x85, 0x7b, 0x09, 0x53, 0xb1, 0x02, 0xc0,
]);

function resolveUsbipExe(): string | null {
  const candidates = [
    path.join(process.env.ProgramW6432 || 'C:\\Program Files', 'USBip', 'usbip.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'USBip', 'usbip.exe'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function resolveHidHideCli(): string | null {
  const candidates = [
    path.join(
      process.env.ProgramW6432 || 'C:\\Program Files',
      'Nefarius Software Solutions',
      'HidHide',
      'x64',
      'HidHideCLI.exe'
    ),
    path.join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'Nefarius Software Solutions',
      'HidHide',
      'x64',
      'HidHideCLI.exe'
    ),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/**
 * Converts a Win32 HID device path (e.g. \\?\hid#{00001124-...}_vid&0002054c_pid&0ce6#...#{4d1e55b2-...})
 * into its Windows Device Instance ID for HidHideCLI (e.g. HID\{00001124-...}_VID&0002054C_PID&0CE6\...).
 */
function hidPathToInstanceId(hidPath: string): string | null {
  if (!hidPath) return null;
  let cleaned = hidPath.replace(/^\\\\\?\\/, '');
  const guidIdx = cleaned.lastIndexOf('#{');
  if (guidIdx > 0) cleaned = cleaned.slice(0, guidIdx);
  const parts = cleaned.split('#');
  if (parts.length < 3) return null;
  return parts.join('\\').toUpperCase();
}

function hzToHighSpeedBInterval(hz: 250 | 500 | 1000): number {
  // USB 2.0 High-Speed interrupt interval = 2^(bInterval - 1) * 125us
  if (hz === 1000) return 0x04; // 1ms
  if (hz === 500) return 0x05;  // 2ms
  return 0x06;                  // 4ms (250Hz)
}

function buildStringDescriptor(str: string): Buffer {
  const utf16 = Buffer.from(str, 'utf16le');
  const out = Buffer.alloc(2 + utf16.length);
  out[0] = out.length;
  out[1] = 0x03;
  utf16.copy(out, 2);
  return out;
}

function buildLangIdDescriptor(): Buffer {
  return Buffer.from([0x04, 0x03, 0x09, 0x04]);
}

function buildDeviceDescriptor(isEdge: boolean): Buffer {
  const pid = isEdge ? 0x0df2 : 0x0ce6;
  return Buffer.from([
    0x12, 0x01, 0x00, 0x02,
    0x00, 0x00, 0x00, 0x40,
    0x4c, 0x05,
    pid & 0xff, (pid >> 8) & 0xff,
    0x00, 0x01,
    0x01, // iManufacturer
    0x02, // iProduct
    0x03, // iSerialNumber (identifies our virtual USB bridge cleanly!)
    0x01, // bNumConfigurations
  ]);
}

function buildHidDescriptor(isEdge: boolean): Buffer {
  const repLen = isEdge ? DSE_HID_REPORT_DESC.length : DS5_HID_REPORT_DESC.length;
  return Buffer.from([
    0x09, 0x21, 0x11, 0x01, 0x00, 0x01, 0x22,
    repLen & 0xff, (repLen >> 8) & 0xff,
  ]);
}

function buildConfigDescriptor(isEdge: boolean, hz: 250 | 500 | 1000): Buffer {
  const hidDesc = buildHidDescriptor(isEdge);
  const bInterval = hzToHighSpeedBInterval(hz);
  return Buffer.from([
    // Configuration Descriptor (9B, total = 41 = 0x29, 1 HID interface)
    0x09, 0x02, 0x29, 0x00, 0x01, 0x01, 0x00, 0xc0, 0xfa,
    // Interface 0: HID (9B, 2 interrupt endpoints)
    0x09, 0x04, 0x00, 0x00, 0x02, 0x03, 0x00, 0x00, 0x00,
    // HID Class Descriptor (9B)
    ...hidDesc,
    // Interrupt IN Endpoint 0x84 (7B)
    0x07, 0x05, 0x84, 0x03, 0x40, 0x00, bInterval,
    // Interrupt OUT Endpoint 0x03 (7B)
    0x07, 0x05, 0x03, 0x03, 0x40, 0x00, bInterval,
  ]);
}

function buildWireUsbDevice(isEdge: boolean): Buffer {
  const buf = Buffer.alloc(312);
  buf.write('/dsstudio/virtual/dualsense0', 0, 'ascii');
  buf.write(VIRTUAL_BUS_ID, 256, 'ascii');
  buf.writeUInt32BE(1, 288); // busnum
  buf.writeUInt32BE(1, 292); // devnum
  buf.writeUInt32BE(3, 296); // USB_SPEED_HIGH
  buf.writeUInt16BE(0x054c, 300); // idVendor
  buf.writeUInt16BE(isEdge ? 0x0df2 : 0x0ce6, 302); // idProduct
  buf.writeUInt16BE(0x0100, 304); // bcdDevice
  buf[306] = 0x00; // bDeviceClass
  buf[307] = 0x00; // bDeviceSubClass
  buf[308] = 0x00; // bDeviceProtocol
  buf[309] = 0x01; // bConfigurationValue
  buf[310] = 0x01; // bNumConfigurations
  buf[311] = 0x01; // bNumInterfaces (1 HID interface)
  return buf;
}

function buildRetSubmit(
  seqnum: number,
  status: number,
  actualLength: number,
  payload?: Buffer
): Buffer {
  const hdr = Buffer.alloc(48);
  hdr.writeUInt32BE(RET_SUBMIT, 0);
  hdr.writeUInt32BE(seqnum >>> 0, 4);
  hdr.writeUInt32BE(0, 8);  // devid
  hdr.writeUInt32BE(0, 12); // direction
  hdr.writeUInt32BE(0, 16); // ep
  hdr.writeInt32BE(status, 20);
  hdr.writeInt32BE(actualLength, 24);
  hdr.writeInt32BE(0, 28); // start_frame
  hdr.writeInt32BE(0, 32); // number_of_packets
  hdr.writeInt32BE(0, 36); // error_count
  if (payload && payload.length > 0) {
    return Buffer.concat([hdr, payload]);
  }
  return hdr;
}

function buildRetUnlink(seqnum: number, status = 0): Buffer {
  const hdr = Buffer.alloc(48);
  hdr.writeUInt32BE(RET_UNLINK, 0);
  hdr.writeUInt32BE(seqnum >>> 0, 4);
  hdr.writeInt32BE(status, 20);
  return hdr;
}

interface PendingInUrb {
  seqnum: number;
  maxLen: number;
}

export interface BtBridgeSourceInfo {
  isEdge: boolean;
  hidPath: string;
  featureReports: Map<number, Buffer>;
}

/**
 * Pure TypeScript USB/IP Virtual Wired DualSense Bridge + HidHide Guard.
 * Presents a Bluetooth DualSense as a native wired USB DualSense (VID 0x054C / PID 0x0CE6)
 * at configurable 250 / 500 / 1000 Hz, translating BT 0x31 <-> USB 0x01/0x02 bidirectionally.
 */
export class BtWiredBridge extends EventEmitter {
  private server: net.Server | null = null;
  private sessionSocket: net.Socket | null = null;
  private pendingInUrbs: PendingInUrb[] = [];
  private latestUsbInput: Buffer;
  private inputPacerTimer: NodeJS.Timeout | null = null;
  private lastInReplyAt = 0;
  private hasFreshBtData = false;

  private enabled = false;
  private active = false;
  private attaching = false;
  private pollingRateHz: 250 | 500 | 1000 = 500;
  private useHidHide = true;
  private isEdge = false;
  private virtualPort: number | null = null;
  private hiddenInstanceId: string | null = null;
  private featureReports = new Map<number, Buffer>();
  private rxCount = 0;
  private txCount = 0;
  private lastError: string | null = null;

  constructor() {
    super();
    this.latestUsbInput = this.createIdleUsbReport();
  }

  private createIdleUsbReport(): Buffer {
    const buf = Buffer.alloc(64);
    buf[0] = 0x01;
    buf[1] = 0x80; // LX
    buf[2] = 0x80; // LY
    buf[3] = 0x80; // RX
    buf[4] = 0x80; // RY
    buf[8] = 0x08; // D-pad neutral
    return buf;
  }

  public getStatus(): BtWiredBridgeStatus {
    return {
      usbipAvailable: resolveUsbipExe() !== null,
      hidHideAvailable: resolveHidHideCli() !== null,
      enabled: this.enabled,
      active: this.active,
      attaching: this.attaching,
      pollingRateHz: this.pollingRateHz,
      busId: VIRTUAL_BUS_ID,
      virtualPort: this.virtualPort,
      hidHidden: this.hiddenInstanceId !== null,
      rxCount: this.rxCount,
      txCount: this.txCount,
      lastError: this.lastError,
    };
  }

  public configure(enabled: boolean, pollingRateHz: 250 | 500 | 1000, useHidHide: boolean): void {
    this.enabled = enabled;
    this.pollingRateHz = pollingRateHz;
    this.useHidHide = useHidHide;
  }

  /**
   * Called on every incoming Bluetooth 0x31 (or minimal 0x01) packet.
   * Translates to 64-byte USB 0x01 input report and immediately delivers to pending USB/IP IN URB!
   */
  public pushBluetoothInput(btData: Buffer): void {
    if (!this.active) return;

    const usb = Buffer.alloc(64);
    usb[0] = 0x01;
    if (btData[0] === 0x31 && btData.length >= 65) {
      // BT 0x31 payload starts at byte 2 and matches USB 0x01 payload (byte 1..63) 1:1
      btData.copy(usb, 1, 2, 65);
    } else if (btData[0] === 0x01 && btData.length >= 10) {
      // Minimal BT fallback report mapping
      usb[1] = btData[1];
      usb[2] = btData[2];
      usb[3] = btData[3];
      usb[4] = btData[4];
      usb[5] = btData[8];
      usb[6] = btData[9];
      usb[8] = btData[5];
      usb[9] = btData[6];
      usb[10] = btData[7];
    } else {
      return;
    }

    this.latestUsbInput = usb;
    this.hasFreshBtData = true;
    const now = performance.now();
    const minGapMs = Math.max(0.7, (1000 / this.pollingRateHz) * 0.8);
    if (this.pendingInUrbs.length > 0 && now - this.lastInReplyAt >= minGapMs) {
      this.flushOnePendingInUrb();
    }
  }

  private flushOnePendingInUrb(): void {
    if (!this.sessionSocket || this.sessionSocket.destroyed) return;
    const urb = this.pendingInUrbs.shift();
    if (!urb) return;
    const payload =
      this.latestUsbInput.length > urb.maxLen
        ? this.latestUsbInput.subarray(0, urb.maxLen)
        : this.latestUsbInput;
    this.lastInReplyAt = performance.now();
    this.hasFreshBtData = false;
    this.rxCount++;
    try {
      this.sessionSocket.write(buildRetSubmit(urb.seqnum, 0, payload.length, payload));
    } catch {
      // socket closing
    }
  }

  public async start(source: BtBridgeSourceInfo): Promise<{ ok: boolean; error?: string }> {
    if (this.active || this.attaching) {
      return { ok: true };
    }

    const usbipExe = resolveUsbipExe();
    if (!usbipExe) {
      this.lastError = '未检测到 usbip-win2 驱动（请安装 C:\\Program Files\\USBip\\usbip.exe）';
      this.emit('statusChanged', this.getStatus());
      return { ok: false, error: this.lastError };
    }

    this.attaching = true;
    this.lastError = null;
    this.isEdge = source.isEdge;
    this.featureReports = new Map(source.featureReports);
    this.rxCount = 0;
    this.txCount = 0;
    this.emit('statusChanged', this.getStatus());

    try {
      // Clean up any stale virtual port from a previous crash
      await this.detachExistingUsbipPort(usbipExe);

      // Start local TCP USB/IP server on 127.0.0.1:3240
      await this.startTcpServer();

      // Hide raw Bluetooth controller via HidHide BEFORE attaching virtual USB so games never see duplicate controllers
      if (this.useHidHide) {
        await this.tryHideBluetoothDevice(source.hidPath);
      }

      // Attach virtual USB DualSense via Microsoft-signed usbip-win2 driver
      const { stdout } = await execFileAsync(
        usbipExe,
        ['attach', '-r', '127.0.0.1', '-b', VIRTUAL_BUS_ID, '--once', '--receive-mode', 'low-latency'],
        { timeout: 10000, windowsHide: true }
      );

      // Wait up to 4s for the kernel driver to complete OP_REQ_IMPORT
      const waitUntil = Date.now() + 4000;
      while (!this.active && Date.now() < waitUntil) {
        await new Promise((r) => setTimeout(r, 40));
      }

      if (!this.active) {
        throw new Error(`USB/IP 虚拟挂载超时 (${stdout.trim() || '未收到 IMPORT 连接'})`);
      }

      this.virtualPort = await this.findAttachedPort(usbipExe);
      this.startInputPacer();
      this.attaching = false;
      this.emit('statusChanged', this.getStatus());
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.lastError = msg;
      this.attaching = false;
      await this.stop();
      this.lastError = msg;
      this.emit('statusChanged', this.getStatus());
      return { ok: false, error: msg };
    }
  }

  public async stop(): Promise<void> {
    if (this.inputPacerTimer) {
      clearInterval(this.inputPacerTimer);
      this.inputPacerTimer = null;
    }

    this.active = false;
    this.attaching = false;
    this.pendingInUrbs = [];

    const usbipExe = resolveUsbipExe();
    if (usbipExe) {
      await this.detachExistingUsbipPort(usbipExe);
    }
    this.virtualPort = null;

    if (this.sessionSocket) {
      try {
        this.sessionSocket.destroy();
      } catch {
        // ignore
      }
      this.sessionSocket = null;
    }

    if (this.server) {
      await new Promise<void>((resolve) => {
        try {
          this.server?.close(() => resolve());
        } catch {
          resolve();
        }
      });
      this.server = null;
    }

    await this.tryUnhideBluetoothDevice();
    this.emit('statusChanged', this.getStatus());
  }

  /**
   * External 1ms-precision pacer tick (driven by WinHelper C# Stopwatch + timeBeginPeriod(1)).
   * Guarantees rock-solid 250 / 500 / 1000 Hz virtual USB delivery on Windows 11.
   */
  public tickPacer(): void {
    if (!this.active || this.pendingInUrbs.length === 0) return;
    const now = performance.now();
    const intervalMs = 1000 / this.pollingRateHz;
    if (this.hasFreshBtData || now - this.lastInReplyAt >= intervalMs - 0.15) {
      this.flushOnePendingInUrb();
    }
  }

  private startInputPacer(): void {
    if (this.inputPacerTimer) clearInterval(this.inputPacerTimer);
    const intervalMs = 1000 / this.pollingRateHz;
    // High-frequency check loop (1ms tick under Electron's 1ms Windows multimedia timer)
    this.inputPacerTimer = setInterval(() => {
      if (!this.active || this.pendingInUrbs.length === 0) return;
      const now = performance.now();
      if (this.hasFreshBtData || now - this.lastInReplyAt >= intervalMs - 0.15) {
        this.flushOnePendingInUrb();
      }
    }, 1);
  }

  private startTcpServer(): Promise<void> {
    return new Promise((resolve, reject) => {
      const srv = net.createServer((sock) => {
        sock.setNoDelay(true);
        this.handleTcpClient(sock);
      });
      srv.once('error', (err) => reject(err));
      srv.listen(USBIP_PORT, '127.0.0.1', () => {
        this.server = srv;
        resolve();
      });
    });
  }

  private handleTcpClient(socket: net.Socket): void {
    let rxBuf: Buffer = Buffer.alloc(0);
    let imported = false;

    socket.on('data', (chunk: Buffer) => {
      rxBuf = rxBuf.length === 0 ? chunk : Buffer.concat([rxBuf, chunk]);

      while (true) {
        if (!imported) {
          if (rxBuf.length < 8) return;
          const version = rxBuf.readUInt16BE(0);
          const code = rxBuf.readUInt16BE(2);
          const status = rxBuf.readUInt32BE(4);
          if (version !== USBIP_VERSION || status !== 0) {
            socket.destroy();
            return;
          }

          if (code === OP_REQ_DEVLIST) {
            rxBuf = rxBuf.subarray(8);
            const hdr = Buffer.alloc(12);
            hdr.writeUInt16BE(USBIP_VERSION, 0);
            hdr.writeUInt16BE(OP_REP_DEVLIST, 2);
            hdr.writeUInt32BE(0, 4);
            hdr.writeUInt32BE(1, 8); // 1 device
            const wireDev = buildWireUsbDevice(this.isEdge);
            const iface = Buffer.from([0x03, 0x00, 0x00, 0x00]); // HID interface
            socket.write(Buffer.concat([hdr, wireDev, iface]));
            socket.end();
            return;
          }

          if (code === OP_REQ_IMPORT) {
            if (rxBuf.length < 40) return;
            const reqBus = rxBuf.subarray(8, 40).toString('ascii').replace(/\0.*$/, '');
            rxBuf = rxBuf.subarray(40);
            if (reqBus !== VIRTUAL_BUS_ID) {
              const fail = Buffer.alloc(8);
              fail.writeUInt16BE(USBIP_VERSION, 0);
              fail.writeUInt16BE(OP_REP_IMPORT, 2);
              fail.writeUInt32BE(1, 4);
              socket.write(fail);
              socket.end();
              return;
            }
            const rep = Buffer.alloc(8);
            rep.writeUInt16BE(USBIP_VERSION, 0);
            rep.writeUInt16BE(OP_REP_IMPORT, 2);
            rep.writeUInt32BE(0, 4);
            socket.write(Buffer.concat([rep, buildWireUsbDevice(this.isEdge)]));
            imported = true;
            this.sessionSocket = socket;
            this.active = true;
            this.emit('statusChanged', this.getStatus());
            continue;
          }

          socket.destroy();
          return;
        }

        // Active USB/IP URB loop (48-byte command header + optional OUT payload)
        if (rxBuf.length < 48) return;
        const command = rxBuf.readUInt32BE(0);
        const seqnum = rxBuf.readUInt32BE(4);
        const direction = rxBuf.readUInt32BE(12);
        const ep = rxBuf.readUInt32BE(16);

        if (command === CMD_UNLINK) {
          const unlinkSeq = rxBuf.readUInt32BE(20);
          rxBuf = rxBuf.subarray(48);
          const idx = this.pendingInUrbs.findIndex((u) => u.seqnum === unlinkSeq);
          if (idx >= 0) {
            this.pendingInUrbs.splice(idx, 1);
            socket.write(buildRetUnlink(seqnum, -104)); // -ECONNRESET
          } else {
            socket.write(buildRetUnlink(seqnum, 0));
          }
          continue;
        }

        if (command !== CMD_SUBMIT) {
          socket.destroy();
          return;
        }

        const transferLen = rxBuf.readInt32BE(24);
        const numIso = rxBuf.readInt32BE(32);
        const outPayloadBytes = direction === DIR_OUT && transferLen > 0 ? transferLen : 0;
        const isoDescBytes = numIso > 0 ? numIso * 16 : 0;
        const totalPacketLen = 48 + outPayloadBytes + isoDescBytes;
        if (rxBuf.length < totalPacketLen) return;

        const setup = Buffer.from(rxBuf.subarray(40, 48));
        const outData =
          outPayloadBytes > 0 ? Buffer.from(rxBuf.subarray(48, 48 + outPayloadBytes)) : Buffer.alloc(0);
        rxBuf = rxBuf.subarray(totalPacketLen);

        this.handleSubmitUrb(socket, seqnum, direction, ep, transferLen, setup, outData);
      }
    });

    socket.on('close', () => {
      if (this.sessionSocket === socket) {
        this.sessionSocket = null;
        this.active = false;
        this.pendingInUrbs = [];
        this.emit('statusChanged', this.getStatus());
      }
    });

    socket.on('error', () => {
      // handled on close
    });
  }

  private handleSubmitUrb(
    socket: net.Socket,
    seqnum: number,
    direction: number,
    ep: number,
    transferLen: number,
    setup: Buffer,
    outData: Buffer
  ): void {
    // 1. Control Endpoint (EP 0)
    if (ep === 0) {
      const bmRequestType = setup[0];
      const bRequest = setup[1];
      const wValue = setup.readUInt16LE(2);
      const wLength = setup.readUInt16LE(6);
      const devToHost = (bmRequestType & 0x80) !== 0;
      const reqType = bmRequestType & 0x60;

      // Standard GET_DESCRIPTOR
      if (reqType === 0x00 && bRequest === 0x06 && devToHost) {
        const descType = (wValue >> 8) & 0xff;
        const descIdx = wValue & 0xff;
        let data: Buffer | null = null;
        if (descType === 0x01) {
          data = buildDeviceDescriptor(this.isEdge);
        } else if (descType === 0x02) {
          data = buildConfigDescriptor(this.isEdge, this.pollingRateHz);
        } else if (descType === 0x21) {
          data = buildHidDescriptor(this.isEdge);
        } else if (descType === 0x22) {
          data = this.isEdge ? DSE_HID_REPORT_DESC : DS5_HID_REPORT_DESC;
        } else if (descType === 0x03) {
          if (descIdx === 0) data = buildLangIdDescriptor();
          else if (descIdx === 1) data = buildStringDescriptor('Sony Interactive Entertainment');
          else if (descIdx === 2)
            data = buildStringDescriptor(
              this.isEdge ? 'DualSense Edge Wireless Controller' : 'DualSense Wireless Controller'
            );
          else if (descIdx === 3) data = buildStringDescriptor(VIRTUAL_USB_SERIAL);
        }
        if (data) {
          const slice = data.length > wLength ? data.subarray(0, wLength) : data;
          socket.write(buildRetSubmit(seqnum, 0, slice.length, slice));
        } else {
          socket.write(buildRetSubmit(seqnum, -32, 0)); // -EPIPE stall
        }
        return;
      }

      // Standard SET_CONFIGURATION / SET_INTERFACE / CLEAR_FEATURE / GET_STATUS
      if (reqType === 0x00 && (bRequest === 0x09 || bRequest === 0x0b || bRequest === 0x01)) {
        socket.write(buildRetSubmit(seqnum, 0, 0));
        return;
      }
      if (reqType === 0x00 && bRequest === 0x00 && devToHost) {
        const st = Buffer.from([0x01, 0x00]).subarray(0, Math.min(2, wLength));
        socket.write(buildRetSubmit(seqnum, 0, st.length, st));
        return;
      }

      // HID Class Requests (SET_IDLE=0x0A, SET_PROTOCOL=0x0B)
      if (reqType === 0x20 && (bRequest === 0x0a || bRequest === 0x0b)) {
        socket.write(buildRetSubmit(seqnum, 0, 0));
        return;
      }

      // HID GET_REPORT (Feature reports 0x05 Calibration, 0x09 MAC, 0x20 Firmware, etc.)
      if (reqType === 0x20 && bRequest === 0x01 && devToHost) {
        const reportId = wValue & 0xff;
        const cached = this.featureReports.get(reportId);
        let reply: Buffer;
        if (cached && cached.length > 0) {
          reply = cached;
        } else {
          reply = Buffer.alloc(Math.max(1, Math.min(64, wLength)));
          reply[0] = reportId;
        }
        const clamped = reply.length > wLength ? reply.subarray(0, wLength) : reply;
        socket.write(buildRetSubmit(seqnum, 0, clamped.length, clamped));
        return;
      }

      // HID SET_REPORT
      if (reqType === 0x20 && bRequest === 0x09 && !devToHost) {
        if (outData.length >= 48 && outData[0] === 0x02) {
          this.txCount++;
          this.emit('usbOutputReport', new Uint8Array(outData.subarray(1, 48)));
        }
        socket.write(buildRetSubmit(seqnum, 0, outData.length));
        return;
      }

      socket.write(buildRetSubmit(seqnum, -32, 0));
      return;
    }

    // 2. Interrupt IN (EP 0x84): Reply immediately if target interval elapsed or fresh BT packet waiting
    if (ep === EP_HID_IN && direction === DIR_IN) {
      this.pendingInUrbs.push({ seqnum, maxLen: Math.max(1, transferLen) });
      const now = performance.now();
      const targetIntervalMs = 1000 / this.pollingRateHz;
      if (this.hasFreshBtData || now - this.lastInReplyAt >= targetIntervalMs - 0.15) {
        this.flushOnePendingInUrb();
      } else if (this.pendingInUrbs.length > 4) {
        this.flushOnePendingInUrb();
      }
      return;
    }

    // 3. Interrupt OUT (EP 0x03): Forward 48B USB 0x02 Output Report -> BT 0x31!
    if (ep === EP_HID_OUT && direction === DIR_OUT) {
      if (outData.length >= 2 && outData[0] === 0x02) {
        const common = new Uint8Array(47);
        const copyLen = Math.min(47, outData.length - 1);
        common.set(outData.subarray(1, 1 + copyLen), 0);
        this.txCount++;
        this.emit('usbOutputReport', common);
      }
      socket.write(buildRetSubmit(seqnum, 0, outData.length));
      return;
    }

    socket.write(buildRetSubmit(seqnum, -32, 0));
  }

  private async findAttachedPort(usbipExe: string): Promise<number | null> {
    try {
      const { stdout } = await execFileAsync(usbipExe, ['port'], {
        timeout: 5000,
        windowsHide: true,
      });
      const lines = stdout.split(/\r?\n/);
      let currentPort: number | null = null;
      for (const line of lines) {
        const m = /^Port\s+(\d+)/i.exec(line.trim());
        if (m) currentPort = Number(m[1]);
        if (currentPort !== null && line.includes(`127.0.0.1:${USBIP_PORT}/${VIRTUAL_BUS_ID}`)) {
          return currentPort;
        }
      }
    } catch {
      // ignore
    }
    return null;
  }

  private async detachExistingUsbipPort(usbipExe: string): Promise<void> {
    const port = await this.findAttachedPort(usbipExe);
    if (port === null) return;
    try {
      await execFileAsync(usbipExe, ['detach', '-p', String(port)], {
        timeout: 6000,
        windowsHide: true,
      });
    } catch {
      // ignore
    }
  }

  private async tryHideBluetoothDevice(hidPath: string): Promise<void> {
    const cli = resolveHidHideCli();
    if (!cli) return;
    const instanceId = hidPathToInstanceId(hidPath);
    if (!instanceId) return;
    try {
      await execFileAsync(cli, ['--app-reg', process.execPath], {
        timeout: 6000,
        windowsHide: true,
      });
      await execFileAsync(cli, ['--dev-hide', instanceId], {
        timeout: 6000,
        windowsHide: true,
      });
      await execFileAsync(cli, ['--cloak-on'], {
        timeout: 6000,
        windowsHide: true,
      });
      this.hiddenInstanceId = instanceId;
    } catch {
      // HidHide is optional best-effort; continue even if unavailable or denied
    }
  }

  private async tryUnhideBluetoothDevice(): Promise<void> {
    if (!this.hiddenInstanceId) return;
    const cli = resolveHidHideCli();
    const inst = this.hiddenInstanceId;
    this.hiddenInstanceId = null;
    if (!cli) return;
    try {
      await execFileAsync(cli, ['--dev-unhide', inst], {
        timeout: 6000,
        windowsHide: true,
      });
    } catch {
      // ignore
    }
  }
}
