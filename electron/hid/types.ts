export type ConnectionType = 'usb' | 'bluetooth';

export type BatteryState = 'discharging' | 'charging' | 'full' | 'error' | 'unknown';

export interface ControllerDeviceInfo {
  id: string;
  path: string;
  productName: string;
  isEdge: boolean;
  connection: ConnectionType;
  macAddress: string;
  firmwareVersion: string;
  firmwareBuildDate: string;
  hardwareVersion: string;
  updateVersion: number;
  connected: boolean;
  sharedMacPeerIds: string[];
}

export interface TouchPointState {
  active: boolean;
  id: number;
  x: number; // 0..1919
  y: number; // 0..1079
}

export interface ButtonStates {
  dpadUp: boolean;
  dpadDown: boolean;
  dpadLeft: boolean;
  dpadRight: boolean;
  cross: boolean;
  circle: boolean;
  square: boolean;
  triangle: boolean;
  l1: boolean;
  r1: boolean;
  l2Digital: boolean;
  r2Digital: boolean;
  create: boolean;
  options: boolean;
  l3: boolean;
  r3: boolean;
  ps: boolean;
  touchpad: boolean;
  mute: boolean;
  // DualSense Edge extras
  fn1: boolean;
  fn2: boolean;
  leftPaddle: boolean;
  rightPaddle: boolean;
}

export interface ControllerInputState {
  deviceId: string;
  timestamp: number;
  pollingRateHz: number;
  avgIntervalMs: number;
  minIntervalMs: number;
  maxIntervalMs: number;
  jitterMs: number;
  sticks: {
    lx: number; // 0..255
    ly: number; // 0..255
    rx: number; // 0..255
    ry: number; // 0..255
    lxNorm: number; // -1..1
    lyNorm: number; // -1..1
    rxNorm: number; // -1..1
    ryNorm: number; // -1..1
    lxTuned: number; // -1..1 after deadzone/curve
    lyTuned: number;
    rxTuned: number;
    ryTuned: number;
  };
  triggers: {
    l2: number; // 0..255
    r2: number; // 0..255
    l2Norm: number; // 0..1
    r2Norm: number; // 0..1
    l2Status: number; // trigger feedback status nibble
    r2Status: number;
  };
  buttons: ButtonStates;
  touchpad: [TouchPointState, TouchPointState];
  imu: {
    gyroX: number; // deg/s
    gyroY: number;
    gyroZ: number;
    accelX: number; // g
    accelY: number;
    accelZ: number;
    pitch: number; // degrees
    roll: number; // degrees
  };
  battery: {
    percent: number; // 0..100
    state: BatteryState;
  };
  audio: {
    headphonePlugged: boolean;
    micPlugged: boolean;
    micMuted: boolean;
  };
}

export type TriggerMode =
  | 'off'
  | 'feedback'
  | 'weapon'
  | 'vibration'
  | 'slope'
  | 'bow'
  | 'galloping'
  | 'machine'
  | 'multiZone';

export interface TriggerEffectConfig {
  mode: TriggerMode;
  position: number;       // 0..9 (feedback / vibration start)
  startPosition: number;  // 0..8 (weapon/slope/bow/galloping/machine)
  endPosition: number;    // 1..9
  strength: number;       // 0..8
  endStrength: number;    // 1..8 (slope)
  snapForce: number;      // 1..8 (bow)
  amplitude: number;      // 0..8 (vibration)
  amplitudeA: number;     // 0..7 (machine)
  amplitudeB: number;     // 0..7 (machine)
  frequency: number;      // 1..255 Hz
  period: number;         // 1..255 tenths of sec (machine)
  firstFoot: number;      // 0..6 (galloping)
  secondFoot: number;     // 1..7 (galloping)
  zones: number[];        // length 10, each 0..8 (multiZone)
}

export type LightbarEffectMode =
  | 'static'
  | 'breathing'
  | 'spectrum'
  | 'reactive'
  | 'battery'
  | 'off';

export type MuteLedMode = 'off' | 'solid' | 'pulse';

export type PlayerLedBrightness = 'high' | 'medium' | 'low';

export interface LightingConfig {
  mode: LightbarEffectMode;
  color: string; // #RRGGBB
  secondaryColor: string; // #RRGGBB (for reactive/breathing)
  brightness: number; // 0..100
  speed: number; // 1..100
  playerLeds: [boolean, boolean, boolean, boolean, boolean];
  playerLedBrightness: PlayerLedBrightness;
  muteLed: MuteLedMode;
}

export type CurveType = 'linear' | 'precise' | 'aggressive' | 'sCurve';

export interface StickTuningConfig {
  leftInnerDeadzone: number;  // 0..40 (%)
  leftOuterDeadzone: number;  // 60..100 (%)
  leftCurve: CurveType;
  rightInnerDeadzone: number; // 0..40 (%)
  rightOuterDeadzone: number; // 60..100 (%)
  rightCurve: CurveType;
  l2Deadzone: number;         // 0..30 (%)
  r2Deadzone: number;         // 0..30 (%)
}

export interface HapticsConfig {
  leftMotor: number;   // 0..255
  rightMotor: number;  // 0..255
  useV2Rumble: boolean;
  headphoneVolume: number; // 0..100
  speakerVolume: number;   // 0..100
  speakerPreampGain: number; // 0..7 (0dB .. +21dB, step +3dB)
  micVolume: number;       // 0..100
  micMuted: boolean;
  audioOutput: 'auto' | 'headphone' | 'speaker' | 'both';
}

export type AudioDspPresetId =
  | 'flat'
  | 'boseWarm'
  | 'dolbyCinema'
  | 'boseHaptic'
  | 'dolbyHaptic'
  | 'headphoneBose';

export interface AudioDspConfig {
  preset: AudioDspPresetId;
  preampDb: number;          // -12 .. +12 dB
  monoMerge: boolean;        // L+R -> Mono for built-in speaker
  speakerHpf: boolean;       // 220Hz high-pass anti-distortion
  hapticSubEnabled: boolean; // Route low-pass bass to Ch3/Ch4 voice-coil actuators
  hapticSubStrength: number; // 0 .. 150 (%)
  hapticSubCutoffHz: number; // 80 .. 240 Hz
}

export interface AudioDspStatus {
  apoInstalled: boolean;
  dualsenseBound: boolean;
  dualsenseChannels: number;
  configWritable: boolean;
  configPath: string;
}

export interface ControllerProfile {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  linkTriggers: boolean;
  leftTrigger: TriggerEffectConfig;
  rightTrigger: TriggerEffectConfig;
  lighting: LightingConfig;
  tuning: StickTuningConfig;
  haptics: HapticsConfig;
  audioDsp?: AudioDspConfig;
}

export interface AudioEndpointInfo {
  id: string;
  name: string;
  isDefault: boolean;
  isDualSense: boolean;
}

export interface ForegroundAppInfo {
  exe: string;
  title: string;
  fullscreen: boolean;
}

export interface RunningAppInfo {
  exe: string;
  title: string;
}

export interface AutoProfileRule {
  id: string;
  exeName: string;
  label: string;
  profileId: string;
  enabled: boolean;
}

export type TouchpadActivationMode = 'holdCreate' | 'holdL1' | 'always';

export interface TouchpadMouseSettings {
  enabled: boolean;
  activationMode: TouchpadActivationMode; // holdCreate (game-safe default) | holdL1 | always
  sensitivity: number;       // 0.4 .. 3.0
  scrollSpeed: number;       // 0.4 .. 3.0
  naturalScroll: boolean;
  tapToClick: boolean;
  pauseInFullscreen: boolean;
  shortcutEnabled: boolean;  // Create + Options toggles ON/OFF
}

export interface AudioGuardSettings {
  preventHijackOnUsbConnect: boolean;
  primaryAudioDeviceId: string | null;
  primaryAudioDeviceName: string | null;
}

export interface BatteryPowerSettings {
  lowBatteryAlertEnabled: boolean;
  lowBatteryThreshold: number; // 15 | 20 | 30
  btIdleOffMinutes: number;    // 0 (off) | 5 | 10 | 15 | 30
}

export type ThemeMode = 'dark' | 'light' | 'system';

export interface BtWiredBridgeSettings {
  enabled: boolean;
  pollingRateHz: 250 | 500 | 1000;
  useHidHide: boolean;
}

export interface BtWiredBridgeStatus {
  usbipAvailable: boolean;
  hidHideAvailable: boolean;
  enabled: boolean;
  active: boolean;
  attaching: boolean;
  pollingRateHz: 250 | 500 | 1000;
  busId: string;
  virtualPort: number | null;
  hidHidden: boolean;
  rxCount: number;
  txCount: number;
  lastError: string | null;
}

export interface AppSettings {
  minimizeToTray: boolean;
  autoApplyProfile: boolean;
  micMuteButtonEnabled: boolean;
  themeMode: ThemeMode;
  themeUserChosen?: boolean;
  activeProfileId: string;
  selectedDeviceId: string | null;
  autoProfileEnabled: boolean;
  autoProfileFallbackId: string;
  autoProfileRules: AutoProfileRule[];
  touchpadMouse: TouchpadMouseSettings;
  audioGuard: AudioGuardSettings;
  batteryPower: BatteryPowerSettings;
  btWiredBridge: BtWiredBridgeSettings;
}

export type PollingRateTarget = 'default' | 125 | 250 | 500 | 1000;

export interface PollingRateStatus {
  driverInstalled: boolean;
  driverRunning: boolean;
  usbCompositeInstanceId: string | null;
  filterActive: boolean;
  bInterval: number | null;
  configuredHz: number | null;
  bundledDriverAvailable: boolean;
}

export interface AppSnapshot {
  devices: ControllerDeviceInfo[];
  selectedDeviceId: string | null;
  profiles: ControllerProfile[];
  activeProfileId: string;
  settings: AppSettings;
  foregroundApp: ForegroundAppInfo;
  autoProfileMatchedRuleId: string | null;
  touchpadMousePaused: boolean;
  btIdleSeconds: number;
  micMuted: boolean;
  resolvedTheme: 'dark' | 'light';
  btWiredStatus: BtWiredBridgeStatus;
}
