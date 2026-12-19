import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  Battery,
  BatteryCharging,
  Bluetooth,
  Cpu,
  Headphones,
  Mic,
  MicOff,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Usb,
  Vibrate,
  Wifi,
} from 'lucide-react';
import { BtWiredBridgeStatus, ControllerDeviceInfo, ControllerInputState, ControllerProfile } from '../types';
import { ControllerSVG } from './ControllerSVG';
import { FluentBadge, PageHeader } from './FluentUI';

interface DashboardViewProps {
  devices: ControllerDeviceInfo[];
  selectedDeviceId: string | null;
  activeDevice: ControllerDeviceInfo | null;
  inputState: ControllerInputState | null;
  profiles: ControllerProfile[];
  activeProfile: ControllerProfile;
  micMuted: boolean;
  btWiredStatus?: BtWiredBridgeStatus;
  onSelectDevice: (id: string) => void;
  onRefreshDevices: () => void;
  onSelectProfile: (id: string) => void;
  onNavigate: (tab: string) => void;
}

const BATTERY_LABELS: Record<string, string> = {
  charging: '充电中',
  full: '已充满',
  discharging: '电池供电',
  error: '电池异常',
  unknown: '状态未知',
};

export const DashboardView: React.FC<DashboardViewProps> = React.memo(({
  devices,
  selectedDeviceId,
  activeDevice,
  inputState,
  profiles,
  activeProfile,
  micMuted,
  btWiredStatus,
  onSelectDevice,
  onRefreshDevices,
  onSelectProfile,
  onNavigate,
}) => {
  const batteryPct = inputState?.battery.percent ?? 0;
  const batteryState = inputState?.battery.state ?? 'unknown';

  return (
    <div className="space-y-4">
      <PageHeader
        title="设备总览"
        subtitle="实时查看 DualSense 连接状态、固件遥测并快速切换配置文件"
        right={
          <button
            onClick={onRefreshDevices}
            className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#60cdff]" /> 重新扫描设备
          </button>
        }
      />

      {/* Hero Hardware Card */}
      <div className="fluent-card p-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-center">
        <div className="xl:col-span-6 flex flex-col items-center">
          <ControllerSVG inputState={inputState} micMuted={micMuted} />
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => window.dualsense.locateController()}
              disabled={!activeDevice}
              className="fluent-btn-accent px-3.5 py-1.5 text-xs disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" /> 定位手柄
            </button>
            <button
              onClick={() => window.dualsense.testRumble(180, 180, 420)}
              disabled={!activeDevice}
              className="fluent-btn px-3.5 py-1.5 text-xs disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              <Vibrate className="w-3.5 h-3.5 text-[#60cdff]" /> 震动测试
            </button>
            <button
              onClick={() => window.dualsense.resetTriggers()}
              disabled={!activeDevice}
              className="fluent-btn px-3.5 py-1.5 text-xs disabled:opacity-40 flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-zinc-300" /> 释放扳机
            </button>
            <button
              onClick={() => window.dualsense.toggleDualSenseAudio()}
              className="fluent-btn px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#60cdff]" /> 切换 主音频 / DS5外放
            </button>
            <button
              onClick={() => window.dualsense.toggleMicMute()}
              className={`fluent-btn px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                micMuted ? 'border-[#f97316]/50 text-[#fdba74] bg-[#f97316]/12' : ''
              }`}
              title="也可直接按手柄底部的实体静音键切换"
            >
              {micMuted ? (
                <>
                  <MicOff className="w-3.5 h-3.5 text-[#fb923c]" /> 麦克风已静音
                </>
              ) : (
                <>
                  <Mic className="w-3.5 h-3.5 text-[#6ccb5f]" /> 麦克风开启
                </>
              )}
            </button>
            <button
              onClick={() => onNavigate('tester')}
              className="fluent-btn px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-[#6ccb5f]" /> 按键检测
            </button>
          </div>
        </div>

        {/* Telemetry Details */}
        <div className="xl:col-span-6 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                {activeDevice ? (
                  <FluentBadge tone="success">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#6ccb5f]" /> 已连接
                  </FluentBadge>
                ) : (
                  <FluentBadge tone="caution">等待连接</FluentBadge>
                )}
                {activeDevice && (
                  <FluentBadge tone="accent">
                    {activeDevice.connection === 'usb' ? (
                      <>
                        <Usb className="w-3 h-3" /> USB 有线
                      </>
                    ) : btWiredStatus?.active ? (
                      <>
                        <Bluetooth className="w-3 h-3" /> 蓝牙 · 模拟有线 {btWiredStatus.pollingRateHz}Hz
                      </>
                    ) : (
                      <>
                        <Bluetooth className="w-3 h-3" /> 蓝牙无线
                      </>
                    )}
                  </FluentBadge>
                )}
              </div>
              <h2 className="text-lg font-semibold text-white mt-2">
                {activeDevice ? activeDevice.productName : '请通过 USB 或蓝牙连接 DualSense'}
              </h2>
            </div>
          </div>

          {activeDevice ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="fluent-subcard p-3">
                <div className="text-zinc-400 flex items-center gap-1.5 text-[11px]">
                  {batteryState === 'charging' || batteryState === 'full' ? (
                    <BatteryCharging className="w-3.5 h-3.5 text-[#6ccb5f]" />
                  ) : (
                    <Battery className="w-3.5 h-3.5 text-[#60cdff]" />
                  )}
                  电池电量
                </div>
                <div className="mt-1.5 font-semibold text-[15px] text-white tabular-nums">
                  {batteryPct}%
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">{BATTERY_LABELS[batteryState]}</div>
              </div>

              <div className="fluent-subcard p-3">
                <div className="text-zinc-400 flex items-center gap-1.5 text-[11px]">
                  <Activity className="w-3.5 h-3.5 text-[#60cdff]" /> 实时回报率
                </div>
                <div className="mt-1.5 font-semibold text-[15px] text-[#60cdff] font-mono tabular-nums">
                  {inputState?.pollingRateHz ?? 0} Hz
                </div>
                <div className="text-[11px] text-zinc-400 font-mono mt-0.5 tabular-nums">
                  {inputState?.avgIntervalMs ?? 0} ms · 抖动 {inputState?.jitterMs ?? 0}ms
                </div>
              </div>

              <div className="fluent-subcard p-3">
                <div className="text-zinc-400 flex items-center gap-1.5 text-[11px]">
                  <Headphones className="w-3.5 h-3.5 text-zinc-300" /> 3.5mm 音频口
                </div>
                <div className="mt-1.5 font-semibold text-[14px] text-white">
                  {inputState?.audio.headphonePlugged ? '耳机已接入' : '手柄外放'}
                </div>
                <div className="text-[11px] text-zinc-400 font-mono mt-0.5">
                  硬件 {activeDevice.hardwareVersion}
                </div>
              </div>

              <div className="fluent-subcard p-3 sm:col-span-2">
                <div className="text-zinc-400 flex items-center gap-1.5 text-[11px]">
                  <Cpu className="w-3.5 h-3.5 text-[#60cdff]" /> 固件版本与编译日期
                </div>
                <div className="mt-1 font-mono text-xs text-zinc-100 truncate">
                  {activeDevice.firmwareVersion}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  编译：{activeDevice.firmwareBuildDate}
                </div>
              </div>

              <div className="fluent-subcard p-3">
                <div className="text-zinc-400 flex items-center gap-1.5 text-[11px]">
                  <Wifi className="w-3.5 h-3.5 text-zinc-300" /> 蓝牙 MAC
                </div>
                <div className="mt-1.5 font-mono text-[11.5px] text-zinc-100">
                  {activeDevice.macAddress}
                </div>
                {activeDevice.sharedMacPeerIds.length > 0 && (
                  <div className="text-[10.5px] text-[#60cdff] mt-0.5">双通道在线</div>
                )}
              </div>
            </div>
          ) : (
            <div className="fluent-subcard p-4 text-xs text-zinc-400 space-y-1.5">
              <p className="text-zinc-200 font-medium">支持即插即用免驱识别：</p>
              <p>• USB Type-C 有线直连：支持 1000Hz 超频与 4 声道 Bose / 杜比触觉音频。</p>
              <p>• 蓝牙无线配对：自动激活 0x31 扩展报告，支持自适应扳机、六轴陀螺仪与闲置省电关机。</p>
            </div>
          )}
        </div>
      </div>

      {/* Bottom 2-Column Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Connected Transports */}
        <div className="lg:col-span-5 fluent-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold text-white">
              已连接控制器 ({devices.length})
            </h3>
            <span className="text-[11px] text-zinc-400">支持 USB + 蓝牙热插拔</span>
          </div>

          {devices.length === 0 ? (
            <div className="text-xs text-zinc-500 py-8 text-center">暂无已连接的 DualSense</div>
          ) : (
            <div className="space-y-2">
              {devices.map((dev) => {
                const selected = dev.id === selectedDeviceId;
                return (
                  <button
                    key={dev.id}
                    onClick={() => onSelectDevice(dev.id)}
                    className={`w-full text-left p-3 rounded-[6px] border transition cursor-pointer flex items-center justify-between ${
                      selected
                        ? 'bg-[#60cdff]/10 border-[#60cdff]/45'
                        : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-[6px] flex items-center justify-center shrink-0 ${
                          dev.connection === 'usb'
                            ? 'bg-[#60cdff]/15 text-[#60cdff]'
                            : 'bg-indigo-400/15 text-indigo-300'
                        }`}
                      >
                        {dev.connection === 'usb' ? (
                          <Usb className="w-4 h-4" />
                        ) : (
                          <Bluetooth className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white flex items-center gap-2">
                          <span>{dev.isEdge ? 'DualSense Edge' : 'DualSense'}</span>
                          <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-200 font-normal">
                            {dev.connection === 'usb' ? 'USB 有线' : '蓝牙'}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono mt-0.5 truncate">
                          {dev.macAddress} · {dev.firmwareVersion.split(' ')[0]}
                        </div>
                      </div>
                    </div>
                    {selected && <FluentBadge tone="accent">当前</FluentBadge>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Profiles */}
        <div className="lg:col-span-7 fluent-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#60cdff]" /> 快速切换配置文件
            </h3>
            <button
              onClick={() => onNavigate('profiles')}
              className="text-xs text-[#60cdff] hover:underline cursor-pointer"
            >
              管理全部配置
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {profiles.map((p) => {
              const isActive = p.id === activeProfile.id;
              return (
                <button
                  key={p.id}
                  onClick={() => onSelectProfile(p.id)}
                  className={`text-left p-3 rounded-[6px] border transition cursor-pointer ${
                    isActive
                      ? 'bg-[#60cdff]/12 border-[#60cdff]/50'
                      : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-white truncate">{p.name}</span>
                    {isActive && <FluentBadge tone="accent">使用中</FluentBadge>}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">{p.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});
