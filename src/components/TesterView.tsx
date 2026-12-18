import React, { useEffect, useRef, useState } from 'react';
import { Activity, CheckCircle2, Compass, Fingerprint, Lock, Play, RotateCcw, Target, Unlock } from 'lucide-react';
import { ButtonStates, ControllerInputState, ControllerProfile } from '../types';
import { ControllerSVG } from './ControllerSVG';
import { FluentBadge, PageHeader } from './FluentUI';

interface TesterViewProps {
  inputState: ControllerInputState | null;
  profile: ControllerProfile;
  micMuted?: boolean;
  locked: boolean;
  onSetLocked: (locked: boolean) => void;
}

const BUTTON_ITEMS: { key: keyof ButtonStates; label: string }[] = [
  { key: 'cross', label: '× 叉键' },
  { key: 'circle', label: '○ 圆圈' },
  { key: 'square', label: '□ 方形' },
  { key: 'triangle', label: '△ 三角' },
  { key: 'dpadUp', label: '十字 上' },
  { key: 'dpadDown', label: '十字 下' },
  { key: 'dpadLeft', label: '十字 左' },
  { key: 'dpadRight', label: '十字 右' },
  { key: 'l1', label: 'L1' },
  { key: 'r1', label: 'R1' },
  { key: 'l2Digital', label: 'L2' },
  { key: 'r2Digital', label: 'R2' },
  { key: 'l3', label: 'L3 按压' },
  { key: 'r3', label: 'R3 按压' },
  { key: 'create', label: 'Create' },
  { key: 'options', label: 'Options' },
  { key: 'ps', label: 'PS 键' },
  { key: 'touchpad', label: '触摸板按压' },
  { key: 'mute', label: '静音键' },
];

const SECTORS = 72;

const StickRadar = React.memo(function StickRadar({
  title,
  rawX,
  rawY,
  normX,
  normY,
  tunedX,
  tunedY,
  innerDeadzone,
  sectors,
  onResetCircularity,
}: {
  title: string;
  rawX: number;
  rawY: number;
  normX: number;
  normY: number;
  tunedX: number;
  tunedY: number;
  innerDeadzone: number;
  sectors: number[];
  onResetCircularity: () => void;
}) {
  const filled = sectors.filter((v) => v > 0.5);
  const avgErr =
    filled.length >= 12
      ? ((filled.reduce((acc, r) => acc + Math.abs(r - 1), 0) / filled.length) * 100).toFixed(1)
      : null;

  const drift = (Math.hypot(normX, normY) * 100).toFixed(1);

  const polygonPoints = sectors
    .map((r, i) => {
      if (r <= 0.05) return null;
      const angle = (i / SECTORS) * Math.PI * 2;
      const clamped = Math.min(1.25, r);
      const px = 90 + Math.cos(angle) * clamped * 68;
      const py = 90 + Math.sin(angle) * clamped * 68;
      return `${px.toFixed(1)},${py.toFixed(1)}`;
    })
    .filter(Boolean)
    .join(' ');

  return (
    <div className="fluent-subcard p-3.5 flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-white">{title}</span>
        <button
          onClick={onResetCircularity}
          className="text-[11px] text-zinc-400 hover:text-[#60cdff] flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" /> 重置
        </button>
      </div>

      <svg viewBox="0 0 180 180" className="w-36 h-36">
        <rect x="22" y="22" width="136" height="136" rx="6" fill="#171a21" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="90" cy="90" r="68" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeDasharray="3 3" />
        <circle
          cx="90"
          cy="90"
          r={(innerDeadzone / 100) * 68}
          fill="rgba(96,205,255,0.08)"
          stroke="rgba(96,205,255,0.45)"
          strokeWidth="1"
        />
        <line x1="90" y1="16" x2="90" y2="164" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1="16" y1="90" x2="164" y2="90" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

        {filled.length >= 6 && (
          <polygon points={polygonPoints} fill="rgba(96, 205, 255, 0.14)" stroke="#60cdff" strokeWidth="1.4" />
        )}

        <line
          x1="90"
          y1="90"
          x2={90 + normX * 68}
          y2={90 + normY * 68}
          stroke="#60cdff"
          strokeWidth="1.4"
          opacity="0.7"
        />

        <circle cx={90 + tunedX * 68} cy={90 + tunedY * 68} r="5" fill="none" stroke="#6ccb5f" strokeWidth="1.5" />
        <circle cx={90 + normX * 68} cy={90 + normY * 68} r="3.8" fill="#60cdff" />
      </svg>

      <div className="w-full grid grid-cols-2 gap-1.5 mt-2 text-[11px] font-mono tabular-nums">
        <div className="px-2 py-1 rounded bg-white/[0.04] text-zinc-300">
          X <span className="text-[#60cdff]">{normX.toFixed(3)}</span> ({rawX})
        </div>
        <div className="px-2 py-1 rounded bg-white/[0.04] text-zinc-300">
          Y <span className="text-[#60cdff]">{normY.toFixed(3)}</span> ({rawY})
        </div>
        <div className="px-2 py-1 rounded bg-white/[0.04] text-zinc-400">
          偏心 <span className="text-zinc-200">{drift}%</span>
        </div>
        <div className="px-2 py-1 rounded bg-white/[0.04] text-zinc-400">
          画圆 <span className={avgErr ? 'text-[#6ccb5f]' : 'text-zinc-500'}>{avgErr ? `${avgErr}%` : '转圈测'}</span>
        </div>
      </div>
    </div>
  );
});

export const TesterView: React.FC<TesterViewProps> = React.memo(({
  inputState,
  profile,
  micMuted = false,
  locked,
  onSetLocked,
}) => {
  const [testedButtons, setTestedButtons] = useState<Record<string, number>>({});
  const prevButtonsRef = useRef<ButtonStates | null>(null);
  const [leftSectors, setLeftSectors] = useState<number[]>(() => new Array(SECTORS).fill(0));
  const [rightSectors, setRightSectors] = useState<number[]>(() => new Array(SECTORS).fill(0));
  const [rateHistory, setRateHistory] = useState<number[]>([]);
  const lastSparkAtRef = useRef(0);

  useEffect(() => {
    if (!inputState) return;

    const prev = prevButtonsRef.current;
    const curr = inputState.buttons;
    const newlyPressed: string[] = [];
    for (const item of BUTTON_ITEMS) {
      if (curr[item.key] && (!prev || !prev[item.key])) {
        newlyPressed.push(item.key);
      }
    }
    prevButtonsRef.current = curr;

    if (newlyPressed.length > 0) {
      setTestedButtons((old) => {
        const next = { ...old };
        for (const k of newlyPressed) next[k] = (next[k] || 0) + 1;
        return next;
      });
    }

    const updateSector = (
      nx: number,
      ny: number,
      setter: React.Dispatch<React.SetStateAction<number[]>>
    ) => {
      const r = Math.hypot(nx, ny);
      if (r < 0.65) return;
      let angle = Math.atan2(ny, nx);
      if (angle < 0) angle += Math.PI * 2;
      const idx = Math.floor((angle / (Math.PI * 2)) * SECTORS) % SECTORS;
      setter((arr) => {
        if (r <= arr[idx]) return arr;
        const copy = arr.slice();
        copy[idx] = r;
        return copy;
      });
    };
    updateSector(inputState.sticks.lxNorm, inputState.sticks.lyNorm, setLeftSectors);
    updateSector(inputState.sticks.rxNorm, inputState.sticks.ryNorm, setRightSectors);

    // Throttle sparkline updates to 4Hz (every 250ms) instead of 60Hz to minimize allocations
    const now = Date.now();
    if (inputState.pollingRateHz > 0 && now - lastSparkAtRef.current >= 250) {
      lastSparkAtRef.current = now;
      setRateHistory((prevArr) => [...prevArr.slice(-49), inputState.pollingRateHz]);
    }
  }, [inputState]);

  const testedCount = BUTTON_ITEMS.filter((b) => (testedButtons[b.key] || 0) > 0).length;

  return (
    <div className="space-y-4">
      <PageHeader
        title="按键与传感器检测"
        subtitle={
          locked
            ? '已进入全按键锁定检测模式：可自由测试 L1/R1/×/○ 等全部 19 颗按键，长按 ○ 键 1.2 秒退出'
            : '预览实时遥测（可继续用 L1/R1 切页）；点击右侧按钮或按 × 键即可进入全按键锁定检测'
        }
        right={
          locked ? (
            <>
              <FluentBadge tone="accent">
                <Lock className="w-3 h-3" /> 检测锁定中 · 长按 ○ 退出
              </FluentBadge>
              <button
                onClick={() => onSetLocked(false)}
                className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5 text-[#60cdff]" /> 退出检测
              </button>
            </>
          ) : (
            <button
              data-tester-start="true"
              onClick={() => onSetLocked(true)}
              className="fluent-btn-accent px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> 开始全按键检测（锁定导航）
            </button>
          )
        }
      />

      {/* Row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 fluent-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2">
              <Target className="w-4 h-4 text-[#60cdff]" /> 实时按键与轴体透视图
            </h3>
            <span className="text-xs text-zinc-400 font-mono tabular-nums">
              {inputState
                ? `${inputState.pollingRateHz} Hz · ${inputState.avgIntervalMs} ms (抖动 ${inputState.jitterMs} ms)`
                : '离线'}
            </span>
          </div>
          <ControllerSVG inputState={inputState} compact micMuted={micMuted} />
        </div>

        <div className="xl:col-span-6 fluent-card p-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#6ccb5f]" /> 全按键健康检测 ({testedCount}/{BUTTON_ITEMS.length})
            </h3>
            <button
              onClick={() => setTestedButtons({})}
              className="fluent-btn px-2.5 py-1 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> 清空记录
            </button>
          </div>
          <p className="text-xs text-zinc-400 mb-3">
            依次按下手柄按键：按住时亮蓝高亮，已测通的按键标记浅绿并记录触发次数。
          </p>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {BUTTON_ITEMS.map((item) => {
              const pressed = inputState?.buttons[item.key] ?? false;
              const count = testedButtons[item.key] || 0;
              return (
                <div
                  key={item.key}
                  className={`px-2.5 py-2 rounded-[6px] border text-xs transition flex items-center justify-between ${
                    pressed
                      ? 'bg-[#60cdff] text-[#04141e] border-[#7cd6ff] font-semibold'
                      : count > 0
                      ? 'bg-[#6ccb5f]/12 text-[#8de880] border-[#6ccb5f]/35'
                      : 'bg-white/[0.03] text-zinc-300 border-white/[0.06]'
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  <span className="font-mono text-[10px] opacity-80">{count > 0 ? `×${count}` : '—'}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            {[
              { label: 'L2 线性扳机', val: inputState?.triggers.l2 ?? 0 },
              { label: 'R2 线性扳机', val: inputState?.triggers.r2 ?? 0 },
            ].map((t) => (
              <div key={t.label} className="fluent-subcard p-2.5">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-zinc-300 font-medium">{t.label}</span>
                  <span className="font-mono text-[#60cdff] tabular-nums">
                    {t.val}/255 ({Math.round((t.val / 255) * 100)}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.1] overflow-hidden">
                  <div
                    className="h-full bg-[#60cdff] transition-[width] duration-75"
                    style={{ width: `${(t.val / 255) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 fluent-card p-5">
          <h3 className="text-[13.5px] font-semibold text-white mb-3">
            摇杆漂移与画圆误差 <span className="text-[11px] font-normal text-zinc-400">(蓝点=原始 / 绿圈=曲线后)</span>
          </h3>
          <div className="grid grid-cols-2 gap-3">
            <StickRadar
              title="左摇杆 (LS)"
              rawX={inputState?.sticks.lx ?? 128}
              rawY={inputState?.sticks.ly ?? 128}
              normX={inputState?.sticks.lxNorm ?? 0}
              normY={inputState?.sticks.lyNorm ?? 0}
              tunedX={inputState?.sticks.lxTuned ?? 0}
              tunedY={inputState?.sticks.lyTuned ?? 0}
              innerDeadzone={profile.tuning.leftInnerDeadzone}
              sectors={leftSectors}
              onResetCircularity={() => setLeftSectors(new Array(SECTORS).fill(0))}
            />
            <StickRadar
              title="右摇杆 (RS)"
              rawX={inputState?.sticks.rx ?? 128}
              rawY={inputState?.sticks.ry ?? 128}
              normX={inputState?.sticks.rxNorm ?? 0}
              normY={inputState?.sticks.ryNorm ?? 0}
              tunedX={inputState?.sticks.rxTuned ?? 0}
              tunedY={inputState?.sticks.ryTuned ?? 0}
              innerDeadzone={profile.tuning.rightInnerDeadzone}
              sectors={rightSectors}
              onResetCircularity={() => setRightSectors(new Array(SECTORS).fill(0))}
            />
          </div>
        </div>

        {/* Multi-Touch Touchpad */}
        <div className="xl:col-span-3 fluent-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2 mb-3">
              <Fingerprint className="w-4 h-4 text-[#60cdff]" /> 双指触控板
            </h3>
            <div className="relative aspect-[16/9] w-full rounded-[6px] bg-[#161920] border border-white/[0.08] overflow-hidden">
              <div
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.2) 1px, transparent 1px)',
                  backgroundSize: '20% 25%',
                }}
              />
              {inputState?.buttons.touchpad && (
                <div className="absolute inset-0 bg-[#60cdff]/15 border-2 border-[#60cdff] rounded-[6px]" />
              )}
              {inputState?.touchpad.map((pt, i) =>
                pt.active ? (
                  <div
                    key={i}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                    style={{
                      left: `${(pt.x / 1920) * 100}%`,
                      top: `${(pt.y / 1080) * 100}%`,
                    }}
                  >
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-[#04141e] shadow-md ${
                        i === 0 ? 'bg-[#60cdff]' : 'bg-[#6ccb5f]'
                      }`}
                    >
                      {i + 1}
                    </div>
                  </div>
                ) : null
              )}
              <span className="absolute bottom-1.5 right-2 text-[10px] font-mono text-zinc-500">1920 × 1080</span>
            </div>
          </div>

          <div className="mt-3 space-y-1.5 text-xs font-mono tabular-nums">
            {[0, 1].map((idx) => {
              const pt = inputState?.touchpad[idx];
              return (
                <div key={idx} className="fluent-subcard flex items-center justify-between px-2.5 py-1.5">
                  <span className={idx === 0 ? 'text-[#60cdff]' : 'text-[#6ccb5f]'}>触点 #{idx + 1}</span>
                  <span className="text-zinc-300">{pt?.active ? `X:${pt.x}  Y:${pt.y}` : '未接触'}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 6-Axis IMU + Polling Rate */}
        <div className="xl:col-span-4 fluent-card p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2 mb-3">
              <Compass className="w-4 h-4 text-[#60cdff]" /> 六轴陀螺仪 & 加速度计
            </h3>

            <div className="grid grid-cols-12 gap-3 items-center">
              <div className="col-span-5 flex flex-col items-center gap-1.5">
                <div className="w-24 h-24 rounded-full bg-[#161920] border border-white/[0.12] relative overflow-hidden flex items-center justify-center">
                  <div
                    className="w-36 h-16 bg-gradient-to-b from-[#60cdff]/30 to-[#0078d4]/15 border-t-2 border-[#60cdff] transition-transform duration-75"
                    style={{
                      transform: `translateY(${Math.max(-30, Math.min(30, (inputState?.imu.pitch ?? 0) * 0.6))}px) rotate(${-(inputState?.imu.roll ?? 0)}deg)`,
                    }}
                  />
                  <div className="absolute w-3 h-3 rounded-full border border-white/60" />
                </div>
                <span className="text-[10.5px] font-mono text-zinc-400 tabular-nums">
                  P:{inputState?.imu.pitch ?? 0}° · R:{inputState?.imu.roll ?? 0}°
                </span>
              </div>

              <div className="col-span-7 space-y-1.5 text-[11px] font-mono tabular-nums">
                <div className="fluent-subcard px-2.5 py-2 flex justify-between">
                  <span className="text-zinc-400">Gyro (°/s)</span>
                  <span className="text-[#60cdff]">
                    {inputState?.imu.gyroX ?? 0}, {inputState?.imu.gyroY ?? 0}, {inputState?.imu.gyroZ ?? 0}
                  </span>
                </div>
                <div className="fluent-subcard px-2.5 py-2 flex justify-between">
                  <span className="text-zinc-400">Accel (g)</span>
                  <span className="text-[#6ccb5f]">
                    {inputState?.imu.accelX ?? 0}, {inputState?.imu.accelY ?? 0}, {inputState?.imu.accelZ ?? 0}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/[0.06]">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-zinc-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#60cdff]" /> 回报率趋势
              </span>
              <span className="font-mono text-[#60cdff] font-semibold tabular-nums">
                {inputState?.pollingRateHz ?? 0} Hz
              </span>
            </div>
            <svg viewBox="0 0 240 44" className="w-full h-11 bg-[#161920] rounded-[6px] border border-white/[0.06]">
              {rateHistory.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#60cdff"
                  strokeWidth="1.8"
                  points={rateHistory
                    .map((hz, i) => {
                      const x = (i / Math.max(1, rateHistory.length - 1)) * 236 + 2;
                      const maxHz = Math.max(1100, ...rateHistory);
                      const y = 40 - (hz / maxHz) * 34;
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(' ')}
                />
              )}
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
});
