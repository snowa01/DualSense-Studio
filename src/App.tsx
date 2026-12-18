import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AudioWaveform,
  Battery,
  BatteryCharging,
  Bluetooth,
  FolderOpen,
  Gamepad2,
  Info,
  LayoutDashboard,
  Moon,
  Sliders,
  Sparkles,
  Sun,
  Usb,
  Zap,
} from 'lucide-react';
import { AppSettings, AppSnapshot, ControllerInputState, ControllerProfile, ThemeMode } from './types';
import { TitleBar } from './components/TitleBar';
import { DashboardView } from './components/DashboardView';
import { TesterView } from './components/TesterView';
import { TriggersView } from './components/TriggersView';
import { PerformanceView } from './components/PerformanceView';
import { AudioDspView } from './components/AudioDspView';
import { SmartAssistantView } from './components/SmartAssistantView';
import { ProfilesView } from './components/ProfilesView';
import { AboutView } from './components/AboutView';
import { useGamepadNavigation } from './hooks/useGamepadNavigation';

type NavTab =
  | 'dashboard'
  | 'tester'
  | 'triggers'
  | 'performance'
  | 'audioDsp'
  | 'smart'
  | 'profiles'
  | 'about';

const LIVE_TABS: ReadonlySet<NavTab> = new Set(['dashboard', 'tester', 'triggers', 'performance']);

const ALL_TABS: readonly NavTab[] = [
  'dashboard',
  'tester',
  'triggers',
  'performance',
  'audioDsp',
  'smart',
  'profiles',
  'about',
];

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: '设备总览', icon: LayoutDashboard },
  { id: 'tester', label: '按键与传感器', icon: Activity },
  { id: 'triggers', label: '自适应扳机', icon: Zap },
  { id: 'performance', label: '回报率与性能', icon: Sliders },
  { id: 'audioDsp', label: 'Bose / 杜比调音', icon: AudioWaveform },
  { id: 'smart', label: '智能助手', icon: Sparkles },
  { id: 'profiles', label: '配置与设置', icon: FolderOpen },
];

function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'light') return 'light';
  if (mode === 'dark') return 'dark';
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export default function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [inputState, setInputState] = useState<ControllerInputState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [testerLocked, setTesterLocked] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>('dark');

  const mainRef = useRef<HTMLElement | null>(null);
  const activeTabRef = useRef<NavTab>('dashboard');
  const latestInputRef = useRef<ControllerInputState | null>(null);
  const lastSlowCommitRef = useRef<number>(0);

  const handleTabChange = useCallback((next: NavTab) => {
    setTesterLocked(false);
    setActiveTab(next);
  }, []);

  const handleUnlockTester = useCallback(() => {
    setTesterLocked(false);
  }, []);

  const { processInput, testerExitProgress } = useGamepadNavigation<NavTab>({
    tabs: ALL_TABS,
    activeTab,
    isLocked: activeTab === 'tester' && testerLocked,
    homeTabId: 'dashboard',
    onChangeTab: handleTabChange,
    onUnlock: handleUnlockTester,
    mainRef,
  });

  const processInputRef = useRef(processInput);
  processInputRef.current = processInput;

  // Apply Win11 Light / Dark theme cleanly to <html data-theme="...">
  const themeMode: ThemeMode = snapshot?.settings.themeMode || 'dark';
  useEffect(() => {
    const apply = () => {
      const eff = resolveEffectiveTheme(themeMode);
      setResolvedTheme(eff);
      document.documentElement.dataset.theme = eff;
    };
    apply();
    if (themeMode === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [themeMode]);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (LIVE_TABS.has(activeTab) && latestInputRef.current) {
      setInputState(latestInputRef.current);
    }
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  useEffect(() => {
    window.dualsense.getSnapshot().then((s) => setSnapshot(s));
    const unsubSnap = window.dualsense.onSnapshot((s) => setSnapshot(s));
    const unsubInput = window.dualsense.onInputState((st) => {
      latestInputRef.current = st;

      // Always feed 60fps input to DualSense UI navigation engine (zero React re-render overhead!)
      processInputRef.current(st);

      if (LIVE_TABS.has(activeTabRef.current)) {
        setInputState(st);
      } else {
        const now = performance.now();
        if (now - lastSlowCommitRef.current >= 1000) {
          lastSlowCommitRef.current = now;
          setInputState(st);
        }
      }
    });

    return () => {
      unsubSnap();
      unsubInput();
    };
  }, []);

  const activeDevice = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.devices.find((d) => d.id === snapshot.selectedDeviceId) ||
      snapshot.devices[0] ||
      null
    );
  }, [snapshot]);

  const activeProfile = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.profiles.find((p) => p.id === snapshot.activeProfileId) ||
      snapshot.profiles[0] ||
      null
    );
  }, [snapshot]);

  const handleUpdateProfile = useCallback((next: ControllerProfile) => {
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            profiles: prev.profiles.map((p) => (p.id === next.id ? next : p)),
          }
        : prev
    );
    window.dualsense.updateProfile(next);
  }, []);

  const handleSelectDevice = useCallback((id: string) => {
    window.dualsense.selectDevice(id);
  }, []);

  const handleRefreshDevices = useCallback(() => {
    window.dualsense.refreshDevices();
  }, []);

  const handleSelectProfile = useCallback((id: string) => {
    window.dualsense.setActiveProfile(id);
  }, []);

  const handleCreateProfile = useCallback((p: ControllerProfile) => {
    window.dualsense.createProfile(p);
  }, []);

  const handleDeleteProfile = useCallback((id: string) => {
    window.dualsense.deleteProfile(id);
  }, []);

  const handleResetBuiltIns = useCallback(() => {
    window.dualsense.resetBuiltInProfiles();
  }, []);

  const handleUpdateSettings = useCallback((partial: Partial<AppSettings>) => {
    window.dualsense.updateSettings(partial);
  }, []);

  const handleNavigate = useCallback((tab: string) => {
    setTesterLocked(false);
    setActiveTab(tab as NavTab);
  }, []);

  const handleQuickToggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === 'dark' ? 'light' : 'dark';
    window.dualsense.updateSettings({ themeMode: next });
  }, [resolvedTheme]);

  const titleSubtitle = activeDevice
    ? `${activeDevice.isEdge ? 'DualSense Edge' : 'DualSense'} · ${activeProfile?.name ?? ''}`
    : undefined;

  if (!snapshot || !activeProfile) {
    return (
      <div className="mica-shell h-screen w-screen flex flex-col overflow-hidden">
        <TitleBar />
        <div className="flex-1 flex items-center justify-center text-zinc-400 text-xs">
          正在初始化 DualSense Studio HID 引擎...
        </div>
      </div>
    );
  }

  const batteryPct = inputState?.battery.percent ?? 0;
  const batteryCharging =
    inputState?.battery.state === 'charging' || inputState?.battery.state === 'full';
  const ringCircumference = 2 * Math.PI * 16;

  return (
    <div className="mica-shell h-screen w-screen flex flex-col text-zinc-100 overflow-hidden relative">
      <TitleBar subtitle={titleSubtitle} />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Authentic Windows 11 Left NavigationView Sidebar */}
        <aside className="w-[224px] shrink-0 flex flex-col justify-between px-2.5 pb-3 pt-1 select-none">
          <div className="space-y-2">
            <nav className="space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className={`relative w-full h-9 px-3 rounded-[6px] text-[13px] flex items-center gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/[0.068] text-white font-medium'
                        : 'text-zinc-300 hover:bg-white/[0.042] hover:text-white font-normal'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#60cdff]" />
                    )}
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#60cdff]' : 'text-zinc-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="pt-2 border-t border-white/[0.06] space-y-0.5">
              <button
                onClick={() => setActiveTab('about')}
                className={`relative w-full h-9 px-3 rounded-[6px] text-[13px] flex items-center gap-3 transition-colors cursor-pointer ${
                  activeTab === 'about'
                    ? 'bg-white/[0.068] text-white font-medium'
                    : 'text-zinc-300 hover:bg-white/[0.042] hover:text-white font-normal'
                }`}
              >
                {activeTab === 'about' && (
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#60cdff]" />
                )}
                <Info
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === 'about' ? 'text-[#60cdff]' : 'text-zinc-400'
                  }`}
                />
                <span className="truncate">关于与条款</span>
              </button>

              <button
                onClick={handleQuickToggleTheme}
                className="w-full h-9 px-3 rounded-[6px] text-[13px] text-zinc-300 hover:bg-white/[0.042] hover:text-white flex items-center justify-between transition-colors cursor-pointer"
                title="快速切换白天 / 夜晚模式"
              >
                <span className="flex items-center gap-3">
                  {resolvedTheme === 'dark' ? (
                    <Sun className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-zinc-400" />
                  )}
                  <span>{resolvedTheme === 'dark' ? '切换白天模式' : '切换夜晚模式'}</span>
                </span>
              </button>
            </div>
          </div>

          {/* Compact Live Controller Status Card */}
          <div className="fluent-card p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    activeDevice ? 'bg-[#6ccb5f]' : 'bg-zinc-500'
                  }`}
                />
                <span className="text-xs font-semibold text-white truncate">
                  {activeDevice ? (activeDevice.isEdge ? 'DS Edge' : 'DualSense') : '未连接手柄'}
                </span>
              </div>
              {activeDevice && (
                <span className="inline-flex items-center gap-1 text-[10.5px] px-1.5 py-0.5 rounded bg-white/[0.07] text-[#60cdff] shrink-0">
                  {activeDevice.connection === 'usb' ? (
                    <>
                      <Usb className="w-3 h-3" /> USB
                    </>
                  ) : (
                    <>
                      <Bluetooth className="w-3 h-3" /> BT
                    </>
                  )}
                </span>
              )}
            </div>

            {activeDevice && (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="flex items-center gap-1">
                      {batteryCharging ? (
                        <BatteryCharging className="w-3.5 h-3.5 text-[#6ccb5f]" />
                      ) : (
                        <Battery className="w-3.5 h-3.5 text-[#60cdff]" />
                      )}
                      电量
                    </span>
                    <span className="font-mono text-zinc-200 tabular-nums">{batteryPct}%</span>
                  </div>
                  <div className="h-1 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        batteryPct <= 20 ? 'bg-[#ff99a4]' : batteryCharging ? 'bg-[#6ccb5f]' : 'bg-[#60cdff]'
                      }`}
                      style={{ width: `${Math.max(4, Math.min(100, batteryPct))}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/[0.06]">
                  <span className="text-zinc-400">回报率</span>
                  <span className="font-mono text-[#60cdff] font-semibold tabular-nums">
                    {inputState?.pollingRateHz ?? 0} Hz
                  </span>
                </div>
              </>
            )}

            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-white/[0.06]">
              <span className="text-zinc-400 shrink-0">配置</span>
              <span className="text-zinc-200 truncate max-w-[125px]" title={activeProfile.name}>
                {activeProfile.name}
              </span>
            </div>
          </div>
        </aside>

        {/* Windows 11 Rounded Layer Content Surface + Bottom Controller Hint Bar */}
        <div className="win-content-pane rounded-tl-[10px] flex-1 flex flex-col min-w-0 overflow-hidden">
          <main ref={mainRef} className="flex-1 overflow-y-auto px-6 py-5">
            <div className="max-w-[1240px] mx-auto pb-4">
              {activeTab === 'dashboard' && (
                <DashboardView
                  devices={snapshot.devices}
                  selectedDeviceId={snapshot.selectedDeviceId}
                  activeDevice={activeDevice}
                  inputState={inputState}
                  profiles={snapshot.profiles}
                  activeProfile={activeProfile}
                  micMuted={snapshot.micMuted}
                  onSelectDevice={handleSelectDevice}
                  onRefreshDevices={handleRefreshDevices}
                  onSelectProfile={handleSelectProfile}
                  onNavigate={handleNavigate}
                />
              )}

              {activeTab === 'tester' && (
                <TesterView
                  inputState={inputState}
                  profile={activeProfile}
                  micMuted={snapshot.micMuted}
                  locked={testerLocked}
                  onSetLocked={setTesterLocked}
                />
              )}

              {activeTab === 'triggers' && (
                <TriggersView
                  profile={activeProfile}
                  inputState={inputState}
                  onChangeProfile={handleUpdateProfile}
                />
              )}

              {activeTab === 'performance' && (
                <PerformanceView
                  activeDevice={activeDevice}
                  profile={activeProfile}
                  inputState={inputState}
                  onChangeProfile={handleUpdateProfile}
                />
              )}

              {activeTab === 'audioDsp' && (
                <AudioDspView
                  profile={activeProfile}
                  onChangeProfile={handleUpdateProfile}
                />
              )}

              {activeTab === 'smart' && (
                <SmartAssistantView
                  devices={snapshot.devices}
                  batteryPercent={batteryPct}
                  profiles={snapshot.profiles}
                  settings={snapshot.settings}
                  foregroundApp={snapshot.foregroundApp}
                  autoProfileMatchedRuleId={snapshot.autoProfileMatchedRuleId}
                  touchpadMousePaused={snapshot.touchpadMousePaused}
                  onUpdateSettings={handleUpdateSettings}
                />
              )}

              {activeTab === 'profiles' && (
                <ProfilesView
                  profiles={snapshot.profiles}
                  activeProfile={activeProfile}
                  settings={snapshot.settings}
                  onSelectProfile={handleSelectProfile}
                  onCreateProfile={handleCreateProfile}
                  onDeleteProfile={handleDeleteProfile}
                  onResetBuiltIns={handleResetBuiltIns}
                  onUpdateSettings={handleUpdateSettings}
                />
              )}

              {activeTab === 'about' && <AboutView />}
            </div>
          </main>

          {/* Sleek PS5-Style DualSense Controller Navigation Status Bar */}
          {activeDevice && (
            <footer className="h-8 px-5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-[11px] text-zinc-400 shrink-0 select-none">
              <div className="flex items-center gap-1.5 text-[#60cdff] font-medium shrink-0">
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>
                  {activeTab === 'tester' && testerLocked
                    ? '按键检测已锁定（自由测全键）'
                    : '支持手柄操控界面'}
                </span>
              </div>

              {activeTab === 'tester' && testerLocked ? (
                <div className="flex items-center gap-2 text-zinc-300">
                  <span>所有导航已暂停，可随意按压全部 19 颗按键与摇杆</span>
                  <span className="text-zinc-500">·</span>
                  <span className="font-semibold text-[#60cdff]">长按 ○ 圆圈键 (1.2秒) 退出检测</span>
                </div>
              ) : (
                <div className="flex items-center gap-3.5 truncate">
                  <span>
                    <b className="text-zinc-200 font-mono">L1 / R1</b> 切换页面
                  </span>
                  <span>
                    <b className="text-zinc-200">十字键 / 左摇杆</b> 移动焦点与调滑块
                  </span>
                  <span>
                    <b className="text-zinc-200">×</b> {activeTab === 'tester' ? '开始全按键检测' : '确认'}
                  </span>
                  <span>
                    <b className="text-zinc-200">○</b> 返回
                  </span>
                  <span className="hidden xl:inline">
                    <b className="text-zinc-200">右摇杆</b> 滚动
                  </span>
                </div>
              )}
            </footer>
          )}
        </div>
      </div>

      {/* Floating PS5-Style Circular Hold-○-to-Exit HUD inside Locked Tester Mode */}
      {activeTab === 'tester' && testerLocked && testerExitProgress > 0.04 && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div className="fluent-card px-4 py-2.5 flex items-center gap-3 shadow-2xl border-[#60cdff]/50">
            <div className="relative w-10 h-10 flex items-center justify-center">
              <svg viewBox="0 0 40 40" className="w-10 h-10 -rotate-90">
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="3.2"
                />
                <circle
                  cx="20"
                  cy="20"
                  r="16"
                  fill="none"
                  stroke="var(--win-accent)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - testerExitProgress)}
                />
              </svg>
              <span className="absolute text-sm font-bold text-[#ff7b8a]">○</span>
            </div>
            <div>
              <div className="text-xs font-semibold text-white">正在退出按键检测...</div>
              <div className="text-[11px] text-zinc-400 font-mono tabular-nums">
                按住 ○ 圆圈键不放 ({Math.round(testerExitProgress * 100)}%)
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
