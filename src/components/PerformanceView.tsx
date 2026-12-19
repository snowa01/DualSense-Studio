import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Gauge,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sliders,
  Square,
  Trash2,
  Usb,
  Vibrate,
  Volume2,
} from 'lucide-react';
import {
  AppSettings,
  BtWiredBridgeStatus,
  ControllerDeviceInfo,
  ControllerInputState,
  ControllerProfile,
  CurveType,
  HapticsConfig,
  PollingRateStatus,
  PollingRateTarget,
  StickTuningConfig,
} from '../types';
import { FluentBadge, FluentSliderRow, FluentToggle, PageHeader } from './FluentUI';

interface PerformanceViewProps {
  activeDevice: ControllerDeviceInfo | null;
  profile: ControllerProfile;
  inputState: ControllerInputState | null;
  settings: AppSettings;
  btWiredStatus: BtWiredBridgeStatus;
  onChangeProfile: (next: ControllerProfile) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
}

const POLLING_OPTIONS: {
  target: PollingRateTarget;
  label: string;
  interval: string;
  badge?: string;
  desc: string;
}[] = [
  { target: 125, label: '125 Hz', interval: '8.0 ms', desc: '低负载兼容模式' },
  { target: 'default', label: '250 Hz (默认)', interval: '4.0 ms', desc: 'DS5 原生出厂默认' },
  { target: 500, label: '500 Hz', interval: '2.0 ms', desc: '高稳定低延迟备选' },
  {
    target: 1000,
    label: '1000 Hz',
    interval: '1.0 ms',
    badge: '推荐甜点',
    desc: '与 Edge 精英版同级 1ms 响应',
  },
];

const CURVES: { id: CurveType; label: string; desc: string }[] = [
  { id: 'linear', label: '线性', desc: '1:1 原始映射' },
  { id: 'precise', label: '精准微操', desc: '小幅慢速利于瞄准' },
  { id: 'aggressive', label: '激进快响', desc: '快速拉满转向' },
  { id: 'sCurve', label: 'S 型平滑', desc: '起止柔和中段灵敏' },
];

function evalCurve(x: number, inner: number, outer: number, curve: CurveType): number {
  const i = inner / 100;
  const o = Math.max(i + 0.1, outer / 100);
  if (x <= i) return 0;
  let t = Math.min(1, (x - i) / (o - i));
  if (curve === 'precise') t = Math.pow(t, 1.8);
  else if (curve === 'aggressive') t = Math.pow(t, 0.65);
  else if (curve === 'sCurve') t = t * t * (3 - 2 * t);
  return t;
}

const CurveGraph: React.FC<{
  inner: number;
  outer: number;
  curve: CurveType;
  liveMag: number;
}> = React.memo(({ inner, outer, curve, liveMag }) => {
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = i / 40;
    const y = evalCurve(x, inner, outer, curve);
    const sx = 18 + x * 184;
    const sy = 112 - y * 96;
    pts.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
  }
  const liveX = Math.min(1, liveMag);
  const liveY = evalCurve(liveX, inner, outer, curve);

  return (
    <svg
      viewBox="0 0 220 128"
      className="w-full h-32 bg-[#14171d] rounded-[6px] border border-white/[0.06]"
    >
      <line x1="18" y1="112" x2="202" y2="16" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" strokeWidth="1" />
      <rect x="18" y="16" width={(inner / 100) * 184} height="96" fill="rgba(255,153,164,0.12)" />
      <rect
        x={18 + (outer / 100) * 184}
        y="16"
        width={((100 - outer) / 100) * 184}
        height="96"
        fill="rgba(96,205,255,0.10)"
      />
      <polyline fill="none" stroke="#60cdff" strokeWidth="2.2" points={pts.join(' ')} />
      <circle cx={18 + liveX * 184} cy={112 - liveY * 96} r="4.2" fill="#6ccb5f" stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );
});

export const PerformanceView: React.FC<PerformanceViewProps> = React.memo(({
  activeDevice,
  profile,
  inputState,
  settings,
  btWiredStatus,
  onChangeProfile,
  onUpdateSettings,
}) => {
  const [pollStatus, setPollStatus] = useState<PollingRateStatus | null>(null);
  const [pollBusy, setPollBusy] = useState(false);
  const [pollMessage, setPollMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshPollStatus = async () => {
    const st = await window.dualsense.getPollingRateStatus();
    setPollStatus(st);
  };

  useEffect(() => {
    refreshPollStatus();
  }, [activeDevice?.id]);

  const handleSetPollingRate = async (target: PollingRateTarget) => {
    setPollBusy(true);
    setPollMessage(null);
    try {
      const res = await window.dualsense.setPollingRate(target);
      setPollStatus(res.status);
      if (res.ok) {
        setPollMessage({
          type: 'ok',
          text:
            target === 'default'
              ? '已恢复 DualSense 默认 USB 回报率（250Hz / 4ms）'
              : `已切换至 ${target} Hz（USB 设备已自动重连生效）`,
        });
      } else {
        setPollMessage({ type: 'err', text: res.error || '设置失败，请确认已用 USB 有线连接并同意管理员权限' });
      }
    } finally {
      setPollBusy(false);
    }
  };

  const handleUninstallDriver = async () => {
    setPollBusy(true);
    setPollMessage(null);
    try {
      const res = await window.dualsense.uninstallPollingDriver();
      setPollStatus(res.status);
      if (res.ok) {
        setPollMessage({ type: 'ok', text: '已解除过滤并彻底卸载 hidusbf 驱动，手柄恢复原生 250Hz' });
      } else {
        setPollMessage({ type: 'err', text: res.error || '卸载失败' });
      }
    } finally {
      setPollBusy(false);
    }
  };

  const updateHaptics = (patch: Partial<HapticsConfig>) => {
    onChangeProfile({
      ...profile,
      haptics: { ...profile.haptics, ...patch },
    });
  };

  const updateTuning = (patch: Partial<StickTuningConfig>) => {
    onChangeProfile({
      ...profile,
      tuning: { ...profile.tuning, ...patch },
    });
  };

  const leftMag = inputState ? Math.hypot(inputState.sticks.lxNorm, inputState.sticks.lyNorm) : 0;
  const rightMag = inputState ? Math.hypot(inputState.sticks.rxNorm, inputState.sticks.ryNorm) : 0;

  const isTargetSelected = (target: PollingRateTarget): boolean => {
    if (!pollStatus) return false;
    if (target === 'default') return !pollStatus.filterActive || pollStatus.configuredHz === 250;
    return pollStatus.filterActive && pollStatus.configuredHz === target;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="性能、震动与摇杆调校"
        subtitle="调整 USB 回报率超频、双马达触觉反馈、内置扬声器功放与摇杆响应曲线"
        right={
          <button
            onClick={refreshPollStatus}
            disabled={pollBusy}
            className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#60cdff] ${pollBusy ? 'animate-spin' : ''}`} />
            刷新驱动状态
          </button>
        }
      />

      {/* Section 1: USB Polling Rate Overclocking */}
      <div className="fluent-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#60cdff]" /> USB 有线回报率调节与延迟抖动监控
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              内置微软认证签名版 <span className="font-mono text-zinc-200">hidusbf (NoPatch)</span> 过滤驱动，无需重启电脑、兼容 Win11 内存完整性；推荐 <span className="text-[#60cdff] font-semibold">1000 Hz (1ms)</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {pollStatus === null ? (
              <FluentBadge tone="neutral">检测 USB 驱动状态...</FluentBadge>
            ) : pollStatus.driverInstalled ? (
              <FluentBadge tone="success">
                <ShieldCheck className="w-3.5 h-3.5" />
                {pollStatus.filterActive
                  ? `驱动已激活 (${pollStatus.configuredHz ?? '?'}Hz · bInterval=${pollStatus.bInterval})`
                  : '驱动已就绪 (默认 250Hz)'}
              </FluentBadge>
            ) : (
              <FluentBadge tone="neutral">原生模式 (未安装超频驱动)</FluentBadge>
            )}
          </div>
        </div>

        {/* 4 Frequency Selector Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {POLLING_OPTIONS.map((opt) => {
            const active = isTargetSelected(opt.target);
            return (
              <button
                key={String(opt.target)}
                onClick={() => handleSetPollingRate(opt.target)}
                disabled={pollBusy || !pollStatus?.usbCompositeInstanceId}
                className={`relative p-3.5 rounded-[6px] border text-left transition cursor-pointer disabled:opacity-45 ${
                  active
                    ? 'bg-[#60cdff]/12 border-[#60cdff]/55'
                    : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.05] hover:border-white/[0.12]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-[#60cdff]" />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold font-mono text-white">{opt.label}</span>
                  {opt.badge && <FluentBadge tone="accent">{opt.badge}</FluentBadge>}
                </div>
                <div className="text-xs font-mono text-[#60cdff] mt-1">{opt.interval}</div>
                <div className="text-[11px] text-zinc-400 mt-1">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Live Telemetry & Jitter Readouts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="fluent-subcard p-3">
            <div className="text-[11px] text-zinc-400 flex items-center gap-1">
              <Activity className="w-3 h-3 text-[#60cdff]" /> 实时回报率
            </div>
            <div className="text-[17px] font-semibold font-mono text-[#60cdff] mt-0.5 tabular-nums">
              {inputState?.pollingRateHz ?? 0} <span className="text-xs font-normal text-zinc-400">Hz</span>
            </div>
          </div>

          <div className="fluent-subcard p-3">
            <div className="text-[11px] text-zinc-400">平均轮询间隔</div>
            <div className="text-[17px] font-semibold font-mono text-white mt-0.5 tabular-nums">
              {inputState?.avgIntervalMs ?? 0} <span className="text-xs font-normal text-zinc-400">ms</span>
            </div>
          </div>

          <div className="fluent-subcard p-3">
            <div className="text-[11px] text-zinc-400">抖动标准差 (Jitter)</div>
            <div className="text-[17px] font-semibold font-mono text-[#6ccb5f] mt-0.5 tabular-nums">
              {inputState?.jitterMs ?? 0} <span className="text-xs font-normal text-zinc-400">ms</span>
            </div>
          </div>

          <div className="fluent-subcard p-3">
            <div className="text-[11px] text-zinc-400">最小 / 最大间隔</div>
            <div className="text-sm font-semibold font-mono text-zinc-200 mt-1.5 tabular-nums">
              {inputState?.minIntervalMs ?? 0} ~ {inputState?.maxIntervalMs ?? 0} ms
            </div>
          </div>
        </div>

        {/* Status Message & Uninstall Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="text-xs">
            {pollMessage ? (
              <span className={pollMessage.type === 'ok' ? 'text-[#6ccb5f]' : 'text-[#ff99a4]'}>
                {pollMessage.text}
              </span>
            ) : pollStatus === null ? (
              <span className="text-zinc-500">正在读取 DualSense USB 过滤驱动状态...</span>
            ) : !pollStatus.usbCompositeInstanceId ? (
              <span className="text-[#fce100]">
                当前未检测到 USB 有线连接的 DualSense（蓝牙无线模式不可超频）
              </span>
            ) : (
              <span className="text-zinc-400">
                建议直插主板后置 USB 口；不建议超至 8000Hz（会产生重复包并升高 CPU 占用）。
              </span>
            )}
          </div>

          {pollStatus?.driverInstalled && (
            <button
              onClick={handleUninstallDriver}
              disabled={pollBusy}
              className="fluent-btn px-3 py-1.5 text-xs text-[#ff99a4] hover:bg-[#ff99a4]/10 disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> 恢复默认并卸载超频驱动
            </button>
          )}
        </div>
      </div>

      {/* Section 1.5: Bluetooth -> Virtual Wired USB DualSense Bridge (USB/IP + HidHide + 500Hz) */}
      <div className="fluent-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
              <Bluetooth className="w-4 h-4 text-[#60cdff]" /> 蓝牙模拟有线 USB 模式（虚拟有线 DualSense）
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              通过本地 <span className="font-mono text-zinc-200">USB/IP</span> 内核虚拟总线，让 Windows 与所有游戏把蓝牙连接的 DualSense 直接识别为原生有线 USB 手柄（支持原生 PS5 键位、自适应扳机与 500Hz 稳定回报）
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {btWiredStatus.active ? (
              <FluentBadge tone="success">
                <Usb className="w-3.5 h-3.5" /> 虚拟有线已挂载 (Port {btWiredStatus.virtualPort ?? 0} · {btWiredStatus.pollingRateHz}Hz)
              </FluentBadge>
            ) : btWiredStatus.attaching ? (
              <FluentBadge tone="accent">正在挂载虚拟 USB 设备...</FluentBadge>
            ) : btWiredStatus.usbipAvailable ? (
              <FluentBadge tone="neutral">USB/IP 驱动就绪（拔线连蓝牙后自动激活）</FluentBadge>
            ) : (
              <FluentBadge tone="caution">未检测到 usbip-win2 驱动</FluentBadge>
            )}
            <FluentToggle
              checked={settings.btWiredBridge?.enabled ?? true}
              onChange={(checked) =>
                onUpdateSettings({
                  btWiredBridge: {
                    ...(settings.btWiredBridge ?? { enabled: true, pollingRateHz: 500, useHidHide: true }),
                    enabled: checked,
                  },
                })
              }
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className="lg:col-span-7 grid grid-cols-3 gap-2">
            {(
              [
                { hz: 250 as const, label: '250 Hz', interval: '4.0 ms', desc: '省电稳妥' },
                { hz: 500 as const, label: '500 Hz', interval: '2.0 ms', badge: '蓝牙推荐', desc: '流畅低抖动甜点' },
                { hz: 1000 as const, label: '1000 Hz', interval: '1.0 ms', desc: '高速轮询' },
              ]
            ).map((opt) => {
              const curHz = settings.btWiredBridge?.pollingRateHz ?? 500;
              const active = curHz === opt.hz;
              return (
                <button
                  key={opt.hz}
                  onClick={() =>
                    onUpdateSettings({
                      btWiredBridge: {
                        ...(settings.btWiredBridge ?? { enabled: true, pollingRateHz: 500, useHidHide: true }),
                        pollingRateHz: opt.hz,
                      },
                    })
                  }
                  disabled={!(settings.btWiredBridge?.enabled ?? true)}
                  className={`relative p-3 rounded-[6px] border text-left transition cursor-pointer disabled:opacity-45 ${
                    active
                      ? 'bg-[#60cdff]/12 border-[#60cdff]/55'
                      : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.05]'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#60cdff]" />
                  )}
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-semibold font-mono text-white">{opt.label}</span>
                    {opt.badge && <FluentBadge tone="accent">{opt.badge}</FluentBadge>}
                  </div>
                  <div className="text-[11px] font-mono text-[#60cdff] mt-0.5">{opt.interval}</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5 fluent-subcard p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-white flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-[#6ccb5f]" /> HidHide 自动隐藏原蓝牙设备
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {btWiredStatus.hidHideAvailable
                    ? btWiredStatus.hidHidden
                      ? '已隐藏原蓝牙手柄，游戏仅识别唯一虚拟有线设备'
                      : 'HidHide 已就绪（激活桥接时自动防双输入）'
                    : '未安装 HidHide（开启可能出现游戏内双输入）'}
                </div>
              </div>
              <FluentToggle
                checked={settings.btWiredBridge?.useHidHide ?? true}
                disabled={!btWiredStatus.hidHideAvailable || !(settings.btWiredBridge?.enabled ?? true)}
                onChange={(checked) =>
                  onUpdateSettings({
                    btWiredBridge: {
                      ...(settings.btWiredBridge ?? { enabled: true, pollingRateHz: 500, useHidHide: true }),
                      useHidHide: checked,
                    },
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-white/[0.06] text-zinc-400 font-mono">
              <span>桥接统计：IN {btWiredStatus.rxCount} / OUT {btWiredStatus.txCount}</span>
              <span>{btWiredStatus.usbipAvailable ? 'usbip-win2 ✓' : 'usbip-win2 ✗'}</span>
            </div>
          </div>
        </div>

        {btWiredStatus.lastError && (
          <div className="text-xs text-[#ff99a4]">桥接状态提示：{btWiredStatus.lastError}</div>
        )}
      </div>

      {/* Section 2: Haptics / Rumble Lab + Speaker & Headphone Hardware */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 fluent-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
              <Vibrate className="w-4 h-4 text-[#60cdff]" /> 双马达震动与触觉反馈实验室
            </h3>
            <FluentToggle
              checked={profile.haptics.useV2Rumble}
              onChange={(checked) => updateHaptics({ useV2Rumble: checked })}
              label="增强触觉 V2"
            />
          </div>

          <div className="space-y-3.5">
            <FluentSliderRow
              label="左侧重低频马达 (Left Heavy)"
              value={profile.haptics.leftMotor}
              min={0}
              max={255}
              displayValue={`${Math.round((profile.haptics.leftMotor / 255) * 100)}%`}
              onChange={(v) => updateHaptics({ leftMotor: v })}
            />
            <FluentSliderRow
              label="右侧细高频马达 (Right Fine)"
              value={profile.haptics.rightMotor}
              min={0}
              max={255}
              displayValue={`${Math.round((profile.haptics.rightMotor / 255) * 100)}%`}
              onChange={(v) => updateHaptics({ rightMotor: v })}
            />
          </div>

          <div className="pt-3 border-t border-white/[0.06]">
            <div className="text-xs text-zinc-400 mb-2">一键波形震动测试</div>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {[
                { id: 'pulse', label: '脉冲' },
                { id: 'heartbeat', label: '心跳' },
                { id: 'engine', label: '引擎轰鸣' },
                { id: 'wave', label: '左右波浪' },
              ].map((pat) => (
                <button
                  key={pat.id}
                  onClick={() =>
                    window.dualsense.playRumblePattern(pat.id as 'pulse' | 'heartbeat' | 'engine' | 'wave')
                  }
                  className="fluent-btn py-2 text-xs font-medium cursor-pointer"
                >
                  {pat.label}
                </button>
              ))}
              <button
                onClick={() => {
                  window.dualsense.playRumblePattern('none');
                  window.dualsense.testRumble(0, 0);
                  updateHaptics({ leftMotor: 0, rightMotor: 0 });
                }}
                className="fluent-btn py-2 text-xs font-medium text-[#ff99a4] flex items-center justify-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3" /> 停止
              </button>
            </div>
          </div>
        </div>

        {/* Audio & Speaker Hardware Control */}
        <div className="xl:col-span-6 fluent-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[#60cdff]" /> 手柄内置扬声器与 3.5mm 耳机硬件输出
            </h3>
            <FluentBadge tone="neutral">USB 完整支持</FluentBadge>
          </div>

          <div className="space-y-3.5">
            <FluentSliderRow
              label="3.5mm 耳机输出音量"
              value={profile.haptics.headphoneVolume}
              min={0}
              max={100}
              displayValue={`${profile.haptics.headphoneVolume}%`}
              onChange={(v) => updateHaptics({ headphoneVolume: v })}
            />
            <FluentSliderRow
              label="手柄内置扬声器音量"
              value={profile.haptics.speakerVolume}
              min={0}
              max={100}
              displayValue={`${profile.haptics.speakerVolume}%`}
              onChange={(v) => updateHaptics({ speakerVolume: v })}
            />
            <FluentSliderRow
              label="扬声器硬件功放增益 (Preamp Gain)"
              hint="推荐 +9~+15dB"
              value={profile.haptics.speakerPreampGain ?? 4}
              min={0}
              max={7}
              displayValue={`+${(profile.haptics.speakerPreampGain ?? 4) * 3} dB (${profile.haptics.speakerPreampGain ?? 4}/7)`}
              onChange={(v) => updateHaptics({ speakerPreampGain: v })}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-white/[0.06]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-zinc-400 mr-1">音频路由:</span>
              {(
                [
                  { id: 'auto', label: '自动' },
                  { id: 'headphone', label: '3.5mm 耳机' },
                  { id: 'speaker', label: '手柄扬声器' },
                  { id: 'both', label: '耳机+扬声器' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => updateHaptics({ audioOutput: opt.id })}
                  className={`px-2.5 py-1 rounded-[5px] text-xs transition cursor-pointer ${
                    profile.haptics.audioOutput === opt.id
                      ? 'fluent-btn-accent'
                      : 'fluent-btn'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-zinc-400">麦克风由 Windows 原生接管</span>
          </div>
        </div>
      </div>

      {/* Section 3: Dual Stick Deadzone & Response Curve Studio */}
      <div className="fluent-card p-5 space-y-4">
        <h3 className="text-[14px] font-semibold text-white flex items-center gap-2">
          <Sliders className="w-4 h-4 text-[#60cdff]" /> 左右摇杆死区与灵敏度响应曲线调校
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left Stick */}
          <div className="fluent-subcard p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">左摇杆 (Left Stick)</span>
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                实时输出: {inputState?.sticks.lxTuned.toFixed(2) ?? '0.00'}, {inputState?.sticks.lyTuned.toFixed(2) ?? '0.00'}
              </span>
            </div>
            <CurveGraph
              inner={profile.tuning.leftInnerDeadzone}
              outer={profile.tuning.leftOuterDeadzone}
              curve={profile.tuning.leftCurve}
              liveMag={leftMag}
            />
            <div className="grid grid-cols-2 gap-3.5">
              <FluentSliderRow
                label="内死区"
                value={profile.tuning.leftInnerDeadzone}
                min={0}
                max={35}
                displayValue={`${profile.tuning.leftInnerDeadzone}%`}
                onChange={(v) => updateTuning({ leftInnerDeadzone: v })}
              />
              <FluentSliderRow
                label="外死区"
                value={profile.tuning.leftOuterDeadzone}
                min={65}
                max={100}
                displayValue={`${profile.tuning.leftOuterDeadzone}%`}
                onChange={(v) => updateTuning({ leftOuterDeadzone: v })}
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {CURVES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => updateTuning({ leftCurve: c.id })}
                  className={`py-1.5 px-2 rounded-[5px] text-[11px] font-medium transition cursor-pointer ${
                    profile.tuning.leftCurve === c.id ? 'fluent-btn-accent' : 'fluent-btn'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right Stick */}
          <div className="fluent-subcard p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">右摇杆 (Right Stick)</span>
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                实时输出: {inputState?.sticks.rxTuned.toFixed(2) ?? '0.00'}, {inputState?.sticks.ryTuned.toFixed(2) ?? '0.00'}
              </span>
            </div>
            <CurveGraph
              inner={profile.tuning.rightInnerDeadzone}
              outer={profile.tuning.rightOuterDeadzone}
              curve={profile.tuning.rightCurve}
              liveMag={rightMag}
            />
            <div className="grid grid-cols-2 gap-3.5">
              <FluentSliderRow
                label="内死区"
                value={profile.tuning.rightInnerDeadzone}
                min={0}
                max={35}
                displayValue={`${profile.tuning.rightInnerDeadzone}%`}
                onChange={(v) => updateTuning({ rightInnerDeadzone: v })}
              />
              <FluentSliderRow
                label="外死区"
                value={profile.tuning.rightOuterDeadzone}
                min={65}
                max={100}
                displayValue={`${profile.tuning.rightOuterDeadzone}%`}
                onChange={(v) => updateTuning({ rightOuterDeadzone: v })}
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {CURVES.map((c) => (
                <button
                  key={c.id}
                  onClick={() => updateTuning({ rightCurve: c.id })}
                  className={`py-1.5 px-2 rounded-[5px] text-[11px] font-medium transition cursor-pointer ${
                    profile.tuning.rightCurve === c.id ? 'fluent-btn-accent' : 'fluent-btn'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
