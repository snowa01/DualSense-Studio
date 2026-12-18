import { ControllerInputState, TouchpadMouseSettings } from './types';
import { WinHelper } from './winHelper';

export class TouchpadMouseEngine {
  private prevT0 = { active: false, id: -1, x: 0, y: 0 };
  private prevT1 = { active: false, id: -1, x: 0, y: 0 };
  private touchStartAt = 0;
  private touchTravel = 0;
  private maxFingersInGesture = 0;
  private fracX = 0;
  private fracY = 0;
  private scrollAccum = 0;
  private leftDown = false;
  private prevPhysClick = false;
  private lastShortcutAt = 0;
  private prevShortcutCombo = false;

  public reset(helper: WinHelper): void {
    if (this.leftDown) {
      helper.sendLeftUp();
      this.leftDown = false;
    }
    this.prevT0.active = false;
    this.prevT1.active = false;
    this.prevPhysClick = false;
    this.fracX = 0;
    this.fracY = 0;
    this.scrollAccum = 0;
  }

  public process(
    state: ControllerInputState,
    cfg: TouchpadMouseSettings,
    paused: boolean,
    helper: WinHelper,
    onShortcutToggle: () => void
  ): void {
    const now = Date.now();

    // Shortcut combo: Create + Options toggles Touchpad Mouse ON/OFF cleanly (doesn't conflict with touchpad clicks!)
    if (cfg.shortcutEnabled) {
      const combo = state.buttons.create && state.buttons.options;
      if (combo && !this.prevShortcutCombo && now - this.lastShortcutAt > 450) {
        this.lastShortcutAt = now;
        this.prevShortcutCombo = true;
        this.reset(helper);
        onShortcutToggle();
        return;
      }
      this.prevShortcutCombo = combo;
      if (combo) return;
    }

    // Check hold-modifier activation mode (prevents accidental mouse signals inside games!)
    const mode = cfg.activationMode || 'holdCreate';
    const modifierHeld =
      mode === 'always'
        ? true
        : mode === 'holdL1'
        ? state.buttons.l1
        : state.buttons.create;

    // In 'always' mode, obey fullscreen auto-pause; in hold-modifier mode, user explicitly holds the modifier
    const effectivePaused = mode === 'always' && paused;

    if (!cfg.enabled || effectivePaused || !modifierHeld) {
      if (this.leftDown) this.reset(helper);
      this.prevT0.active = false;
      this.prevT1.active = false;
      this.prevPhysClick = state.buttons.touchpad;
      return;
    }

    const t0 = state.touchpad[0];
    const t1 = state.touchpad[1];
    const activeCount = (t0.active ? 1 : 0) + (t1.active ? 1 : 0);

    // Gesture start / end tracking for tap-to-click
    const wasTouching = this.prevT0.active || this.prevT1.active;
    if (!wasTouching && activeCount > 0) {
      this.touchStartAt = now;
      this.touchTravel = 0;
      this.maxFingersInGesture = activeCount;
      this.fracX = 0;
      this.fracY = 0;
      this.scrollAccum = 0;
    } else if (activeCount > 0) {
      if (activeCount > this.maxFingersInGesture) {
        this.maxFingersInGesture = activeCount;
      }
    } else if (wasTouching && activeCount === 0) {
      const dur = now - this.touchStartAt;
      if (cfg.tapToClick && !this.leftDown && dur >= 15 && dur <= 220 && this.touchTravel < 32) {
        if (this.maxFingersInGesture >= 2) {
          helper.sendRightClick();
        } else {
          helper.sendLeftDown();
          helper.sendLeftUp();
        }
      }
      this.maxFingersInGesture = 0;
      this.scrollAccum = 0;
    }

    // Two-finger vertical scroll
    if (t0.active && t1.active && this.prevT0.active && this.prevT1.active) {
      const avgY = (t0.y + t1.y) / 2;
      const prevAvgY = (this.prevT0.y + this.prevT1.y) / 2;
      const dy = avgY - prevAvgY;
      const avgX = (t0.x + t1.x) / 2;
      const prevAvgX = (this.prevT0.x + this.prevT1.x) / 2;
      this.touchTravel += Math.hypot(avgX - prevAvgX, dy);

      if (Math.abs(dy) < 180) {
        const dir = cfg.naturalScroll ? 1 : -1;
        this.scrollAccum += dy * dir * cfg.scrollSpeed * 2.2;
        if (Math.abs(this.scrollAccum) >= 18) {
          const wheelDelta = Math.trunc(this.scrollAccum);
          this.scrollAccum -= wheelDelta;
          helper.sendWheel(wheelDelta);
        }
      }
    } else if (t0.active && !t1.active && this.prevT0.active && this.prevT0.id === t0.id && this.maxFingersInGesture === 1) {
      const rawDx = t0.x - this.prevT0.x;
      const rawDy = t0.y - this.prevT0.y;
      const dist = Math.hypot(rawDx, rawDy);
      this.touchTravel += dist;

      if (dist > 0 && dist < 260) {
        const accel = dist > 18 ? 1.25 : 1.0;
        const scale = 0.62 * cfg.sensitivity * accel;
        this.fracX += rawDx * scale;
        this.fracY += rawDy * scale;
        const mx = Math.trunc(this.fracX);
        const my = Math.trunc(this.fracY);
        if (mx !== 0 || my !== 0) {
          this.fracX -= mx;
          this.fracY -= my;
          helper.sendMouseMove(mx, my);
        }
      }
    }

    // Physical Touchpad Click -> Left Click/Drag or Right Click (2 fingers or right edge)
    const physClick = state.buttons.touchpad;
    if (physClick && !this.prevPhysClick) {
      const isRightZone = activeCount >= 2 || (t0.active && t0.x > 1320);
      if (isRightZone) {
        helper.sendRightClick();
      } else {
        this.leftDown = true;
        helper.sendLeftDown();
      }
    } else if (!physClick && this.prevPhysClick) {
      if (this.leftDown) {
        this.leftDown = false;
        helper.sendLeftUp();
      }
    }

    this.prevPhysClick = physClick;
    this.prevT0 = { active: t0.active, id: t0.id, x: t0.x, y: t0.y };
    this.prevT1 = { active: t1.active, id: t1.id, x: t1.x, y: t1.y };
  }
}
