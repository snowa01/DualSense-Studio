import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Headphones,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
  Waves,
} from 'lucide-react';
import {
  AudioDspConfig,
  AudioDspPresetId,
  AudioDspStatus,
  ControllerProfile,
  HapticsConfig,
} from '../types';
import { FluentBadge, FluentSliderRow, FluentToggle, PageHeader } from './FluentUI';

interface AudioDspViewProps {
  profile: ControllerProfile;
  onChangeProfile: (next: ControllerProfile) => void;
}

const DEFAULT_DSP: AudioDspConfig = {
  preset: 'boseHaptic',
  preampDb: 2.0,
  monoMerge: true,
  speakerHpf: true,
  hapticSubEnabled: true,
  hapticSubStrength: 85,
  hapticSubCutoffHz: 155,
};

const SOUND_PRESETS: {
  id: AudioDspPresetId;
  name: string;
  tag: string;
  desc: string;
  defaults: AudioDspConfig;
}[] = [
  {
    id: 'boseHaptic',
    name: 'Bose 暖声 + 4声道触觉低音炮',
    tag: '推荐外放',
    desc: 'L/R 小喇叭温润暖厚不破音 + Ch3/4 握把线性马达同步低音鼓点震动',
    defaults: {
      preset: 'boseHaptic',
      preampDb: 2.0,
      monoMerge: true,
      speakerHpf: true,
      hapticSubEnabled: true,
      hapticSubStrength: 85,
      hapticSubCutoffHz: 155,
    },
  },
  {
    id: 'dolbyHaptic',
    name: '杜比影院 + 4声道影院震感',
    tag: '影院 / 游戏',
    desc: '突出人声对白与清脆细节 + Ch3/4 影院低频爆炸/脚步立体声震动',
    defaults: {
      preset: 'dolbyHaptic',
      preampDb: 2.5,
      monoMerge: true,
      speakerHpf: true,
      hapticSubEnabled: true,
      hapticSubStrength: 100,
      hapticSubCutoffHz: 180,
    },
  },
  {
    id: 'boseWarm',
    name: 'Bose 暖厚声学（纯外放）',
    tag: '音乐 / 暖声',
    desc: '合并双声道 + 220Hz 防破音高通 + Bose 暖厚中频（关闭握把震动）',
    defaults: {
      preset: 'boseWarm',
      preampDb: 2.0,
      monoMerge: true,
      speakerHpf: true,
      hapticSubEnabled: false,
      hapticSubStrength: 0,
      hapticSubCutoffHz: 155,
    },
  },
  {
    id: 'dolbyCinema',
    name: '杜比清晰人声（纯外放）',
    tag: '通透清晰',
    desc: '强化 1.8k~3.5kHz 对白穿透与空气感高频（关闭握把震动）',
    defaults: {
      preset: 'dolbyCinema',
      preampDb: 2.5,
      monoMerge: true,
      speakerHpf: true,
      hapticSubEnabled: false,
      hapticSubStrength: 0,
      hapticSubCutoffHz: 175,
    },
  },
  {
    id: 'headphoneBose',
    name: 'Bose 暖厚耳机模式 (3.5mm)',
    tag: '耳机专用',
    desc: '保留双声道立体声与完整低频下潜，插 3.5mm 耳机到手柄时使用',
    defaults: {
      preset: 'headphoneBose',
      preampDb: 0,
      monoMerge: false,
      speakerHpf: false,
      hapticSubEnabled: false,
      hapticSubStrength: 0,
      hapticSubCutoffHz: 140,
    },
  },
  {
    id: 'flat',
    name: '原生直通 (Flat / 关闭)',
    tag: '无染色',
    desc: '关闭所有 EQ 滤波与触觉分流，恢复 Windows 原生直出声音',
    defaults: {
      preset: 'flat',
      preampDb: 0,
      monoMerge: false,
      speakerHpf: false,
      hapticSubEnabled: false,
      hapticSubStrength: 0,
      hapticSubCutoffHz: 155,
    },
  },
];

function evalSpeakerEqDb(freq: number, cfg: AudioDspConfig): number {
  if (cfg.preset === 'flat' && !cfg.speakerHpf && cfg.preampDb === 0) return 0;
  let db = cfg.preampDb;

  const peak = (fc: number, gain: number, widthOct: number) => {
    const oct = Math.log2(freq / fc);
    return gain * Math.exp(-(oct * oct) / (2 * widthOct * widthOct));
  };

  if (cfg.speakerHpf) {
    const ratio = freq / 220;
    const hpfMag = (ratio * ratio) / Math.sqrt(1 + Math.pow(ratio, 4));
    db += 20 * Math.log10(Math.max(0.01, hpfMag));
  }

  if (cfg.preset === 'boseWarm' || cfg.preset === 'boseHaptic') {
    db += peak(460, 4.5, 0.75);
    db += peak(900, 3.0, 0.7);
    db += peak(2600, 2.5, 0.65);
    db += peak(5200, -2.0, 0.5);
    if (freq > 5000) db += 2.5 / (1 + Math.pow(8000 / freq, 2));
  } else if (cfg.preset === 'dolbyCinema' || cfg.preset === 'dolbyHaptic') {
    db += peak(520, 3.0, 0.8);
    db += peak(1800, 4.0, 0.7);
    db += peak(3500, 4.5, 0.65);
    db += peak(6500, -1.5, 0.5);
    if (freq > 6000) db += 3.5 / (1 + Math.pow(9500 / freq, 2));
  } else if (cfg.preset === 'headphoneBose') {
    db += 4.5 / (1 + Math.pow(freq / 95, 2));
    db += peak(220, 2.0, 0.8);
    db += peak(1200, -1.0, 0.7);
    db += peak(3200, 2.0, 0.65);
    if (freq > 7000) db += 2.5 / (1 + Math.pow(10000 / freq, 2));
  }

  return Math.max(-16, Math.min(14, db));
}

function evalHapticSubDb(freq: number, cfg: AudioDspConfig): number {
  if (!cfg.hapticSubEnabled || cfg.hapticSubStrength <= 0) return -16;
  const ratio = freq / cfg.hapticSubCutoffHz;
  const lpfMag = 1 / (1 + Math.pow(ratio, 4));
  let db = 20 * Math.log10(Math.max(0.01, lpfMag)) + 20 * Math.log10(cfg.hapticSubStrength / 100);
  const oct = Math.log2(freq / 65);
  db += 5.0 * Math.exp(-(oct * oct) / (2 * 0.65 * 0.65));
  return Math.max(-16, Math.min(14, db));
}

function playDemoChime(): void {
  const ctx = new AudioContext();
  const now = ctx.currentTime;

  const kickTimes = [0, 0.45, 0.9, 1.35];
  for (const t of kickTimes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now + t);
    osc.frequency.exponentialRampToValueAtTime(48, now + t + 0.16);
    gain.gain.setValueAtTime(0.95, now + t);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + t);
    osc.stop(now + t + 0.36);
  }

  const notes = [261.6, 329.6, 392.0, 523.25, 659.25];
  notes.forEach((freq, i) => {
    const t = i * 0.28 + 0.08;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + t);
    gain.gain.setValueAtTime(0.001, now + t);
    gain.gain.linearRampToValueAtTime(0.28, now + t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.55);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + t);
    osc.stop(now + t + 0.6);
  });

  setTimeout(() => ctx.close(), 2400);
}

export const AudioDspView: React.FC<AudioDspViewProps> = React.memo(({
  profile,
  onChangeProfile,
}) => {
  const dsp: AudioDspConfig = profile.audioDsp ?? DEFAULT_DSP;
  const [status, setStatus] = useState<AudioDspStatus | null>(null);
  const [testing, setTesting] = useState(false);

  const refreshStatus = async () => {
    const st = await window.dualsense.getAudioDspStatus();
    setStatus(st);
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  const updateDsp = (patch: Partial<AudioDspConfig>) => {
    onChangeProfile({
      ...profile,
      audioDsp: { ...dsp, ...patch },
    });
  };

  const updateHaptics = (patch: Partial<HapticsConfig>) => {
    onChangeProfile({
      ...profile,
      haptics: { ...profile.haptics, ...patch },
    });
  };

  const { speakerPts, hapticPts } = useMemo(() => {
    const spk: string[] = [];
    const hap: string[] = [];
    for (let i = 0; i <= 64; i++) {
      const t = i / 64;
      const freq = 20 * Math.pow(1000, t);
      const x = 34 + t * 448;
      const ySpk = 92 - (evalSpeakerEqDb(freq, dsp) / 16) * 72;
      const yHap = 92 - (evalHapticSubDb(freq, dsp) / 16) * 72;
      spk.push(`${x.toFixed(1)},${ySpk.toFixed(1)}`);
      hap.push(`${x.toFixed(1)},${yHap.toFixed(1)}`);
    }
    return { speakerPts: spk.join(' '), hapticPts: hap.join(' ') };
  }, [dsp]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bose / 杜比调音工作室"
        subtitle="基于 Equalizer APO 毫秒级热重载，仅绑定 DualSense 4 声道输出（Ch1/2 调音 + Ch3/4 握把低音炮）"
        right={
          <>
            {status === null ? (
              <FluentBadge tone="neutral">检测引擎...</FluentBadge>
            ) : status.apoInstalled && status.dualsenseBound ? (
              <FluentBadge tone="success">
                <CheckCircle2 className="w-3.5 h-3.5" />
                APO 已绑定 ({status.dualsenseChannels || 4} 声道)
              </FluentBadge>
            ) : (
              <FluentBadge tone="caution">
                {status.apoInstalled ? '请在设备管理器勾选 DualSense' : '未安装 Equalizer APO'}
              </FluentBadge>
            )}
            <button
              onClick={() => {
                setTesting(true);
                playDemoChime();
                setTimeout(() => setTesting(false), 1800);
              }}
              className="fluent-btn-accent px-3.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> {testing ? '试音播放中...' : '一键试音'}
            </button>
            <button
              onClick={() => window.dualsense.openApoDeviceSelector()}
              className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
              title="换 USB 口后若未生效，可重新勾选 DualSense"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#60cdff]" /> 设备绑定
            </button>
            <button
              onClick={refreshStatus}
              className="fluent-btn p-1.5 cursor-pointer"
              title="刷新 APO 状态"
            >
              <RefreshCw className="w-3.5 h-3.5 text-zinc-300" />
            </button>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: 6 Studio Presets */}
        <div className="xl:col-span-5 fluent-card p-4 space-y-2">
          <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2 mb-2.5">
            <Sparkles className="w-4 h-4 text-[#60cdff]" /> 声学风格预设（实时热切换）
          </h3>
          {SOUND_PRESETS.map((p) => {
            const active = dsp.preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => updateDsp(p.defaults)}
                className={`relative w-full text-left p-3 rounded-[6px] border transition cursor-pointer ${
                  active
                    ? 'bg-[#60cdff]/12 border-[#60cdff]/50'
                    : 'bg-white/[0.025] border-white/[0.06] hover:bg-white/[0.05]'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#60cdff]" />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-white">{p.name}</span>
                  <FluentBadge tone={active ? 'accent' : 'neutral'}>{p.tag}</FluentBadge>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">{p.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Right: Interactive EQ Visualizer + Fine Controls */}
        <div className="xl:col-span-7 space-y-4">
          <div className="fluent-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2">
                <Waves className="w-4 h-4 text-[#60cdff]" /> 实时频响曲线 & 4 声道分频图
              </h3>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1.5 text-[#60cdff]">
                  <span className="w-3 h-0.5 bg-[#60cdff] rounded" /> L/R 音频曲线
                </span>
                <span className="flex items-center gap-1.5 text-[#6ccb5f]">
                  <span className="w-3 h-0.5 bg-[#6ccb5f] rounded" /> RL/RR 触觉低音炮
                </span>
              </div>
            </div>

            <svg
              viewBox="0 0 500 185"
              className="w-full h-44 bg-[#14171d] rounded-[6px] border border-white/[0.06]"
            >
              {[12, 6, 0, -6, -12].map((db) => {
                const y = 92 - (db / 16) * 72;
                return (
                  <g key={db}>
                    <line
                      x1="34"
                      y1={y}
                      x2="482"
                      y2={y}
                      stroke={db === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'}
                      strokeDasharray={db === 0 ? undefined : '3 3'}
                      strokeWidth="1"
                    />
                    <text x="6" y={y + 3} fill="#7a8291" fontSize="9.5" fontFamily="monospace">
                      {db > 0 ? `+${db}` : db}
                    </text>
                  </g>
                );
              })}

              {[
                { f: 30, lbl: '30' },
                { f: 60, lbl: '60' },
                { f: 150, lbl: '150' },
                { f: 500, lbl: '500' },
                { f: 1000, lbl: '1k' },
                { f: 3000, lbl: '3k' },
                { f: 8000, lbl: '8k' },
                { f: 16000, lbl: '16k' },
              ].map((tick) => {
                const t = Math.log10(tick.f / 20) / 3;
                const x = 34 + t * 448;
                return (
                  <g key={tick.f}>
                    <line x1={x} y1="16" x2={x} y2="164" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                    <text x={x} y="177" textAnchor="middle" fill="#7a8291" fontSize="9.5" fontFamily="monospace">
                      {tick.lbl}
                    </text>
                  </g>
                );
              })}

              {dsp.hapticSubEnabled && dsp.hapticSubStrength > 0 && (
                <polyline
                  fill="none"
                  stroke="#6ccb5f"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                  points={hapticPts}
                />
              )}
              <polyline fill="none" stroke="#60cdff" strokeWidth="2.3" points={speakerPts} />
            </svg>
          </div>

          <div className="fluent-card p-5 space-y-4">
            <h3 className="text-[13.5px] font-semibold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#60cdff]" /> 精细调音与硬件功放联动
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="fluent-subcard p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">4声道触觉低音炮</div>
                  <div className="text-[11px] text-zinc-400">Ch3/4 握把震动</div>
                </div>
                <FluentToggle
                  checked={dsp.hapticSubEnabled}
                  onChange={(checked) =>
                    updateDsp({
                      hapticSubEnabled: checked,
                      hapticSubStrength: checked && dsp.hapticSubStrength === 0 ? 85 : dsp.hapticSubStrength,
                    })
                  }
                />
              </div>

              <div className="fluent-subcard p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">L+R 合并单声道</div>
                  <div className="text-[11px] text-zinc-400">小喇叭不丢左声道</div>
                </div>
                <FluentToggle
                  checked={dsp.monoMerge}
                  onChange={(checked) => updateDsp({ monoMerge: checked })}
                />
              </div>

              <div className="fluent-subcard p-3 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white">防破音高通滤波</div>
                  <div className="text-[11px] text-zinc-400">切除 220Hz 以下</div>
                </div>
                <FluentToggle
                  checked={dsp.speakerHpf}
                  onChange={(checked) => updateDsp({ speakerHpf: checked })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <FluentSliderRow
                label="数字前置增益 (EQ Preamp)"
                value={dsp.preampDb}
                min={-6}
                max={10}
                step={0.5}
                displayValue={`${dsp.preampDb > 0 ? `+${dsp.preampDb}` : dsp.preampDb} dB`}
                onChange={(v) => updateDsp({ preampDb: v })}
              />
              <FluentSliderRow
                label="手柄硬件功放增益"
                value={profile.haptics.speakerPreampGain ?? 4}
                min={0}
                max={7}
                displayValue={`+${(profile.haptics.speakerPreampGain ?? 4) * 3} dB (${profile.haptics.speakerPreampGain ?? 4}/7)`}
                onChange={(v) => updateHaptics({ speakerPreampGain: v })}
              />
              <FluentSliderRow
                label="触觉低音炮震动强度 (RL/RR)"
                value={dsp.hapticSubStrength}
                min={0}
                max={150}
                step={5}
                disabled={!dsp.hapticSubEnabled}
                displayValue={`${dsp.hapticSubStrength}%`}
                onChange={(v) => updateDsp({ hapticSubStrength: v })}
              />
              <FluentSliderRow
                label="低音炮低通分频点 (LPF)"
                value={dsp.hapticSubCutoffHz}
                min={80}
                max={240}
                step={5}
                disabled={!dsp.hapticSubEnabled}
                displayValue={`${dsp.hapticSubCutoffHz} Hz`}
                onChange={(v) => updateDsp({ hapticSubCutoffHz: v })}
              />
            </div>

            <div className="pt-2.5 border-t border-white/[0.06] flex items-center gap-2 text-[11.5px] text-zinc-400">
              <Headphones className="w-3.5 h-3.5 text-[#60cdff] shrink-0" />
              <span>
                使用提示：在「智能助手」或设备总览点击一键切至 <b className="text-zinc-200">DualSense 4 声道外放</b> 并将系统音量拉到 100%，即可体验调音与触觉低音炮。
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
