import { useCallback, useEffect, useRef, useState } from 'react';
import { ControllerInputState } from '../types';

export type NavDirection = 'up' | 'down' | 'left' | 'right';

interface GamepadNavOptions<T extends string> {
  tabs: readonly T[];
  activeTab: T;
  isLocked: boolean;
  homeTabId: T;
  onChangeTab: (next: T) => void;
  onUnlock: () => void;
  mainRef: React.RefObject<HTMLElement | null>;
}

const TESTER_HOLD_EXIT_MS = 1200;
const REPEAT_INITIAL_DELAY_MS = 340;
const REPEAT_INTERVAL_MS = 115;

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const raw = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), [role="switch"]:not([disabled])'
  );
  const list: HTMLElement[] = [];
  for (const el of raw) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      list.push(el);
    }
  }
  return list;
}

function setReactInputValue(el: HTMLInputElement | HTMLSelectElement, nextVal: string): void {
  const proto =
    el instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  descriptor?.set?.call(el, nextVal);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function adjustRangeSlider(slider: HTMLInputElement, deltaSign: -1 | 1): void {
  const min = Number(slider.min || '0');
  const max = Number(slider.max || '100');
  const rawStep = Number(slider.step || '1');
  const span = max - min;
  // Use comfortable console increments on wide 0..255 sliders while preserving fine steps on small ranges
  const effectiveStep = span >= 180 && rawStep === 1 ? 5 : rawStep;
  const cur = Number(slider.value);
  const next = Math.max(min, Math.min(max, Number((cur + deltaSign * effectiveStep).toFixed(4))));
  if (next !== cur) {
    setReactInputValue(slider, String(next));
  }
}

function stepSelectOption(sel: HTMLSelectElement, deltaSign: -1 | 1): void {
  const len = sel.options.length;
  if (len <= 1) return;
  const nextIdx = (sel.selectedIndex + deltaSign + len) % len;
  setReactInputValue(sel, sel.options[nextIdx].value);
}

export function useGamepadNavigation<T extends string>({
  tabs,
  activeTab,
  isLocked,
  homeTabId,
  onChangeTab,
  onUnlock,
  mainRef,
}: GamepadNavOptions<T>) {
  const [testerExitProgress, setTesterExitProgress] = useState(0);
  const [gamepadActive, setGamepadActive] = useState(false);

  const activeTabRef = useRef(activeTab);
  const isLockedRef = useRef(isLocked);
  const focusedElRef = useRef<HTMLElement | null>(null);
  const windowFocusedRef = useRef(typeof document !== 'undefined' ? document.hasFocus() : true);

  // Previous button state for clean rising-edge detection
  const prevBtnRef = useRef({
    l1: false,
    r1: false,
    cross: false,
    circle: false,
    options: false,
  });

  // Direction repeat state
  const dirStateRef = useRef<{
    dir: NavDirection | null;
    nextAt: number;
  }>({ dir: null, nextAt: 0 });

  // Hold-Circle-to-exit-tester state
  const circleHoldRef = useRef<{
    startAt: number | null;
    triggered: boolean;
    lastReportedPct: number;
  }>({ startAt: null, triggered: false, lastReportedPct: 0 });

  const clearVisualFocus = useCallback(() => {
    if (focusedElRef.current) {
      focusedElRef.current.classList.remove('gp-focus');
      focusedElRef.current = null;
    }
  }, []);

  const applyVisualFocus = useCallback((el: HTMLElement | null) => {
    if (focusedElRef.current && focusedElRef.current !== el) {
      focusedElRef.current.classList.remove('gp-focus');
    }
    focusedElRef.current = el;
    if (el) {
      el.classList.add('gp-focus');
      el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  // Keep refs synced & reset focus cleanly when tab or lock state changes
  useEffect(() => {
    activeTabRef.current = activeTab;
    isLockedRef.current = isLocked;
    clearVisualFocus();
    circleHoldRef.current = { startAt: null, triggered: false, lastReportedPct: 0 };
    setTesterExitProgress(0);
  }, [activeTab, isLocked, clearVisualFocus]);

  // Track window focus & clear controller focus ring on mouse movement
  useEffect(() => {
    const onFocus = () => {
      windowFocusedRef.current = true;
    };
    const onBlur = () => {
      windowFocusedRef.current = false;
      circleHoldRef.current = { startAt: null, triggered: false, lastReportedPct: 0 };
      setTesterExitProgress(0);
    };
    const onMouseDown = () => {
      clearVisualFocus();
      setGamepadActive(false);
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [clearVisualFocus]);

  const moveFocus = useCallback(
    (dir: NavDirection) => {
      const container = mainRef.current;
      const items = getFocusableElements(container);
      if (items.length === 0) return;

      const current =
        focusedElRef.current && container?.contains(focusedElRef.current)
          ? focusedElRef.current
          : null;

      // Special left/right handling for range sliders & select boxes
      if (current && (dir === 'left' || dir === 'right')) {
        if (current instanceof HTMLInputElement && current.type === 'range') {
          adjustRangeSlider(current, dir === 'right' ? 1 : -1);
          return;
        }
        if (current instanceof HTMLSelectElement) {
          stepSelectOption(current, dir === 'right' ? 1 : -1);
          return;
        }
      }

      if (!current) {
        applyVisualFocus(items[0]);
        return;
      }

      const curRect = current.getBoundingClientRect();
      const curX = curRect.left + curRect.width / 2;
      const curY = curRect.top + curRect.height / 2;

      let best: HTMLElement | null = null;
      let bestScore = Infinity;

      for (const el of items) {
        if (el === current) continue;
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const dx = cx - curX;
        const dy = cy - curY;

        let primary = 0;
        let cross = 0;
        if (dir === 'right') {
          if (dx <= 6) continue;
          primary = dx;
          cross = Math.abs(dy);
        } else if (dir === 'left') {
          if (dx >= -6) continue;
          primary = -dx;
          cross = Math.abs(dy);
        } else if (dir === 'down') {
          if (dy <= 6) continue;
          primary = dy;
          cross = Math.abs(dx);
        } else {
          if (dy >= -6) continue;
          primary = -dy;
          cross = Math.abs(dx);
        }

        const score = primary + cross * 2.35;
        if (score < bestScore) {
          bestScore = score;
          best = el;
        }
      }

      // Linear DOM fallback for up/down when spatial cone is empty (e.g. moving across wide grid sections)
      if (!best) {
        const idx = items.indexOf(current);
        if (dir === 'down' || dir === 'right') {
          best = items[(idx + 1) % items.length];
        } else {
          best = items[(idx - 1 + items.length) % items.length];
        }
      }

      if (best) applyVisualFocus(best);
    },
    [applyVisualFocus, mainRef]
  );

  // Processes raw 60fps controller packets directly without forcing React re-renders
  const processInput = useCallback(
    (st: ControllerInputState) => {
      if (!windowFocusedRef.current) return;

      const b = st.buttons;
      const now = performance.now();

      // ==================== MODE B: LOCKED BUTTON TESTER MODE ====================
      // Only active AFTER user explicitly enters testing mode!
      // All regular navigation is suspended so user can test every button freely.
      // Hold Circle (○) for 1.2s to unlock and exit testing mode.
      if (isLockedRef.current) {
        const hold = circleHoldRef.current;
        if (b.circle) {
          if (hold.startAt === null) {
            hold.startAt = now;
            hold.triggered = false;
          }
          if (!hold.triggered) {
            const pct = Math.min(1, (now - hold.startAt) / TESTER_HOLD_EXIT_MS);
            if (Math.abs(pct - hold.lastReportedPct) >= 0.02 || pct >= 1) {
              hold.lastReportedPct = pct;
              setTesterExitProgress(pct);
            }
            if (pct >= 1) {
              hold.triggered = true;
              hold.startAt = null;
              hold.lastReportedPct = 0;
              setTesterExitProgress(0);
              window.dualsense.testRumble(60, 120, 75);
              onUnlock();
            }
          }
        } else if (hold.startAt !== null || hold.lastReportedPct > 0) {
          hold.startAt = null;
          hold.triggered = false;
          hold.lastReportedPct = 0;
          setTesterExitProgress(0);
        }

        prevBtnRef.current = {
          l1: b.l1,
          r1: b.r1,
          cross: b.cross,
          circle: b.circle,
          options: b.options,
        };
        dirStateRef.current.dir = null;
        return;
      }

      // ==================== MODE A: NORMAL CONSOLE UI NAVIGATION ====================
      const prev = prevBtnRef.current;

      // 1. L1 / R1 — Switch Sidebar Tabs
      if (b.l1 && !prev.l1) {
        setGamepadActive(true);
        const idx = tabs.indexOf(activeTabRef.current);
        const nextTab = tabs[(idx - 1 + tabs.length) % tabs.length];
        onChangeTab(nextTab);
      } else if (b.r1 && !prev.r1) {
        setGamepadActive(true);
        const idx = tabs.indexOf(activeTabRef.current);
        const nextTab = tabs[(idx + 1) % tabs.length];
        onChangeTab(nextTab);
      }

      // 2. D-Pad or Left Stick — Spatial Focus Navigation & Slider Control
      let dir: NavDirection | null = null;
      if (b.dpadUp || st.sticks.lyNorm < -0.58) dir = 'up';
      else if (b.dpadDown || st.sticks.lyNorm > 0.58) dir = 'down';
      else if (b.dpadLeft || st.sticks.lxNorm < -0.58) dir = 'left';
      else if (b.dpadRight || st.sticks.lxNorm > 0.58) dir = 'right';

      if (dir) {
        setGamepadActive(true);
        if (dirStateRef.current.dir !== dir) {
          dirStateRef.current = { dir, nextAt: now + REPEAT_INITIAL_DELAY_MS };
          moveFocus(dir);
        } else if (now >= dirStateRef.current.nextAt) {
          dirStateRef.current.nextAt = now + REPEAT_INTERVAL_MS;
          moveFocus(dir);
        }
      } else {
        dirStateRef.current.dir = null;
      }

      // 3. Cross (×) — Confirm / Click Focused Control
      if (b.cross && !prev.cross) {
        setGamepadActive(true);
        const cur =
          focusedElRef.current && mainRef.current?.contains(focusedElRef.current)
            ? focusedElRef.current
            : null;
        if (cur) {
          if (cur instanceof HTMLSelectElement) {
            stepSelectOption(cur, 1);
          } else {
            cur.click();
          }
        } else {
          const testerStart = mainRef.current?.querySelector<HTMLElement>('[data-tester-start="true"]');
          if (testerStart) {
            testerStart.click();
          } else {
            const items = getFocusableElements(mainRef.current);
            if (items.length > 0) applyVisualFocus(items[0]);
          }
        }
      }

      // 4. Circle (○) — Back to Dashboard (or Clear Current Focus)
      if (b.circle && !prev.circle) {
        setGamepadActive(true);
        if (
          focusedElRef.current &&
          (focusedElRef.current instanceof HTMLInputElement ||
            focusedElRef.current instanceof HTMLSelectElement)
        ) {
          focusedElRef.current.blur();
          clearVisualFocus();
        } else if (activeTabRef.current !== homeTabId) {
          onChangeTab(homeTabId);
        } else {
          clearVisualFocus();
        }
      }

      // 5. Right Stick Y — Smooth Content Scrolling
      if (Math.abs(st.sticks.ryNorm) > 0.2 && mainRef.current) {
        mainRef.current.scrollTop += st.sticks.ryNorm * 16;
      }

      prevBtnRef.current = {
        l1: b.l1,
        r1: b.r1,
        cross: b.cross,
        circle: b.circle,
        options: b.options,
      };
    },
    [applyVisualFocus, clearVisualFocus, homeTabId, mainRef, moveFocus, onChangeTab, onUnlock, tabs]
  );

  return {
    processInput,
    testerExitProgress,
    gamepadActive,
  };
}
