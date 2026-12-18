import React, { useEffect, useState } from 'react';
import {
  AppWindow,
  ArrowLeftRight,
  BatteryWarning,
  BluetoothOff,
  FolderSearch,
  Mic,
  MousePointer2,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  AppSettings,
  AudioEndpointInfo,
  AutoProfileRule,
  ControllerDeviceInfo,
  ControllerProfile,
  ForegroundAppInfo,
  RunningAppInfo,
} from '../types';
import { FluentBadge, FluentSliderRow, FluentToggle, PageHeader } from './FluentUI';

interface SmartAssistantViewProps {
  devices: ControllerDeviceInfo[];
  batteryPercent: number;
  profiles: ControllerProfile[];
  settings: AppSettings;
  foregroundApp: ForegroundAppInfo;
  autoProfileMatchedRuleId: string | null;
  touchpadMousePaused: boolean;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
}

export const SmartAssistantView: React.FC<SmartAssistantViewProps> = React.memo(({
  devices,
  batteryPercent,
  profiles,
  settings,
  foregroundApp,
  autoProfileMatchedRuleId,
  touchpadMousePaused,
  onUpdateSettings,
}) => {
  const [audioDevices, setAudioDevices] = useState<AudioEndpointInfo[]>([]);
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [newExe, setNewExe] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newProfileId, setNewProfileId] = useState(profiles[0]?.id ?? '');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3000);
  };

  const refreshAudio = async () => {
    const list = await window.dualsense.listAudioDevices();
    setAudioDevices(list);
  };

  const refreshApps = async () => {
    const list = await window.dualsense.listRunningApps();
    setRunningApps(list);
  };

  useEffect(() => {
    refreshAudio();
    refreshApps();
  }, []);

  const handleSwitchAudio = async (dev: AudioEndpointInfo) => {
    const ok = await window.dualsense.setDefaultAudioDevice(dev.id);
    if (ok) {
      showToast('ok', `已切换系统默认播放设备：${dev.name}`);
      refreshAudio();
    } else {
      showToast('err', '切换音频设备失败');
    }
  };

  const handleToggleDsAudio = async () => {
    const res = await window.dualsense.toggleDualSenseAudio();
    if (res.ok) {
      showToast('ok', `已切换播放设备至：${res.switchedTo}`);
      refreshAudio();
    } else {
      showToast('err', res.error || '切换失败');
    }
  };

  const handleAddRule = () => {
    const exe = newExe.trim();
    if (!exe) return;
    const rule: AutoProfileRule = {
      id: `rule-${Date.now()}`,
      exeName: exe.endsWith('.exe') ? exe : `${exe}.exe`,
      label: newLabel.trim() || exe.replace(/\.exe$/i, ''),
      profileId: newProfileId || profiles[0].id,
      enabled: true,
    };
    onUpdateSettings({
      autoProfileRules: [...settings.autoProfileRules, rule],
    });
    setNewExe('');
    setNewLabel('');
    showToast('ok', `已绑定进程 ${rule.exeName}`);
  };

  const handleBrowseExe = async () => {
    const res = await window.dualsense.browseExeFile();
    if (res.ok && res.exeName) {
      setNewExe(res.exeName);
      if (!newLabel) setNewLabel(res.exeName.replace(/\.exe$/i, ''));
    }
  };

  const handlePowerOffBt = async () => {
    const res = await window.dualsense.powerOffBluetooth();
    if (res.ok) {
      showToast('ok', '已发送蓝牙关机断连指令');
    } else {
      showToast('err', res.error || '当前未检测到蓝牙连接的 DualSense');
    }
  };

  const hasBt = devices.some((d) => d.connection === 'bluetooth');
  const currentDefaultAudio = audioDevices.find((d) => d.isDefault);

  return (
    <div className="space-y-4">
      <PageHeader
        title="智能助手"
        subtitle="解决 PC 使用 DualSense 的高频痛点：音频防抢占、按游戏自动切换、触控板鼠标与蓝牙省电"
      />

      {toast && (
        <div
          className={`px-4 py-2.5 rounded-[6px] text-xs font-medium border ${
            toast.type === 'ok'
              ? 'bg-[#6ccb5f]/15 border-[#6ccb5f]/40 text-[#9be892]'
              : 'bg-[#ff99a4]/15 border-[#ff99a4]/40 text-[#ffb3bc]'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Row 1: Audio Anti-Hijack + Bluetooth Power & Battery Guard */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* 1. Audio Guard & Quick Switcher */}
        <div className="xl:col-span-7 fluent-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#60cdff]" /> 音频防抢占守护 & 一键输出切换
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                插上 USB 线时自动切回主耳机/音箱，支持一键秒切 DualSense 4 声道外放
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleToggleDsAudio}
                className="fluent-btn-accent px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {currentDefaultAudio?.isDualSense ? '切回主耳机/音箱' : '切至 DS5 外放'}
              </button>
              <button
                onClick={refreshAudio}
                className="fluent-btn p-1.5 cursor-pointer"
                title="刷新音频设备"
              >
                <RefreshCw className="w-3.5 h-3.5 text-zinc-300" />
              </button>
            </div>
          </div>

          <div className="fluent-subcard p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-white flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#60cdff]" /> 插入 USB 时自动防抢占（锁定回主音频）
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  每次插入手柄线 1.8 秒后自动将系统默认播放切回下方指定的主设备
                </div>
              </div>
              <FluentToggle
                checked={settings.audioGuard.preventHijackOnUsbConnect}
                onChange={(checked) =>
                  onUpdateSettings({
                    audioGuard: {
                      ...settings.audioGuard,
                      preventHijackOnUsbConnect: checked,
                    },
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-white/[0.06]">
              <div>
                <div className="text-xs font-medium text-white flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-[#fb923c]" /> 手柄实体静音键同步控制 Windows 麦克风与橙灯
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  按下手柄底部静音键即时静音/恢复系统麦克风，单次同步点亮/熄灭橙色静音灯（零闪灯）
                </div>
              </div>
              <FluentToggle
                checked={settings.micMuteButtonEnabled ?? true}
                onChange={(checked) =>
                  onUpdateSettings({
                    micMuteButtonEnabled: checked,
                  })
                }
              />
            </div>

            <div className="flex items-center gap-2.5 pt-2.5 border-t border-white/[0.06]">
              <span className="text-xs text-zinc-400 shrink-0">主音频设备</span>
              <select
                value={settings.audioGuard.primaryAudioDeviceId || ''}
                onChange={(e) => {
                  const dev = audioDevices.find((d) => d.id === e.target.value);
                  onUpdateSettings({
                    audioGuard: {
                      ...settings.audioGuard,
                      primaryAudioDeviceId: dev?.id ?? null,
                      primaryAudioDeviceName: dev?.name ?? null,
                    },
                  });
                }}
                className="flex-1 px-2.5 py-1.5 text-xs"
              >
                <option value="">-- 请选择你的日常耳机或音箱 --</option>
                {audioDevices
                  .filter((d) => !d.isDualSense)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-zinc-400">点击任意设备立即切换 Windows 默认播放输出：</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {audioDevices.map((dev) => (
                <button
                  key={dev.id}
                  onClick={() => handleSwitchAudio(dev)}
                  className={`p-2.5 rounded-[6px] border text-left text-xs transition flex items-center justify-between gap-2 cursor-pointer ${
                    dev.isDefault
                      ? 'bg-[#60cdff]/12 border-[#60cdff]/50 text-white font-medium'
                      : 'bg-white/[0.025] border-white/[0.06] text-zinc-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="truncate">{dev.name}</span>
                  {dev.isDefault && <FluentBadge tone="accent">当前</FluentBadge>}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Bluetooth Power & Battery Guard */}
        <div className="xl:col-span-5 fluent-card p-5 space-y-4">
          <div>
            <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
              <BatteryWarning className="w-4 h-4 text-[#fce100]" /> 蓝牙省电 & 低电量管家
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              免长按 PS 键 10 秒，支持一键断电、纯蓝牙闲置休眠与低电量系统提醒
            </p>
          </div>

          <div className="fluent-subcard p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">蓝牙手柄一键关机</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                {hasBt ? '已检测到蓝牙通道，点击即刻断电' : '当前未检测到蓝牙通道（拔线连蓝牙后可用）'}
              </div>
            </div>
            <button
              onClick={handlePowerOffBt}
              disabled={!hasBt}
              className="fluent-btn px-3 py-1.5 text-xs text-[#60cdff] disabled:opacity-40 flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <BluetoothOff className="w-3.5 h-3.5" /> 立即关机
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-200 font-medium">蓝牙纯无线闲置自动关机</span>
              <span className="text-[#60cdff] font-mono">
                {settings.batteryPower.btIdleOffMinutes === 0
                  ? '已关闭'
                  : `${settings.batteryPower.btIdleOffMinutes} 分钟无操作`}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[0, 5, 10, 15, 30].map((m) => (
                <button
                  key={m}
                  onClick={() =>
                    onUpdateSettings({
                      batteryPower: { ...settings.batteryPower, btIdleOffMinutes: m },
                    })
                  }
                  className={`py-1.5 rounded-[5px] text-xs font-medium transition cursor-pointer ${
                    settings.batteryPower.btIdleOffMinutes === m ? 'fluent-btn-accent' : 'fluent-btn'
                  }`}
                >
                  {m === 0 ? '关闭' : `${m}分`}
                </button>
              ))}
            </div>
          </div>

          <div className="fluent-subcard p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-white">低电量桌面通知提醒</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  电池供电低于阈值时自动提醒（当前：{batteryPercent}%）
                </div>
              </div>
              <FluentToggle
                checked={settings.batteryPower.lowBatteryAlertEnabled}
                onChange={(checked) =>
                  onUpdateSettings({
                    batteryPower: {
                      ...settings.batteryPower,
                      lowBatteryAlertEnabled: checked,
                    },
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
              <span className="text-xs text-zinc-400">提醒电量阈值</span>
              <div className="flex gap-1.5">
                {[15, 20, 30].map((pct) => (
                  <button
                    key={pct}
                    onClick={() =>
                      onUpdateSettings({
                        batteryPower: { ...settings.batteryPower, lowBatteryThreshold: pct },
                      })
                    }
                    className={`px-2.5 py-1 rounded-[5px] text-xs font-mono transition cursor-pointer ${
                      settings.batteryPower.lowBatteryThreshold === pct ? 'fluent-btn-accent' : 'fluent-btn'
                    }`}
                  >
                    ≤ {pct}%
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Touchpad-to-Mouse + Per-Game Auto-Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* 3. Touchpad-to-Mouse */}
        <div className="xl:col-span-5 fluent-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
                <MousePointer2 className="w-4 h-4 text-[#60cdff]" /> 触控板无线桌面鼠标
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                单指移光标 · 轻点/按压左键 · 双指轻点右键 · 双指滚轮
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {settings.touchpadMouse.enabled && touchpadMousePaused && (
                <FluentBadge tone="caution">全屏暂停</FluentBadge>
              )}
              <FluentToggle
                checked={settings.touchpadMouse.enabled}
                onChange={(checked) =>
                  onUpdateSettings({
                    touchpadMouse: {
                      ...settings.touchpadMouse,
                      enabled: checked,
                    },
                  })
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs text-zinc-300 font-medium">触发方式（游戏防误触核心设置）</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'holdCreate', label: '按住 Create', sub: '游戏防误触推荐' },
                  { id: 'holdL1', label: '按住 L1', sub: '单手便捷' },
                  { id: 'always', label: '直接滑动', sub: '纯桌面/看视频' },
                ] as const
              ).map((m) => {
                const cur = settings.touchpadMouse.activationMode || 'holdCreate';
                const active = cur === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() =>
                      onUpdateSettings({
                        touchpadMouse: { ...settings.touchpadMouse, activationMode: m.id },
                      })
                    }
                    className={`relative p-2.5 rounded-[6px] border text-left transition cursor-pointer ${
                      active
                        ? 'bg-[#60cdff]/12 border-[#60cdff]/50 text-white'
                        : 'bg-white/[0.025] border-white/[0.06] text-zinc-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#60cdff]" />
                    )}
                    <div className="text-[11.5px] font-semibold">{m.label}</div>
                    <div className="text-[10.5px] text-zinc-400 mt-0.5">{m.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <FluentSliderRow
              label="指针移动灵敏度"
              value={settings.touchpadMouse.sensitivity}
              min={0.4}
              max={3.0}
              step={0.1}
              displayValue={`${settings.touchpadMouse.sensitivity.toFixed(1)}×`}
              onChange={(v) =>
                onUpdateSettings({
                  touchpadMouse: { ...settings.touchpadMouse, sensitivity: v },
                })
              }
            />
            <FluentSliderRow
              label="双指滚轮速度"
              value={settings.touchpadMouse.scrollSpeed}
              min={0.4}
              max={3.0}
              step={0.1}
              displayValue={`${settings.touchpadMouse.scrollSpeed.toFixed(1)}×`}
              onChange={(v) =>
                onUpdateSettings({
                  touchpadMouse: { ...settings.touchpadMouse, scrollSpeed: v },
                })
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { key: 'tapToClick', label: '轻触点击（左/右）' },
              { key: 'naturalScroll', label: '反转滚轮（自然滚动）' },
              { key: 'pauseInFullscreen', label: '全屏/游戏自动暂停' },
              { key: 'shortcutEnabled', label: 'Create+Options 开关' },
            ].map((item) => {
              const k = item.key as keyof typeof settings.touchpadMouse;
              return (
                <div
                  key={item.key}
                  className="fluent-subcard p-2.5 flex items-center justify-between gap-2"
                >
                  <span className="text-[11.5px] text-zinc-200">{item.label}</span>
                  <FluentToggle
                    checked={Boolean(settings.touchpadMouse[k])}
                    onChange={(checked) =>
                      onUpdateSettings({
                        touchpadMouse: { ...settings.touchpadMouse, [k]: checked },
                      })
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Per-Game Auto-Profile Switcher */}
        <div className="xl:col-span-7 fluent-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#60cdff]" /> 按游戏进程自动切换配置
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                识别前台游戏自动切入对应扳机与 Bose/杜比音效，切回桌面自动还原默认配置
              </p>
            </div>
            <FluentToggle
              checked={settings.autoProfileEnabled}
              onChange={(checked) => onUpdateSettings({ autoProfileEnabled: checked })}
              label="启用自动切换"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="fluent-subcard p-2.5 flex items-center justify-between gap-2">
              <span className="text-zinc-400 flex items-center gap-1.5 shrink-0">
                <AppWindow className="w-3.5 h-3.5 text-[#60cdff]" /> 当前前台
              </span>
              <span className="font-mono text-[#60cdff] truncate" title={foregroundApp.title}>
                {foregroundApp.exe || '检测中...'}
                {foregroundApp.fullscreen ? ' (全屏)' : ''}
              </span>
            </div>

            <div className="fluent-subcard p-2.5 flex items-center justify-between gap-2">
              <span className="text-zinc-400 shrink-0">未匹配恢复</span>
              <select
                value={settings.autoProfileFallbackId}
                onChange={(e) => onUpdateSettings({ autoProfileFallbackId: e.target.value })}
                className="flex-1 px-2 py-0.5 text-xs"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="fluent-subcard p-3.5 space-y-2.5">
            <div className="flex items-center gap-2">
              <select
                value=""
                onChange={(e) => {
                  const chosen = runningApps.find((a) => a.exe === e.target.value);
                  if (chosen) {
                    setNewExe(chosen.exe);
                    setNewLabel(chosen.title.slice(0, 24) || chosen.exe.replace(/\.exe$/i, ''));
                  }
                }}
                className="flex-1 px-2.5 py-1.5 text-xs"
              >
                <option value="">从当前打开的窗口/游戏中快速选取...</option>
                {runningApps.map((a) => (
                  <option key={a.exe} value={a.exe}>
                    {a.exe} — {a.title.slice(0, 35)}
                  </option>
                ))}
              </select>
              <button onClick={refreshApps} className="fluent-btn p-1.5 cursor-pointer" title="刷新运行中的程序">
                <RefreshCw className="w-3.5 h-3.5 text-zinc-300" />
              </button>
              <button
                onClick={handleBrowseExe}
                className="fluent-btn px-2.5 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
              >
                <FolderSearch className="w-3.5 h-3.5 text-[#60cdff]" /> 浏览 .exe
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="进程名（如 Cyberpunk2077.exe）"
                value={newExe}
                onChange={(e) => setNewExe(e.target.value)}
                className="sm:col-span-5 px-3 py-1.5 text-xs font-mono placeholder:text-zinc-500"
              />
              <select
                value={newProfileId}
                onChange={(e) => setNewProfileId(e.target.value)}
                className="sm:col-span-4 px-2.5 py-1.5 text-xs"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    切至：{p.name}
                  </option>
                ))}
              </select>
              <button
                onClick={handleAddRule}
                disabled={!newExe.trim()}
                className="sm:col-span-3 fluent-btn-accent px-3 py-1.5 text-xs disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> 添加绑定
              </button>
            </div>
          </div>

          {settings.autoProfileRules.length === 0 ? (
            <div className="text-xs text-zinc-500 py-5 text-center border border-dashed border-white/[0.1] rounded-[6px]">
              尚未添加游戏自动切换规则。上方可直接挑选运行中的程序或浏览 <span className="font-mono">.exe</span>。
            </div>
          ) : (
            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {settings.autoProfileRules.map((rule) => {
                const isMatched = autoProfileMatchedRuleId === rule.id;
                const targetProf = profiles.find((p) => p.id === rule.profileId);
                return (
                  <div
                    key={rule.id}
                    className={`p-2.5 rounded-[6px] border flex items-center justify-between gap-2 text-xs ${
                      isMatched
                        ? 'bg-[#60cdff]/12 border-[#60cdff]/50'
                        : 'bg-white/[0.025] border-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FluentToggle
                        checked={rule.enabled}
                        onChange={(checked) =>
                          onUpdateSettings({
                            autoProfileRules: settings.autoProfileRules.map((r) =>
                              r.id === rule.id ? { ...r, enabled: checked } : r
                            ),
                          })
                        }
                      />
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-white flex items-center gap-2 truncate">
                          <span>{rule.exeName}</span>
                          {isMatched && <FluentBadge tone="success">生效中</FluentBadge>}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          自动切换 → <span className="text-[#60cdff]">{targetProf?.name || '默认'}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        onUpdateSettings({
                          autoProfileRules: settings.autoProfileRules.filter((r) => r.id !== rule.id),
                        })
                      }
                      className="p-1.5 rounded-[5px] text-zinc-400 hover:text-[#ff99a4] hover:bg-white/[0.05] cursor-pointer"
                      title="删除规则"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
