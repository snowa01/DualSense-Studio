import { execFile, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { promisify } from 'util';
import { AudioDspConfig, AudioDspPresetId, AudioDspStatus } from './types';

const execFileAsync = promisify(execFile);

const APO_ROOT = 'C:\\Program Files\\EqualizerAPO';
const APO_CONFIG_DIR = path.join(APO_ROOT, 'config');
const APO_MAIN_CFG = path.join(APO_CONFIG_DIR, 'config.txt');
const APO_DS_CFG = path.join(APO_CONFIG_DIR, 'dualsense-eq.txt');
const APO_DEVICE_SELECTOR = path.join(APO_ROOT, 'DeviceSelector.exe');

export const DEFAULT_AUDIO_DSP: AudioDspConfig = {
  preset: 'boseHaptic',
  preampDb: 2.0,
  monoMerge: true,
  speakerHpf: true,
  hapticSubEnabled: true,
  hapticSubStrength: 85, // 0..150%
  hapticSubCutoffHz: 155, // 80..240 Hz
};

export function createPresetDspConfig(preset: AudioDspPresetId): AudioDspConfig {
  switch (preset) {
    case 'flat':
      return {
        preset: 'flat',
        preampDb: 0,
        monoMerge: false,
        speakerHpf: false,
        hapticSubEnabled: false,
        hapticSubStrength: 0,
        hapticSubCutoffHz: 155,
      };
    case 'boseWarm':
      return {
        preset: 'boseWarm',
        preampDb: 2.0,
        monoMerge: true,
        speakerHpf: true,
        hapticSubEnabled: false,
        hapticSubStrength: 0,
        hapticSubCutoffHz: 155,
      };
    case 'dolbyCinema':
      return {
        preset: 'dolbyCinema',
        preampDb: 2.5,
        monoMerge: true,
        speakerHpf: true,
        hapticSubEnabled: false,
        hapticSubStrength: 0,
        hapticSubCutoffHz: 175,
      };
    case 'boseHaptic':
      return {
        preset: 'boseHaptic',
        preampDb: 2.0,
        monoMerge: true,
        speakerHpf: true,
        hapticSubEnabled: true,
        hapticSubStrength: 85,
        hapticSubCutoffHz: 155,
      };
    case 'dolbyHaptic':
      return {
        preset: 'dolbyHaptic',
        preampDb: 2.5,
        monoMerge: true,
        speakerHpf: true,
        hapticSubEnabled: true,
        hapticSubStrength: 100,
        hapticSubCutoffHz: 180,
      };
    case 'headphoneBose':
      return {
        preset: 'headphoneBose',
        preampDb: 0,
        monoMerge: false,
        speakerHpf: false,
        hapticSubEnabled: false,
        hapticSubStrength: 0,
        hapticSubCutoffHz: 140,
      };
  }
}

export function buildEqualizerApoConfig(cfg: AudioDspConfig): string {
  const lines: string[] = [
    '# DualSense Studio Audio DSP (Auto-managed, hot-reloaded by Equalizer APO)',
    `# Preset: ${cfg.preset}`,
    'Stage: post-mix',
    'Device: DualSense',
  ];

  if (cfg.preset === 'flat' && !cfg.hapticSubEnabled && !cfg.monoMerge && !cfg.speakerHpf && cfg.preampDb === 0) {
    lines.push('# Flat bypass mode');
    return lines.join('\r\n') + '\r\n';
  }

  // Step 1: Preserve original Stereo L/R into 4-channel DualSense voice-coil haptic actuators (RL/RR) BEFORE speaker HPF
  if (cfg.hapticSubEnabled && cfg.hapticSubStrength > 0) {
    const factor = Number(Math.max(0.05, Math.min(1.8, cfg.hapticSubStrength / 100)).toFixed(2));
    lines.push(`Copy: RL=${factor}*L RR=${factor}*R`);
  } else {
    lines.push('Copy: RL=0.0*L RR=0.0*R');
  }

  // Step 2: Merge L+R to mono for built-in mono speaker so neither stereo channel is lost
  if (cfg.monoMerge) {
    lines.push('Copy: L=0.5*L+0.5*R R=0.5*L+0.5*R');
  }

  // Step 3: Audio Channels (L R) EQ curve
  lines.push('Channel: L R');
  const clampedPreamp = Number(Math.max(-12, Math.min(12, cfg.preampDb)).toFixed(1));
  if (clampedPreamp !== 0) {
    lines.push(`Preamp: ${clampedPreamp} dB`);
  }

  if (cfg.speakerHpf) {
    lines.push('Filter: ON HPQ Fc 220 Hz Q 0.707');
  }

  if (cfg.preset === 'boseWarm' || cfg.preset === 'boseHaptic') {
    lines.push('Filter: ON PK Fc 460 Hz Gain 4.5 dB Q 1.1');
    lines.push('Filter: ON PK Fc 900 Hz Gain 3.0 dB Q 1.2');
    lines.push('Filter: ON PK Fc 2600 Hz Gain 2.5 dB Q 1.4');
    lines.push('Filter: ON PK Fc 5200 Hz Gain -2.0 dB Q 2.0');
    lines.push('Filter: ON HSC Fc 8000 Hz Gain 2.5 dB Q 0.7');
  } else if (cfg.preset === 'dolbyCinema' || cfg.preset === 'dolbyHaptic') {
    lines.push('Filter: ON PK Fc 520 Hz Gain 3.0 dB Q 1.0');
    lines.push('Filter: ON PK Fc 1800 Hz Gain 4.0 dB Q 1.2');
    lines.push('Filter: ON PK Fc 3500 Hz Gain 4.5 dB Q 1.3');
    lines.push('Filter: ON PK Fc 6500 Hz Gain -1.5 dB Q 1.8');
    lines.push('Filter: ON HSC Fc 9500 Hz Gain 3.5 dB Q 0.7');
  } else if (cfg.preset === 'headphoneBose') {
    // Full-range Bose-style warm tuning for 3.5mm headphones plugged into DualSense
    lines.push('Filter: ON LSC Fc 95 Hz Gain 4.5 dB Q 0.7');
    lines.push('Filter: ON PK Fc 220 Hz Gain 2.0 dB Q 1.0');
    lines.push('Filter: ON PK Fc 1200 Hz Gain -1.0 dB Q 1.2');
    lines.push('Filter: ON PK Fc 3200 Hz Gain 2.0 dB Q 1.4');
    lines.push('Filter: ON HSC Fc 10000 Hz Gain 2.5 dB Q 0.7');
  }

  // Step 4: 4-Channel Haptic Subwoofer Crossover on Voice-Coil Actuators (RL RR)
  if (cfg.hapticSubEnabled && cfg.hapticSubStrength > 0) {
    const cutoff = Math.max(70, Math.min(260, Math.round(cfg.hapticSubCutoffHz)));
    lines.push('Channel: RL RR');
    // Steep 24dB/oct Linkwitz-Riley-style low-pass so vocals never buzz the grips
    lines.push(`Filter: ON LPQ Fc ${cutoff} Hz Q 0.8`);
    lines.push(`Filter: ON LPQ Fc ${cutoff} Hz Q 0.8`);
    if (cfg.preset === 'dolbyHaptic') {
      lines.push('Filter: ON PK Fc 55 Hz Gain 5.5 dB Q 1.0');
      lines.push('Filter: ON PK Fc 105 Hz Gain 3.0 dB Q 1.2');
    } else {
      lines.push('Filter: ON PK Fc 65 Hz Gain 5.0 dB Q 1.0');
    }
  }

  return lines.join('\r\n') + '\r\n';
}

export async function getAudioDspStatus(): Promise<AudioDspStatus> {
  const apoInstalled = fs.existsSync(APO_CONFIG_DIR);
  let dualsenseBound = false;
  let dualsenseChannels = 0;
  let writable = false;

  if (apoInstalled) {
    try {
      if (fs.existsSync(APO_DS_CFG)) {
        fs.accessSync(APO_DS_CFG, fs.constants.W_OK);
        writable = true;
      } else {
        fs.accessSync(APO_CONFIG_DIR, fs.constants.W_OK);
        writable = true;
      }
    } catch {
      writable = false;
    }

    try {
      const ps = `
$renderRoot = "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\MMDevices\\Audio\\Render"
$childRoot = "HKLM:\\SOFTWARE\\EqualizerAPO\\Child APOs"
$bound = $false
$channels = 0
Get-ChildItem $renderRoot -ErrorAction SilentlyContinue | ForEach-Object {
  $id = $_.PSChildName
  $props = Get-ItemProperty "$($_.PSPath)\\Properties" -ErrorAction SilentlyContinue
  $name = $props.'{b3f8fa53-0004-438e-9003-51a46e139bfc},6'
  $state = (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).DeviceState
  if ($name -match 'DualSense' -and $state -eq 1) {
    if (Test-Path "$childRoot\\$id") { $bound = $true }
    $fmt = $props.'{f19f064d-082c-4e27-bc73-6882a1bb8e4c},0'
    if ($fmt -and $fmt.Length -ge 12) {
      $channels = [BitConverter]::ToUInt16($fmt, 10)
    }
  }
}
@{ bound = $bound; channels = $channels } | ConvertTo-Json -Compress
`;
      const { stdout } = await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps],
        { timeout: 10000, windowsHide: true }
      );
      const parsed = JSON.parse(stdout.trim()) as { bound: boolean; channels: number };
      dualsenseBound = Boolean(parsed.bound);
      dualsenseChannels = Number(parsed.channels) || 0;
    } catch {
      // ignore
    }
  }

  return {
    apoInstalled,
    dualsenseBound,
    dualsenseChannels,
    configWritable: writable,
    configPath: APO_DS_CFG,
  };
}

export function applyAudioDspConfig(cfg: AudioDspConfig): { ok: boolean; error?: string } {
  if (!fs.existsSync(APO_CONFIG_DIR)) {
    return { ok: false, error: '未检测到 Equalizer APO 安装目录' };
  }
  try {
    const content = buildEqualizerApoConfig(cfg);
    fs.writeFileSync(APO_DS_CFG, content, 'utf-8');

    // Ensure main config.txt includes dualsense-eq.txt if we have write permission
    try {
      const mainText = fs.existsSync(APO_MAIN_CFG)
        ? fs.readFileSync(APO_MAIN_CFG, 'utf-8')
        : '';
      if (!mainText.includes('dualsense-eq.txt')) {
        fs.writeFileSync(
          APO_MAIN_CFG,
          `# Managed by DualSense Studio\r\nInclude: dualsense-eq.txt\r\n`,
          'utf-8'
        );
      }
    } catch {
      // Non-fatal when running non-admin and config.txt already wired
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function openApoDeviceSelector(): { ok: boolean; error?: string } {
  if (!fs.existsSync(APO_DEVICE_SELECTOR)) {
    return { ok: false, error: '未找到 Equalizer APO DeviceSelector.exe' };
  }
  try {
    spawn(APO_DEVICE_SELECTOR, [], { detached: true, stdio: 'ignore' }).unref();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}
