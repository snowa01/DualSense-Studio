export type {
  ConnectionType,
  BatteryState,
  ControllerDeviceInfo,
  TouchPointState,
  ButtonStates,
  ControllerInputState,
  TriggerMode,
  TriggerEffectConfig,
  LightbarEffectMode,
  MuteLedMode,
  PlayerLedBrightness,
  LightingConfig,
  CurveType,
  StickTuningConfig,
  HapticsConfig,
  AudioDspPresetId,
  AudioDspConfig,
  AudioDspStatus,
  ControllerProfile,
  AudioEndpointInfo,
  ForegroundAppInfo,
  RunningAppInfo,
  AutoProfileRule,
  TouchpadActivationMode,
  TouchpadMouseSettings,
  AudioGuardSettings,
  BatteryPowerSettings,
  BtWiredBridgeSettings,
  BtWiredBridgeStatus,
  ThemeMode,
  AppSettings,
  PollingRateTarget,
  PollingRateStatus,
  AppSnapshot,
} from '../electron/hid/types';

import type { DualSenseApi } from '../electron/preload';

declare global {
  interface Window {
    dualsense: DualSenseApi;
  }
}
