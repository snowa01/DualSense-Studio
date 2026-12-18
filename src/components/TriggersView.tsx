import React, { useState } from 'react';
import { Crosshair, Flame, Link2, RotateCcw, Unlink2, Zap } from 'lucide-react';
import {
  ControllerInputState,
  ControllerProfile,
  TriggerEffectConfig,
  TriggerMode,
} from '../types';
import { FluentSliderRow, PageHeader } from './FluentUI';

interface TriggersViewProps {
  profile: ControllerProfile;
  inputState: ControllerInputState | null;
  onChangeProfile: (next: ControllerProfile) => void;
}

const MODE_LIST: { mode: TriggerMode; name: string; desc: string }[] = [
  { mode: 'off', name: '关闭 (Off)', desc: '无阻力，原生线性手感' },
  { mode: 'feedback', name: '阻尼反馈 (Feedback)', desc: '从起始位置开始持续恒定阻力' },
  { mode: 'weapon', name: '武器击发 (Weapon)', desc: '模拟步枪/手枪扳机墙与击发段落感' },
  { mode: 'vibration', name: '高频震动 (Vibration)', desc: '按下至阈值后按设定频率连发震动' },
  { mode: 'slope', name: '线性渐增 (Slope)', desc: '随按压深度线性递增阻力（赛车刹车/油门）' },
  { mode: 'bow', name: '弓弦回弹 (Bow)', desc: '拉弦阻力 + 释放瞬间强力回弹手感' },
  { mode: 'machine', name: '双振幅重机枪 (Machine)', desc: '高低振幅交替震荡，模拟重武器连射' },
  { mode: 'galloping', name: '马蹄节拍 (Galloping)', desc: '低频双拍节律脉冲震动' },
  { mode: 'multiZone', name: '10 段自定义曲线', desc: '自由调节扳机行程 0~9 共 10 段独立阻力' },
];

const QUICK_PRESETS: { name: string; tag: string; apply: (base: TriggerEffectConfig) => TriggerEffectConfig }[] = [
  { name: '步枪清脆扳机', tag: 'FPS', apply: (b) => ({ ...b, mode: 'weapon', startPosition: 2, endPosition: 5, strength: 7 }) },
  { name: '狙击重型击发', tag: 'FPS', apply: (b) => ({ ...b, mode: 'weapon', startPosition: 3, endPosition: 7, strength: 8 }) },
  { name: '赛车重踩刹车', tag: '赛车', apply: (b) => ({ ...b, mode: 'slope', startPosition: 1, endPosition: 8, strength: 2, endStrength: 8 }) },
  { name: '冲锋枪连发震动', tag: '动作', apply: (b) => ({ ...b, mode: 'vibration', position: 3, amplitude: 6, frequency: 24 }) },
  { name: '反曲弓拉弦', tag: '冒险', apply: (b) => ({ ...b, mode: 'bow', startPosition: 1, endPosition: 7, strength: 6, snapForce: 7 }) },
  { name: '加特林机枪', tag: '重武', apply: (b) => ({ ...b, mode: 'machine', startPosition: 2, endPosition: 9, amplitudeA: 3, amplitudeB: 7, frequency: 35, period: 3 }) },
];

function computeCurvePreview(cfg: TriggerEffectConfig): number[] {
  const arr = new Array(10).fill(0);
  if (cfg.mode === 'off') return arr;
  if (cfg.mode === 'feedback') {
    for (let i = cfg.position; i < 10; i++) arr[i] = cfg.strength;
  } else if (cfg.mode === 'multiZone') {
    for (let i = 0; i < 10; i++) arr[i] = cfg.zones[i] ?? 0;
  } else if (cfg.mode === 'slope') {
    const span = Math.max(1, cfg.endPosition - cfg.startPosition);
    for (let i = cfg.startPosition; i < 10; i++) {
      arr[i] =
        i <= cfg.endPosition
          ? cfg.strength + ((cfg.endStrength - cfg.strength) * (i - cfg.startPosition)) / span
          : cfg.endStrength;
    }
  } else if (cfg.mode === 'weapon' || cfg.mode === 'bow') {
    for (let i = cfg.startPosition; i <= cfg.endPosition && i < 10; i++) arr[i] = cfg.strength;
  } else if (cfg.mode === 'vibration') {
    for (let i = cfg.position; i < 10; i++) arr[i] = cfg.amplitude * (i % 2 === 0 ? 1 : 0.65);
  } else if (cfg.mode === 'machine') {
    for (let i = cfg.startPosition; i <= cfg.endPosition && i < 10; i++) {
      arr[i] = i % 2 === 0 ? cfg.amplitudeA + 1 : cfg.amplitudeB + 1;
    }
  } else if (cfg.mode === 'galloping') {
    for (let i = cfg.startPosition; i <= cfg.endPosition && i < 10; i++) arr[i] = i % 3 === 0 ? 6 : 3;
  }
  return arr;
}

export const TriggersView: React.FC<TriggersViewProps> = React.memo(({
  profile,
  inputState,
  onChangeProfile,
}) => {
  const [activeSide, setActiveSide] = useState<'left' | 'right'>('right');

  const currentCfg =
    profile.linkTriggers || activeSide === 'left'
      ? profile.leftTrigger
      : profile.rightTrigger;

  const updateCurrentTrigger = (patch: Partial<TriggerEffectConfig>) => {
    const nextCfg = { ...currentCfg, ...patch };
    if (profile.linkTriggers) {
      onChangeProfile({ ...profile, leftTrigger: nextCfg, rightTrigger: nextCfg });
    } else if (activeSide === 'left') {
      onChangeProfile({ ...profile, leftTrigger: nextCfg });
    } else {
      onChangeProfile({ ...profile, rightTrigger: nextCfg });
    }
  };

  const curve = computeCurvePreview(currentCfg);
  const livePullNorm =
    activeSide === 'left'
      ? inputState?.triggers.l2Norm ?? 0
      : inputState?.triggers.r2Norm ?? 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="自适应扳机"
        subtitle="实时编写 DualSense 固件 L2 / R2 马达阻力曲线，扣动扳机即可现场感受阻尼与击发手感"
        right={
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                onChangeProfile({
                  ...profile,
                  linkTriggers: !profile.linkTriggers,
                  rightTrigger: !profile.linkTriggers ? { ...profile.leftTrigger } : profile.rightTrigger,
                })
              }
              className={`px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                profile.linkTriggers ? 'fluent-btn-accent' : 'fluent-btn'
              }`}
            >
              {profile.linkTriggers ? <Link2 className="w-3.5 h-3.5" /> : <Unlink2 className="w-3.5 h-3.5" />}
              {profile.linkTriggers ? '已联动 L2 + R2' : '独立调节 L2 / R2'}
            </button>
            <button
              onClick={() => updateCurrentTrigger({ mode: 'off' })}
              className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 释放扳机
            </button>
          </div>
        }
      />

      {/* L2 / R2 Segmented Bar */}
      <div className="inline-flex p-1 rounded-[8px] bg-white/[0.04] border border-white/[0.07] gap-1">
        <button
          onClick={() => setActiveSide('left')}
          className={`px-4 py-1.5 rounded-[6px] text-xs font-semibold transition cursor-pointer ${
            profile.linkTriggers || activeSide === 'left'
              ? 'bg-[#60cdff] text-[#04141e]'
              : 'text-zinc-300 hover:bg-white/[0.06]'
          }`}
        >
          L2 左扳机 ({profile.leftTrigger.mode})
        </button>
        <button
          onClick={() => setActiveSide('right')}
          disabled={profile.linkTriggers}
          className={`px-4 py-1.5 rounded-[6px] text-xs font-semibold transition cursor-pointer disabled:opacity-45 ${
            !profile.linkTriggers && activeSide === 'right'
              ? 'bg-[#60cdff] text-[#04141e]'
              : 'text-zinc-300 hover:bg-white/[0.06]'
          }`}
        >
          R2 右扳机 ({profile.linkTriggers ? profile.leftTrigger.mode : profile.rightTrigger.mode})
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left Mode Picker */}
        <div className="xl:col-span-5 fluent-card p-4 space-y-1.5">
          <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2 mb-2.5">
            <Zap className="w-4 h-4 text-[#60cdff]" /> 固件阻力模式
          </h3>
          {MODE_LIST.map((m) => {
            const active = currentCfg.mode === m.mode;
            return (
              <button
                key={m.mode}
                onClick={() => updateCurrentTrigger({ mode: m.mode })}
                className={`relative w-full text-left pl-4 pr-3 py-2.5 rounded-[6px] border transition cursor-pointer ${
                  active
                    ? 'bg-[#60cdff]/12 border-[#60cdff]/50 text-white'
                    : 'bg-white/[0.02] border-transparent hover:bg-white/[0.05] text-zinc-300'
                }`}
              >
                {active && (
                  <span className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[#60cdff]" />
                )}
                <div className="text-xs font-semibold">{m.name}</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">{m.desc}</div>
              </button>
            );
          })}
        </div>

        {/* Right Curve + Sliders + Presets */}
        <div className="xl:col-span-7 space-y-4">
          <div className="fluent-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2">
                <Crosshair className="w-4 h-4 text-[#60cdff]" /> 实时行程阻力曲线
              </h3>
              <span className="text-xs font-mono text-[#60cdff] tabular-nums">
                当前行程 {Math.round(livePullNorm * 100)}%
              </span>
            </div>

            <svg viewBox="0 0 500 156" className="w-full h-36 bg-[#161920] rounded-[6px] border border-white/[0.07]">
              {[0, 2, 4, 6, 8].map((lvl) => {
                const y = 136 - (lvl / 8) * 112;
                return (
                  <g key={lvl}>
                    <line x1="36" y1={y} x2="484" y2={y} stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
                    <text x="14" y={y + 4} fill="#71717a" fontSize="10">{lvl}</text>
                  </g>
                );
              })}

              {curve.map((val, idx) => {
                const barW = 38;
                const x = 42 + idx * 44;
                const h = (val / 8) * 112;
                const y = 136 - h;
                return (
                  <g key={idx}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={Math.max(2, h)}
                      rx="3"
                      fill={val > 0 ? '#60cdff' : 'rgba(255,255,255,0.08)'}
                      opacity={val > 0 ? 0.85 : 0.6}
                    />
                    <text x={x + barW / 2} y="150" textAnchor="middle" fill="#71717a" fontSize="10">Z{idx}</text>
                  </g>
                );
              })}

              <line x1={42 + livePullNorm * 434} y1="14" x2={42 + livePullNorm * 434} y2="138" stroke="#fce100" strokeWidth="2" />
              <circle cx={42 + livePullNorm * 434} cy="18" r="4" fill="#fce100" />
            </svg>
          </div>

          <div className="fluent-card p-5 space-y-4">
            <h3 className="text-[13.5px] font-semibold text-white">参数微调</h3>

            {currentCfg.mode === 'off' && (
              <p className="text-xs text-zinc-400">
                当前已关闭自适应阻力。在左侧选择模式或点击下方一键手感预设，扣动 L2 / R2 即可即时感受效果。
              </p>
            )}

            {currentCfg.mode === 'feedback' && (
              <div className="space-y-3">
                <FluentSliderRow label="起始行程位置 (Zone)" value={currentCfg.position} min={0} max={9} onChange={(v) => updateCurrentTrigger({ position: v })} />
                <FluentSliderRow label="阻尼力度强度" value={currentCfg.strength} min={1} max={8} onChange={(v) => updateCurrentTrigger({ strength: v })} />
              </div>
            )}

            {currentCfg.mode === 'weapon' && (
              <div className="space-y-3">
                <FluentSliderRow label="扳机墙起始位置" value={currentCfg.startPosition} min={2} max={7} onChange={(v) => updateCurrentTrigger({ startPosition: v, endPosition: Math.max(v + 1, currentCfg.endPosition) })} />
                <FluentSliderRow label="击发突破位置" value={Math.max(currentCfg.startPosition + 1, Math.min(8, currentCfg.endPosition))} min={currentCfg.startPosition + 1} max={8} onChange={(v) => updateCurrentTrigger({ endPosition: v })} />
                <FluentSliderRow label="扳机墙阻力强度" value={currentCfg.strength} min={1} max={8} onChange={(v) => updateCurrentTrigger({ strength: v })} />
              </div>
            )}

            {currentCfg.mode === 'vibration' && (
              <div className="space-y-3">
                <FluentSliderRow label="触发起始位置" value={currentCfg.position} min={0} max={9} onChange={(v) => updateCurrentTrigger({ position: v })} />
                <FluentSliderRow label="震动振幅强度" value={currentCfg.amplitude} min={1} max={8} onChange={(v) => updateCurrentTrigger({ amplitude: v })} />
                <FluentSliderRow label="震动频率" value={currentCfg.frequency} min={1} max={60} displayValue={`${currentCfg.frequency} Hz`} onChange={(v) => updateCurrentTrigger({ frequency: v })} />
              </div>
            )}

            {currentCfg.mode === 'slope' && (
              <div className="space-y-3">
                <FluentSliderRow label="起始行程位置" value={currentCfg.startPosition} min={0} max={8} onChange={(v) => updateCurrentTrigger({ startPosition: v, endPosition: Math.max(v + 1, currentCfg.endPosition) })} />
                <FluentSliderRow label="结束行程位置" value={Math.max(currentCfg.startPosition + 1, currentCfg.endPosition)} min={currentCfg.startPosition + 1} max={9} onChange={(v) => updateCurrentTrigger({ endPosition: v })} />
                <FluentSliderRow label="起始阻力" value={Math.max(1, currentCfg.strength)} min={1} max={8} onChange={(v) => updateCurrentTrigger({ strength: v })} />
                <FluentSliderRow label="终点阻力" value={Math.max(1, currentCfg.endStrength)} min={1} max={8} onChange={(v) => updateCurrentTrigger({ endStrength: v })} />
              </div>
            )}

            {currentCfg.mode === 'bow' && (
              <div className="space-y-3">
                <FluentSliderRow label="拉弦起始位置" value={Math.min(7, currentCfg.startPosition)} min={0} max={7} onChange={(v) => updateCurrentTrigger({ startPosition: v, endPosition: Math.max(v + 1, Math.min(8, currentCfg.endPosition)) })} />
                <FluentSliderRow label="满弦释放位置" value={Math.max(currentCfg.startPosition + 1, Math.min(8, currentCfg.endPosition))} min={Math.min(7, currentCfg.startPosition) + 1} max={8} onChange={(v) => updateCurrentTrigger({ endPosition: v })} />
                <FluentSliderRow label="拉弦阻力" value={Math.max(1, currentCfg.strength)} min={1} max={8} onChange={(v) => updateCurrentTrigger({ strength: v })} />
                <FluentSliderRow label="回弹力度 (Snap)" value={Math.max(1, currentCfg.snapForce)} min={1} max={8} onChange={(v) => updateCurrentTrigger({ snapForce: v })} />
              </div>
            )}

            {currentCfg.mode === 'machine' && (
              <div className="space-y-3">
                <FluentSliderRow label="起始位置" value={currentCfg.startPosition} min={0} max={8} onChange={(v) => updateCurrentTrigger({ startPosition: v, endPosition: Math.max(v + 1, currentCfg.endPosition) })} />
                <FluentSliderRow label="结束位置" value={Math.max(currentCfg.startPosition + 1, currentCfg.endPosition)} min={currentCfg.startPosition + 1} max={9} onChange={(v) => updateCurrentTrigger({ endPosition: v })} />
                <FluentSliderRow label="振幅 A" value={currentCfg.amplitudeA} min={0} max={7} onChange={(v) => updateCurrentTrigger({ amplitudeA: v })} />
                <FluentSliderRow label="振幅 B" value={currentCfg.amplitudeB} min={0} max={7} onChange={(v) => updateCurrentTrigger({ amplitudeB: v })} />
                <FluentSliderRow label="脉冲频率" value={currentCfg.frequency} min={1} max={80} displayValue={`${currentCfg.frequency} Hz`} onChange={(v) => updateCurrentTrigger({ frequency: v })} />
                <FluentSliderRow label="交替周期" value={currentCfg.period} min={1} max={20} displayValue={`${currentCfg.period} ×0.1s`} onChange={(v) => updateCurrentTrigger({ period: v })} />
              </div>
            )}

            {currentCfg.mode === 'galloping' && (
              <div className="space-y-3">
                <FluentSliderRow label="起始位置" value={currentCfg.startPosition} min={0} max={8} onChange={(v) => updateCurrentTrigger({ startPosition: v, endPosition: Math.max(v + 1, currentCfg.endPosition) })} />
                <FluentSliderRow label="结束位置" value={Math.max(currentCfg.startPosition + 1, currentCfg.endPosition)} min={currentCfg.startPosition + 1} max={9} onChange={(v) => updateCurrentTrigger({ endPosition: v })} />
                <FluentSliderRow label="第一拍节点" value={currentCfg.firstFoot} min={0} max={6} onChange={(v) => updateCurrentTrigger({ firstFoot: v, secondFoot: Math.max(v + 1, currentCfg.secondFoot) })} />
                <FluentSliderRow label="第二拍节点" value={Math.max(currentCfg.firstFoot + 1, currentCfg.secondFoot)} min={currentCfg.firstFoot + 1} max={7} onChange={(v) => updateCurrentTrigger({ secondFoot: v })} />
                <FluentSliderRow label="节拍频率" value={currentCfg.frequency} min={1} max={30} displayValue={`${currentCfg.frequency} Hz`} onChange={(v) => updateCurrentTrigger({ frequency: v })} />
              </div>
            )}

            {currentCfg.mode === 'multiZone' && (
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 pt-1">
                {currentCfg.zones.map((val, idx) => (
                  <div key={idx} className="fluent-subcard flex flex-col items-center gap-1.5 p-2">
                    <span className="text-[10.5px] font-mono text-[#60cdff]">{val}</span>
                    <input
                      type="range"
                      min={0}
                      max={8}
                      value={val}
                      onChange={(e) => {
                        const next = currentCfg.zones.slice();
                        next[idx] = Number(e.target.value);
                        updateCurrentTrigger({ zones: next });
                      }}
                      className="h-20 accent-[#60cdff] cursor-pointer"
                      style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    />
                    <span className="text-[10px] text-zinc-500">Z{idx}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="fluent-card p-5">
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2 mb-3">
              <Flame className="w-4 h-4 text-[#fce100]" /> 一键手感预设
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => updateCurrentTrigger(preset.apply(currentCfg))}
                  className="fluent-btn p-2.5 text-left cursor-pointer"
                >
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#60cdff]/15 text-[#7cd6ff] font-medium">
                    {preset.tag}
                  </span>
                  <div className="text-xs font-medium text-white mt-1.5">{preset.name}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
