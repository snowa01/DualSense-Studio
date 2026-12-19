import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, nativeTheme, Notification, Tray } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import {
  applyAudioDspConfig,
  DEFAULT_AUDIO_DSP,
  getAudioDspStatus,
  openApoDeviceSelector,
} from './hid/audioDsp';
import { BtWiredBridge } from './hid/btWiredBridge';
import { DualSenseManager } from './hid/dualsenseManager';
import {
  applyUsbPollingRate,
  getPollingRateStatus,
  uninstallPollingDriver,
} from './hid/pollingRate';
import { BUILT_IN_PROFILES } from './hid/presets';
import { TouchpadMouseEngine } from './hid/touchpadMouse';
import {
  AppSettings,
  AppSnapshot,
  AudioDspConfig,
  ControllerProfile,
  ForegroundAppInfo,
  PollingRateTarget,
} from './hid/types';
import { WinHelper } from './hid/winHelper';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let isQuitting = false;

const manager = new DualSenseManager();
const winHelper = new WinHelper();
const touchpadMouse = new TouchpadMouseEngine();
const btWiredBridge = new BtWiredBridge();
let btBridgeSyncInFlight = false;

let autoProfileMatchedRuleId: string | null = null;
let lowBatteryNotified = false;
let btIdleTimer: NodeJS.Timeout | null = null;
let currentMicMuted = false;

interface PersistedData {
  profiles: ControllerProfile[];
  settings: AppSettings;
}

const DEFAULT_SETTINGS: AppSettings = {
  minimizeToTray: true,
  autoApplyProfile: true,
  micMuteButtonEnabled: true,
  themeMode: 'system',
  themeUserChosen: false,
  activeProfileId: BUILT_IN_PROFILES[0].id,
  selectedDeviceId: null,
  autoProfileEnabled: true,
  autoProfileFallbackId: BUILT_IN_PROFILES[0].id,
  autoProfileRules: [],
  touchpadMouse: {
    enabled: false,
    activationMode: 'holdCreate',
    sensitivity: 1.2,
    scrollSpeed: 1.0,
    naturalScroll: false,
    tapToClick: true,
    pauseInFullscreen: true,
    shortcutEnabled: true,
  },
  audioGuard: {
    preventHijackOnUsbConnect: false,
    primaryAudioDeviceId: null,
    primaryAudioDeviceName: null,
  },
  batteryPower: {
    lowBatteryAlertEnabled: true,
    lowBatteryThreshold: 20,
    btIdleOffMinutes: 15,
  },
  btWiredBridge: {
    enabled: true,
    pollingRateHz: 500,
    useHidHide: true,
  },
};

let store: PersistedData = {
  profiles: structuredClone(BUILT_IN_PROFILES),
  settings: { ...DEFAULT_SETTINGS },
};

function getStorePath(): string {
  return path.join(app.getPath('userData'), 'dualsense-studio-store.json');
}

function loadStore(): void {
  try {
    const file = getStorePath();
    if (!fs.existsSync(file)) return;
    const raw = JSON.parse(fs.readFileSync(file, 'utf-8')) as Partial<PersistedData>;
    const savedProfiles = Array.isArray(raw.profiles) ? raw.profiles : [];

    // Ensure built-in profiles always exist while preserving user customizations
    const byId = new Map<string, ControllerProfile>();
    for (const p of BUILT_IN_PROFILES) {
      byId.set(p.id, structuredClone(p));
    }
    for (const p of savedProfiles) {
      if (p && typeof p.id === 'string') {
        if (p.haptics && typeof p.haptics.speakerPreampGain !== 'number') {
          p.haptics.speakerPreampGain = 4;
        }
        if (!p.audioDsp) {
          p.audioDsp = { ...DEFAULT_AUDIO_DSP };
        }
        const builtInDef = byId.get(p.id);
        if (builtInDef && p.builtIn && typeof p.description === 'string' && /灯效|灯条/.test(p.description)) {
          p.description = builtInDef.description;
        }
        byId.set(p.id, p);
      }
    }

    store.profiles = Array.from(byId.values());
    const rawSettings = raw.settings || ({} as Partial<AppSettings>);
    store.settings = {
      ...DEFAULT_SETTINGS,
      ...rawSettings,
      autoProfileRules: Array.isArray(rawSettings.autoProfileRules)
        ? rawSettings.autoProfileRules
        : [],
      touchpadMouse: {
        ...DEFAULT_SETTINGS.touchpadMouse,
        ...(rawSettings.touchpadMouse || {}),
      },
      audioGuard: {
        ...DEFAULT_SETTINGS.audioGuard,
        ...(rawSettings.audioGuard || {}),
      },
      batteryPower: {
        ...DEFAULT_SETTINGS.batteryPower,
        ...(rawSettings.batteryPower || {}),
      },
      btWiredBridge: {
        ...DEFAULT_SETTINGS.btWiredBridge,
        ...(rawSettings.btWiredBridge || {}),
      },
      // Automatically follow Windows Light/Dark mode unless user explicitly chose a manual override
      themeMode: rawSettings.themeUserChosen
        ? (rawSettings.themeMode || 'system')
        : 'system',
    };
    if (!store.profiles.some((p) => p.id === store.settings.activeProfileId)) {
      store.settings.activeProfileId = store.profiles[0].id;
    }
    if (!store.profiles.some((p) => p.id === store.settings.autoProfileFallbackId)) {
      store.settings.autoProfileFallbackId = store.profiles[0].id;
    }
  } catch {
    store = {
      profiles: structuredClone(BUILT_IN_PROFILES),
      settings: { ...DEFAULT_SETTINGS },
    };
  }
}

let saveTimer: NodeJS.Timeout | null = null;
let lastAppliedDspJson = '';

function flushSaveStore(): void {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    const file = getStorePath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // ignore disk errors
  }
}

function saveStore(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushSaveStore();
  }, 300);
}

function applyDspIfChanged(cfg?: AudioDspConfig): void {
  if (!cfg) return;
  const serialized = JSON.stringify(cfg);
  if (serialized === lastAppliedDspJson) return;
  lastAppliedDspJson = serialized;
  applyAudioDspConfig(cfg);
}

function getActiveProfile(): ControllerProfile {
  return (
    store.profiles.find((p) => p.id === store.settings.activeProfileId) ||
    store.profiles[0]
  );
}

function isTouchpadMousePaused(): boolean {
  if (!store.settings.touchpadMouse.pauseInFullscreen) return false;
  const fg = winHelper.getLastForeground();
  return fg.fullscreen || autoProfileMatchedRuleId !== null;
}

function showDesktopNotice(title: string, body: string): void {
  try {
    if (Notification.isSupported()) {
      new Notification({ title, body, silent: true }).show();
    }
  } catch {
    // ignore notification errors
  }
}

function getSnapshot(): AppSnapshot {
  const btIdle = manager.getBluetoothIdleController();
  return {
    devices: manager.getDevices(),
    selectedDeviceId: manager.getSelectedDeviceId(),
    profiles: store.profiles,
    activeProfileId: store.settings.activeProfileId,
    settings: store.settings,
    foregroundApp: winHelper.getLastForeground(),
    autoProfileMatchedRuleId,
    touchpadMousePaused: isTouchpadMousePaused(),
    btIdleSeconds: btIdle ? btIdle.idleSeconds : 0,
    micMuted: currentMicMuted,
    resolvedTheme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light',
    btWiredStatus: btWiredBridge.getStatus(),
  };
}

async function syncBtWiredBridge(forceRestart = false): Promise<void> {
  if (btBridgeSyncInFlight) return;
  btBridgeSyncInFlight = true;
  try {
    const cfg = store.settings.btWiredBridge;
    btWiredBridge.configure(cfg.enabled, cfg.pollingRateHz, cfg.useHidHide);
    const btSource = manager.getPureBluetoothBridgeSource();

    if (!cfg.enabled || !btSource) {
      if (btWiredBridge.getStatus().active || btWiredBridge.getStatus().attaching) {
        await btWiredBridge.stop();
      }
      broadcastSnapshot(false);
      return;
    }

    if (forceRestart && btWiredBridge.getStatus().active) {
      await btWiredBridge.stop();
    }

    if (!btWiredBridge.getStatus().active) {
      await btWiredBridge.start(btSource);
    }
    broadcastSnapshot(false);
  } finally {
    btBridgeSyncInFlight = false;
  }
}

async function syncMicMuteFromWindows(): Promise<void> {
  if (!store.settings.micMuteButtonEnabled) return;
  const res = await winHelper.getMicMute();
  if (res.ok) {
    currentMicMuted = res.muted;
    manager.setMuteLed(currentMicMuted);
    broadcastSnapshot(true);
  }
}

async function toggleSystemMicMute(showNotice = false): Promise<{ ok: boolean; muted: boolean }> {
  const res = await winHelper.toggleMicMute();
  if (res.ok) {
    currentMicMuted = res.muted;
    manager.setMuteLed(currentMicMuted);
    broadcastSnapshot(true);
    if (showNotice) {
      showDesktopNotice(
        currentMicMuted ? '麦克风已静音' : '麦克风已开启',
        currentMicMuted ? '已同步静音 Windows 麦克风并点亮手柄橙灯' : '已恢复 Windows 麦克风收音并熄灭橙灯'
      );
    }
  }
  return res;
}

function broadcastSnapshot(refreshTray = true): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('ds:snapshot', getSnapshot());
  }
  if (refreshTray) updateTrayMenu();
}

function getIconPath(): string {
  const devIcon = path.join(__dirname, '..', 'build', 'icon.png');
  if (fs.existsSync(devIcon)) return devIcon;
  const prodIcon = path.join(process.resourcesPath, 'app.asar', 'build', 'icon.png');
  if (fs.existsSync(prodIcon)) return prodIcon;
  return devIcon;
}

function updateTrayMenu(): void {
  if (!tray) return;
  const devices = manager.getDevices();
  const active = getActiveProfile();
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: `DualSense Studio (${devices.length > 0 ? `已连接 ${devices.length} 台` : '未连接手柄'})`,
      enabled: false,
    },
    { type: 'separator' },
    {
      label: '打开主界面',
      click: () => {
        mainWindow?.show();
        mainWindow?.focus();
      },
    },
    {
      label: '定位手柄（震动提醒）',
      enabled: devices.length > 0,
      click: () => manager.locateController(),
    },
    {
      label: '释放自适应扳机',
      enabled: devices.length > 0,
      click: () => manager.resetTriggers(),
    },
    {
      label: '触控板鼠标模式',
      type: 'checkbox',
      checked: store.settings.touchpadMouse.enabled,
      click: () => {
        store.settings.touchpadMouse.enabled = !store.settings.touchpadMouse.enabled;
        saveStore();
        broadcastSnapshot();
      },
    },
    {
      label: currentMicMuted ? '取消麦克风静音（当前已静音）' : '一键静音 Windows 麦克风',
      click: () => {
        toggleSystemMicMute(false);
      },
    },
    {
      label: '一键切换 主音频 ↔ DS5 4声道外放',
      click: () => {
        toggleDualSenseAudioOutput();
      },
    },
    {
      label: '蓝牙手柄一键关机省电',
      enabled: devices.some((d) => d.connection === 'bluetooth'),
      click: () => {
        powerOffBluetoothDevice();
      },
    },
    { type: 'separator' },
    {
      label: '快速切换配置文件',
      submenu: store.profiles.map((p) => ({
        label: p.name,
        type: 'radio',
        checked: p.id === active.id,
        click: () => {
          store.settings.activeProfileId = p.id;
          saveStore();
          manager.setProfile(p);
          applyDspIfChanged(p.audioDsp);
          broadcastSnapshot();
        },
      })),
    },
    { type: 'separator' },
    {
      label: '彻底退出 DualSense Studio',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ];
  tray.setContextMenu(Menu.buildFromTemplate(template));
}

function createTray(): void {
  const icon = nativeImage.createFromPath(getIconPath());
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon.resize({ width: 16, height: 16 }));
  tray.setToolTip('DualSense Studio - PS5 手柄管理中心');
  tray.on('double-click', () => {
    mainWindow?.show();
    mainWindow?.focus();
  });
  updateTrayMenu();
}

function createWindow(): void {
  nativeTheme.themeSource = store.settings.themeMode || 'system';
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1040,
    minHeight: 680,
    frame: false,
    backgroundColor: '#00000000',
    backgroundMaterial: 'mica',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting && store.settings.minimizeToTray) {
      e.preventDefault();
      mainWindow?.hide();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

async function toggleDualSenseAudioOutput(): Promise<{ ok: boolean; switchedTo?: string; error?: string }> {
  const list = await winHelper.listAudioDevices();
  const dsAudio = list.find((d) => d.isDualSense);
  const currentDef = list.find((d) => d.isDefault);
  const primaryId = store.settings.audioGuard.primaryAudioDeviceId;
  const primary =
    (primaryId ? list.find((d) => d.id === primaryId) : null) ||
    list.find((d) => !d.isDualSense && !/Steam Streaming/i.test(d.name));

  if (currentDef?.isDualSense) {
    if (!primary) return { ok: false, error: '未找到可切换的主音频设备' };
    const ok = await winHelper.setDefaultAudioDevice(primary.id);
    if (ok) showDesktopNotice('音频输出已切换', `已切回主音频：${primary.name}`);
    return { ok, switchedTo: primary.name };
  } else {
    if (!dsAudio) return { ok: false, error: '未检测到 DualSense USB 扬声器' };
    const ok = await winHelper.setDefaultAudioDevice(dsAudio.id);
    if (ok) showDesktopNotice('音频输出已切换', `已切换至 DS5 4声道外放：${dsAudio.name}`);
    return { ok, switchedTo: dsAudio.name };
  }
}

async function powerOffBluetoothDevice(deviceId?: string): Promise<{ ok: boolean; error?: string }> {
  const devices = manager.getDevices();
  const target =
    (deviceId ? devices.find((d) => d.id === deviceId && d.connection === 'bluetooth') : null) ||
    devices.find((d) => d.connection === 'bluetooth');
  if (!target || !target.macAddress || target.macAddress === '未知') {
    return { ok: false, error: '当前未检测到蓝牙连接的 DualSense 手柄' };
  }
  const ok = await winHelper.disconnectBluetoothMac(target.macAddress);
  if (ok) {
    showDesktopNotice('蓝牙手柄已断开省电', `已向 ${target.macAddress} 发送蓝牙关机断连指令`);
  }
  return { ok, error: ok ? undefined : '断开蓝牙失败（若同时插着 USB 线，拔线后即可生效）' };
}

function handleForegroundChange(fg: ForegroundAppInfo): void {
  const exeLower = (fg.exe || '').toLowerCase();
  if (exeLower === 'dualsense studio.exe' || exeLower === 'electron.exe') {
    broadcastSnapshot();
    return;
  }

  if (store.settings.autoProfileEnabled) {
    const matched = store.settings.autoProfileRules.find(
      (r) => r.enabled && r.exeName.trim().toLowerCase() === exeLower
    );
    if (matched) {
      if (autoProfileMatchedRuleId !== matched.id || store.settings.activeProfileId !== matched.profileId) {
        autoProfileMatchedRuleId = matched.id;
        const targetProfile = store.profiles.find((p) => p.id === matched.profileId);
        if (targetProfile) {
          store.settings.activeProfileId = targetProfile.id;
          manager.setProfile(targetProfile);
          applyDspIfChanged(targetProfile.audioDsp);
        }
      }
    } else if (autoProfileMatchedRuleId !== null) {
      autoProfileMatchedRuleId = null;
      const fallback =
        store.profiles.find((p) => p.id === store.settings.autoProfileFallbackId) ||
        store.profiles[0];
      if (fallback && store.settings.activeProfileId !== fallback.id) {
        store.settings.activeProfileId = fallback.id;
        manager.setProfile(fallback);
        applyDspIfChanged(fallback.audioDsp);
      }
    }
  } else {
    autoProfileMatchedRuleId = null;
  }

  broadcastSnapshot(false);
}

function registerIpcHandlers(): void {
  ipcMain.handle('ds:getSnapshot', () => getSnapshot());

  ipcMain.handle('ds:refreshDevices', () => {
    manager.refreshDevices();
    return getSnapshot();
  });

  ipcMain.handle('ds:selectDevice', (_e, deviceId: string) => {
    manager.selectDevice(deviceId);
    store.settings.selectedDeviceId = deviceId;
    saveStore();
    broadcastSnapshot(true);
    return getSnapshot();
  });

  ipcMain.handle('ds:setActiveProfile', (_e, profileId: string) => {
    const found = store.profiles.find((p) => p.id === profileId);
    if (found) {
      store.settings.activeProfileId = found.id;
      saveStore();
      manager.setProfile(found);
      applyDspIfChanged(found.audioDsp);
      broadcastSnapshot(true);
    }
    return getSnapshot();
  });

  ipcMain.handle('ds:updateProfile', (_e, updated: ControllerProfile) => {
    const idx = store.profiles.findIndex((p) => p.id === updated.id);
    if (idx >= 0) {
      store.profiles[idx] = updated;
    } else {
      store.profiles.push(updated);
    }
    saveStore();
    if (updated.id === store.settings.activeProfileId) {
      manager.setProfile(updated);
      applyDspIfChanged(updated.audioDsp);
    }
    broadcastSnapshot(false);
    return getSnapshot();
  });

  ipcMain.handle('ds:createProfile', (_e, profile: ControllerProfile) => {
    store.profiles.push(profile);
    store.settings.activeProfileId = profile.id;
    saveStore();
    manager.setProfile(profile);
    applyDspIfChanged(profile.audioDsp);
    broadcastSnapshot(true);
    return getSnapshot();
  });

  ipcMain.handle('ds:deleteProfile', (_e, profileId: string) => {
    if (store.profiles.length <= 1) return getSnapshot();
    store.profiles = store.profiles.filter((p) => p.id !== profileId);
    if (store.settings.activeProfileId === profileId) {
      store.settings.activeProfileId = store.profiles[0].id;
      manager.setProfile(store.profiles[0]);
      applyDspIfChanged(store.profiles[0].audioDsp);
    }
    saveStore();
    broadcastSnapshot(true);
    return getSnapshot();
  });

  ipcMain.handle('ds:resetBuiltInProfiles', () => {
    const custom = store.profiles.filter((p) => !p.builtIn);
    store.profiles = [...structuredClone(BUILT_IN_PROFILES), ...custom];
    if (!store.profiles.some((p) => p.id === store.settings.activeProfileId)) {
      store.settings.activeProfileId = store.profiles[0].id;
    }
    saveStore();
    const active = getActiveProfile();
    manager.setProfile(active);
    applyDspIfChanged(active.audioDsp);
    broadcastSnapshot(true);
    return getSnapshot();
  });

  ipcMain.handle('ds:updateSettings', (_e, partial: Partial<AppSettings>) => {
    store.settings = {
      ...store.settings,
      ...partial,
      touchpadMouse: partial.touchpadMouse
        ? { ...store.settings.touchpadMouse, ...partial.touchpadMouse }
        : store.settings.touchpadMouse,
      audioGuard: partial.audioGuard
        ? { ...store.settings.audioGuard, ...partial.audioGuard }
        : store.settings.audioGuard,
      batteryPower: partial.batteryPower
        ? { ...store.settings.batteryPower, ...partial.batteryPower }
        : store.settings.batteryPower,
      btWiredBridge: partial.btWiredBridge
        ? { ...store.settings.btWiredBridge, ...partial.btWiredBridge }
        : store.settings.btWiredBridge,
      themeUserChosen: partial.themeMode
        ? partial.themeMode !== 'system'
        : store.settings.themeUserChosen,
    };
    if (typeof partial.autoApplyProfile === 'boolean') {
      manager.setAutoApplyOnConnect(partial.autoApplyProfile);
    }
    if (partial.themeMode) {
      nativeTheme.themeSource = partial.themeMode;
    }
    if (partial.btWiredBridge) {
      const rateOrHideChanged =
        partial.btWiredBridge.pollingRateHz !== undefined ||
        partial.btWiredBridge.useHidHide !== undefined;
      syncBtWiredBridge(rateOrHideChanged);
    }
    if (typeof partial.micMuteButtonEnabled === 'boolean') {
      if (partial.micMuteButtonEnabled) {
        syncMicMuteFromWindows();
      } else {
        manager.setMuteLed(false);
      }
    }
    saveStore();
    broadcastSnapshot(true);
    return getSnapshot();
  });

  ipcMain.handle('ds:listAudioDevices', () => winHelper.listAudioDevices());
  ipcMain.handle('ds:setDefaultAudioDevice', (_e, id: string) => winHelper.setDefaultAudioDevice(id));
  ipcMain.handle('ds:toggleDualSenseAudio', () => toggleDualSenseAudioOutput());
  ipcMain.handle('ds:toggleMicMute', () => toggleSystemMicMute(false));
  ipcMain.handle('ds:listRunningApps', () => winHelper.listRunningApps());
  ipcMain.handle('ds:powerOffBluetooth', (_e, deviceId?: string) => powerOffBluetoothDevice(deviceId));
  ipcMain.handle('ds:browseExeFile', async () => {
    if (!mainWindow) return { ok: false };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择要绑定的游戏或程序 (.exe)',
      filters: [{ name: '可执行程序', extensions: ['exe'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return { ok: false };
    return { ok: true, exeName: path.basename(result.filePaths[0]) };
  });

  ipcMain.handle('ds:testRumble', (_e, left: number, right: number, durationMs?: number) => {
    manager.testRumble(left, right, durationMs ?? 0);
  });

  ipcMain.handle('ds:playRumblePattern', (_e, pattern: 'none' | 'pulse' | 'heartbeat' | 'engine' | 'wave') => {
    manager.playRumblePattern(pattern);
  });

  ipcMain.handle('ds:locateController', () => {
    manager.locateController();
  });

  ipcMain.handle('ds:resetTriggers', () => {
    manager.resetTriggers();
  });

  ipcMain.handle('ds:getPollingRateStatus', async () => {
    return getPollingRateStatus();
  });

  ipcMain.handle('ds:setPollingRate', async (_e, target: PollingRateTarget) => {
    const res = await applyUsbPollingRate(target);
    setTimeout(() => {
      manager.refreshDevices();
      broadcastSnapshot();
    }, 500);
    return res;
  });

  ipcMain.handle('ds:uninstallPollingDriver', async () => {
    const res = await uninstallPollingDriver();
    setTimeout(() => {
      manager.refreshDevices();
      broadcastSnapshot();
    }, 500);
    return res;
  });

  ipcMain.handle('ds:getAudioDspStatus', async () => {
    return getAudioDspStatus();
  });

  ipcMain.handle('ds:applyAudioDsp', (_e, cfg: AudioDspConfig) => {
    return applyAudioDspConfig(cfg);
  });

  ipcMain.handle('ds:openApoDeviceSelector', () => {
    return openApoDeviceSelector();
  });

  ipcMain.handle('ds:exportProfile', async (_e, profileId: string) => {
    const profile = store.profiles.find((p) => p.id === profileId);
    if (!profile || !mainWindow) return { ok: false };
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出 DualSense 配置文件',
      defaultPath: `${profile.name}.dsprofile.json`,
      filters: [{ name: 'DualSense Profile', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false };
    fs.writeFileSync(result.filePath, JSON.stringify(profile, null, 2), 'utf-8');
    return { ok: true, filePath: result.filePath };
  });

  ipcMain.handle('ds:importProfile', async () => {
    if (!mainWindow) return { ok: false };
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入 DualSense 配置文件',
      filters: [{ name: 'DualSense Profile', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return { ok: false };
    try {
      const parsed = JSON.parse(fs.readFileSync(result.filePaths[0], 'utf-8')) as ControllerProfile;
      if (!parsed.name || !parsed.leftTrigger || !parsed.lighting) {
        return { ok: false, error: '无效的配置文件格式' };
      }
      const imported: ControllerProfile = {
        ...parsed,
        id: `imported-${Date.now()}`,
        builtIn: false,
      };
      store.profiles.push(imported);
      store.settings.activeProfileId = imported.id;
      saveStore();
      manager.setProfile(imported);
      broadcastSnapshot();
      return { ok: true, profile: imported };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  // Window controls
  ipcMain.on('win:minimize', () => mainWindow?.minimize());
  ipcMain.on('win:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('win:close', () => {
    if (store.settings.minimizeToTray) {
      mainWindow?.hide();
    } else {
      isQuitting = true;
      app.quit();
    }
  });
  ipcMain.on('win:quit', () => {
    isQuitting = true;
    app.quit();
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    loadStore();
    registerIpcHandlers();
    createWindow();
    createTray();

    nativeTheme.on('updated', () => {
      broadcastSnapshot(false);
    });

    manager.setBluetoothRawListener((_id, data) => {
      btWiredBridge.pushBluetoothInput(data);
    });

    btWiredBridge.on('usbOutputReport', (common: Uint8Array) => {
      manager.sendRawCommonToBluetooth(common);
    });

    btWiredBridge.on('statusChanged', (st) => {
      winHelper.setPaceIntervalMs(st.active ? Math.max(1, Math.round(1000 / st.pollingRateHz)) : 0);
      broadcastSnapshot(false);
    });

    winHelper.on('paceTick', () => {
      btWiredBridge.tickPacer();
    });

    manager.on('devicesChanged', () => {
      broadcastSnapshot();
      syncBtWiredBridge(false);
      if (store.settings.micMuteButtonEnabled) {
        setTimeout(() => syncMicMuteFromWindows(), 350);
      }
    });

    manager.on('muteButtonPressed', () => {
      if (!store.settings.micMuteButtonEnabled) return;
      toggleSystemMicMute(false);
    });

    manager.on('inputState', (state) => {
      if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
        mainWindow.webContents.send('ds:inputState', state);
      }

      // Low-battery desktop alert monitor
      const bp = store.settings.batteryPower;
      if (bp.lowBatteryAlertEnabled && state.battery.state === 'discharging' && state.battery.percent > 0) {
        if (state.battery.percent <= bp.lowBatteryThreshold && !lowBatteryNotified) {
          lowBatteryNotified = true;
          showDesktopNotice(
            'DualSense 电量偏低',
            `当前剩余电量 ${state.battery.percent}%，建议及时连接 USB 充电。`
          );
        } else if (state.battery.percent > bp.lowBatteryThreshold + 10) {
          lowBatteryNotified = false;
        }
      } else if (state.battery.state === 'charging' || state.battery.state === 'full') {
        lowBatteryNotified = false;
      }
    });

    manager.on('liveInput', (state) => {
      touchpadMouse.process(
        state,
        store.settings.touchpadMouse,
        isTouchpadMousePaused(),
        winHelper,
        () => {
          store.settings.touchpadMouse.enabled = !store.settings.touchpadMouse.enabled;
          saveStore();
          showDesktopNotice(
            '触控板鼠标模式',
            store.settings.touchpadMouse.enabled ? '已通过快捷键开启（单指移动 / 双指滚轮）' : '已通过快捷键关闭'
          );
          broadcastSnapshot();
        }
      );
    });

    // Audio anti-hijack guard on USB DualSense hot-plug
    manager.on('usbHotplugged', () => {
      const guard = store.settings.audioGuard;
      if (guard.preventHijackOnUsbConnect && guard.primaryAudioDeviceId) {
        const targetId = guard.primaryAudioDeviceId;
        const targetName = guard.primaryAudioDeviceName || '主音频设备';
        setTimeout(async () => {
          const ok = await winHelper.setDefaultAudioDevice(targetId);
          if (ok) {
            showDesktopNotice('音频防抢占已生效', `已自动锁定回主音频：${targetName}`);
          }
        }, 1800);
      }
    });

    winHelper.on('foregroundChanged', (fg: ForegroundAppInfo) => {
      handleForegroundChange(fg);
    });

    winHelper.on('ready', () => {
      syncMicMuteFromWindows();
    });

    winHelper.start();

    // Auto-detect primary audio device on first launch if unset
    setTimeout(async () => {
      if (!store.settings.audioGuard.primaryAudioDeviceId) {
        const list = await winHelper.listAudioDevices();
        const best =
          list.find((d) => d.isDefault && !d.isDualSense) ||
          list.find((d) => !d.isDualSense && !/Steam Streaming/i.test(d.name));
        if (best) {
          store.settings.audioGuard.primaryAudioDeviceId = best.id;
          store.settings.audioGuard.primaryAudioDeviceName = best.name;
          saveStore();
          broadcastSnapshot();
        }
      }
    }, 1500);

    // Bluetooth idle auto-sleep checker (every 10 seconds)
    btIdleTimer = setInterval(async () => {
      const mins = store.settings.batteryPower.btIdleOffMinutes;
      if (mins <= 0) return;
      const bt = manager.getBluetoothIdleController();
      if (bt && bt.idleSeconds >= mins * 60) {
        const ok = await winHelper.disconnectBluetoothMac(bt.macAddress);
        if (ok) {
          showDesktopNotice(
            'DualSense 蓝牙已自动休眠',
            `手柄已闲置超过 ${mins} 分钟，已自动断开蓝牙以节省电量。`
          );
        }
      }
    }, 10000);

    const initial = getActiveProfile();
    applyDspIfChanged(initial.audioDsp);
    manager.start(initial, store.settings.autoApplyProfile);
  });

  app.on('before-quit', () => {
    isQuitting = true;
    flushSaveStore();
    if (btIdleTimer) clearInterval(btIdleTimer);
    touchpadMouse.reset(winHelper);
    btWiredBridge.stop().catch(() => {});
    winHelper.stop();
    manager.stop();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !store.settings.minimizeToTray) {
      app.quit();
    }
  });
}
