import { contextBridge, ipcRenderer } from 'electron';
import {
  AppSettings,
  AppSnapshot,
  AudioDspConfig,
  AudioDspStatus,
  AudioEndpointInfo,
  ControllerInputState,
  ControllerProfile,
  PollingRateStatus,
  PollingRateTarget,
  RunningAppInfo,
} from './hid/types';

const api = {
  getSnapshot: (): Promise<AppSnapshot> => ipcRenderer.invoke('ds:getSnapshot'),
  refreshDevices: (): Promise<AppSnapshot> => ipcRenderer.invoke('ds:refreshDevices'),
  selectDevice: (deviceId: string): Promise<AppSnapshot> => ipcRenderer.invoke('ds:selectDevice', deviceId),
  setActiveProfile: (profileId: string): Promise<AppSnapshot> => ipcRenderer.invoke('ds:setActiveProfile', profileId),
  updateProfile: (profile: ControllerProfile): Promise<AppSnapshot> => ipcRenderer.invoke('ds:updateProfile', profile),
  createProfile: (profile: ControllerProfile): Promise<AppSnapshot> => ipcRenderer.invoke('ds:createProfile', profile),
  deleteProfile: (profileId: string): Promise<AppSnapshot> => ipcRenderer.invoke('ds:deleteProfile', profileId),
  resetBuiltInProfiles: (): Promise<AppSnapshot> => ipcRenderer.invoke('ds:resetBuiltInProfiles'),
  updateSettings: (partial: Partial<AppSettings>): Promise<AppSnapshot> => ipcRenderer.invoke('ds:updateSettings', partial),
  testRumble: (left: number, right: number, durationMs?: number): Promise<void> =>
    ipcRenderer.invoke('ds:testRumble', left, right, durationMs),
  playRumblePattern: (pattern: 'none' | 'pulse' | 'heartbeat' | 'engine' | 'wave'): Promise<void> =>
    ipcRenderer.invoke('ds:playRumblePattern', pattern),
  locateController: (): Promise<void> => ipcRenderer.invoke('ds:locateController'),
  resetTriggers: (): Promise<void> => ipcRenderer.invoke('ds:resetTriggers'),
  getPollingRateStatus: (): Promise<PollingRateStatus> =>
    ipcRenderer.invoke('ds:getPollingRateStatus'),
  setPollingRate: (
    target: PollingRateTarget
  ): Promise<{ ok: boolean; status: PollingRateStatus; error?: string }> =>
    ipcRenderer.invoke('ds:setPollingRate', target),
  uninstallPollingDriver: (): Promise<{
    ok: boolean;
    status: PollingRateStatus;
    error?: string;
  }> => ipcRenderer.invoke('ds:uninstallPollingDriver'),
  getAudioDspStatus: (): Promise<AudioDspStatus> =>
    ipcRenderer.invoke('ds:getAudioDspStatus'),
  applyAudioDsp: (cfg: AudioDspConfig): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ds:applyAudioDsp', cfg),
  openApoDeviceSelector: (): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ds:openApoDeviceSelector'),
  listAudioDevices: (): Promise<AudioEndpointInfo[]> =>
    ipcRenderer.invoke('ds:listAudioDevices'),
  setDefaultAudioDevice: (id: string): Promise<boolean> =>
    ipcRenderer.invoke('ds:setDefaultAudioDevice', id),
  toggleDualSenseAudio: (): Promise<{ ok: boolean; switchedTo?: string; error?: string }> =>
    ipcRenderer.invoke('ds:toggleDualSenseAudio'),
  toggleMicMute: (): Promise<{ ok: boolean; muted: boolean }> =>
    ipcRenderer.invoke('ds:toggleMicMute'),
  listRunningApps: (): Promise<RunningAppInfo[]> =>
    ipcRenderer.invoke('ds:listRunningApps'),
  powerOffBluetooth: (deviceId?: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('ds:powerOffBluetooth', deviceId),
  browseExeFile: (): Promise<{ ok: boolean; exeName?: string }> =>
    ipcRenderer.invoke('ds:browseExeFile'),
  exportProfile: (profileId: string): Promise<{ ok: boolean; filePath?: string }> =>
    ipcRenderer.invoke('ds:exportProfile', profileId),
  importProfile: (): Promise<{ ok: boolean; profile?: ControllerProfile; error?: string }> =>
    ipcRenderer.invoke('ds:importProfile'),

  onSnapshot: (cb: (snapshot: AppSnapshot) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: AppSnapshot) => cb(data);
    ipcRenderer.on('ds:snapshot', listener);
    return () => ipcRenderer.removeListener('ds:snapshot', listener);
  },
  onInputState: (cb: (state: ControllerInputState) => void) => {
    const listener = (_e: Electron.IpcRendererEvent, data: ControllerInputState) => cb(data);
    ipcRenderer.on('ds:inputState', listener);
    return () => ipcRenderer.removeListener('ds:inputState', listener);
  },

  minimizeWindow: () => ipcRenderer.send('win:minimize'),
  maximizeWindow: () => ipcRenderer.send('win:maximize'),
  closeWindow: () => ipcRenderer.send('win:close'),
  quitApp: () => ipcRenderer.send('win:quit'),
};

contextBridge.exposeInMainWorld('dualsense', api);

export type DualSenseApi = typeof api;
