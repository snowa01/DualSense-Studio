// DualSense Adaptive Trigger Effect Generator
// Ported from John "Nielk1" Klein's TriggerEffectGenerator (MIT License)
// Generates safe, verified 11-byte trigger command payloads for DualSense firmware.

import { TriggerEffectConfig } from './types';

export const TriggerEffectType = {
  Off: 0x05,
  Feedback: 0x21,
  Bow: 0x22,
  Galloping: 0x23,
  Weapon: 0x25,
  Vibration: 0x26,
  Machine: 0x27,
} as const;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function makeOff(): Uint8Array {
  const out = new Uint8Array(11);
  out[0] = TriggerEffectType.Off;
  return out;
}

function buildMultiPositionFeedback(strengths: number[]): Uint8Array {
  if (!strengths.some((s) => s > 0)) {
    return makeOff();
  }
  let forceZones = 0;
  let activeZones = 0;
  for (let i = 0; i < 10; i++) {
    const s = clamp(strengths[i] ?? 0, 0, 8);
    if (s > 0) {
      const forceValue = (s - 1) & 0x07;
      // Use unsigned arithmetic via BigInt to avoid 32-bit signed bit-shift overflow
      forceZones = Number(BigInt(forceZones) | (BigInt(forceValue) << BigInt(3 * i)));
      activeZones |= 1 << i;
    }
  }
  const fz = BigInt(forceZones);
  const out = new Uint8Array(11);
  out[0] = TriggerEffectType.Feedback;
  out[1] = activeZones & 0xff;
  out[2] = (activeZones >> 8) & 0xff;
  out[3] = Number((fz >> 0n) & 0xffn);
  out[4] = Number((fz >> 8n) & 0xffn);
  out[5] = Number((fz >> 16n) & 0xffn);
  out[6] = Number((fz >> 24n) & 0xffn);
  return out;
}

export function encodeTriggerEffect(cfg: TriggerEffectConfig): Uint8Array {
  switch (cfg.mode) {
    case 'off':
      return makeOff();

    case 'feedback': {
      const position = clamp(cfg.position, 0, 9);
      const strength = clamp(cfg.strength, 0, 8);
      if (strength <= 0) return makeOff();
      const zones = new Array<number>(10).fill(0);
      for (let i = position; i < 10; i++) zones[i] = strength;
      return buildMultiPositionFeedback(zones);
    }

    case 'multiZone': {
      const zones = new Array<number>(10).fill(0).map((_, i) => clamp(cfg.zones?.[i] ?? 0, 0, 8));
      return buildMultiPositionFeedback(zones);
    }

    case 'slope': {
      const startPos = clamp(cfg.startPosition, 0, 8);
      const endPos = clamp(cfg.endPosition, startPos + 1, 9);
      const startStr = clamp(cfg.strength, 1, 8);
      const endStr = clamp(cfg.endStrength, 1, 8);
      const zones = new Array<number>(10).fill(0);
      const slope = (endStr - startStr) / (endPos - startPos);
      for (let i = startPos; i < 10; i++) {
        if (i <= endPos) {
          zones[i] = clamp(Math.round(startStr + slope * (i - startPos)), 1, 8);
        } else {
          zones[i] = endStr;
        }
      }
      return buildMultiPositionFeedback(zones);
    }

    case 'weapon': {
      const startPos = clamp(cfg.startPosition, 2, 7);
      const endPos = clamp(cfg.endPosition, startPos + 1, 8);
      const strength = clamp(cfg.strength, 0, 8);
      if (strength <= 0) return makeOff();
      const startAndStopZones = (1 << startPos) | (1 << endPos);
      const out = new Uint8Array(11);
      out[0] = TriggerEffectType.Weapon;
      out[1] = startAndStopZones & 0xff;
      out[2] = (startAndStopZones >> 8) & 0xff;
      out[3] = (strength - 1) & 0x07;
      return out;
    }

    case 'vibration': {
      const position = clamp(cfg.position, 0, 9);
      const amplitude = clamp(cfg.amplitude, 0, 8);
      const frequency = clamp(cfg.frequency, 0, 255);
      if (amplitude <= 0 || frequency <= 0) return makeOff();
      const strengthValue = (amplitude - 1) & 0x07;
      let ampZones = 0n;
      let activeZones = 0;
      for (let i = position; i < 10; i++) {
        ampZones |= BigInt(strengthValue) << BigInt(3 * i);
        activeZones |= 1 << i;
      }
      const out = new Uint8Array(11);
      out[0] = TriggerEffectType.Vibration;
      out[1] = activeZones & 0xff;
      out[2] = (activeZones >> 8) & 0xff;
      out[3] = Number((ampZones >> 0n) & 0xffn);
      out[4] = Number((ampZones >> 8n) & 0xffn);
      out[5] = Number((ampZones >> 16n) & 0xffn);
      out[6] = Number((ampZones >> 24n) & 0xffn);
      out[9] = frequency;
      return out;
    }

    case 'bow': {
      const startPos = clamp(cfg.startPosition, 0, 7);
      const endPos = clamp(cfg.endPosition, startPos + 1, 8);
      const strength = clamp(cfg.strength, 0, 8);
      const snapForce = clamp(cfg.snapForce, 0, 8);
      if (strength <= 0 || snapForce <= 0) return makeOff();
      const startAndStopZones = (1 << startPos) | (1 << endPos);
      const forcePair = (((strength - 1) & 0x07) << 0) | (((snapForce - 1) & 0x07) << 3);
      const out = new Uint8Array(11);
      out[0] = TriggerEffectType.Bow;
      out[1] = startAndStopZones & 0xff;
      out[2] = (startAndStopZones >> 8) & 0xff;
      out[3] = forcePair & 0xff;
      out[4] = (forcePair >> 8) & 0xff;
      return out;
    }

    case 'galloping': {
      const startPos = clamp(cfg.startPosition, 0, 8);
      const endPos = clamp(cfg.endPosition, startPos + 1, 9);
      const firstFoot = clamp(cfg.firstFoot, 0, 6);
      const secondFoot = clamp(cfg.secondFoot, firstFoot + 1, 7);
      const frequency = clamp(cfg.frequency, 0, 255);
      if (frequency <= 0) return makeOff();
      const startAndStopZones = (1 << startPos) | (1 << endPos);
      const timeAndRatio = ((secondFoot & 0x07) << 0) | ((firstFoot & 0x07) << 3);
      const out = new Uint8Array(11);
      out[0] = TriggerEffectType.Galloping;
      out[1] = startAndStopZones & 0xff;
      out[2] = (startAndStopZones >> 8) & 0xff;
      out[3] = timeAndRatio & 0xff;
      out[4] = frequency;
      return out;
    }

    case 'machine': {
      const startPos = clamp(cfg.startPosition, 0, 8);
      const endPos = clamp(cfg.endPosition, startPos + 1, 9);
      const ampA = clamp(cfg.amplitudeA, 0, 7);
      const ampB = clamp(cfg.amplitudeB, 0, 7);
      const frequency = clamp(cfg.frequency, 0, 255);
      const period = clamp(cfg.period, 1, 255);
      if (frequency <= 0) return makeOff();
      const startAndStopZones = (1 << startPos) | (1 << endPos);
      const strengthPair = ((ampA & 0x07) << 0) | ((ampB & 0x07) << 3);
      const out = new Uint8Array(11);
      out[0] = TriggerEffectType.Machine;
      out[1] = startAndStopZones & 0xff;
      out[2] = (startAndStopZones >> 8) & 0xff;
      out[3] = strengthPair & 0xff;
      out[4] = frequency;
      out[5] = period;
      return out;
    }

    default:
      return makeOff();
  }
}
