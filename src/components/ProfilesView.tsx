import React, { useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Minimize2,
  Monitor,
  Moon,
  Plus,
  Power,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import { AppSettings, ControllerProfile, ThemeMode } from '../types';
import { FluentBadge, FluentSettingRow, FluentToggle, PageHeader } from './FluentUI';

interface ProfilesViewProps {
  profiles: ControllerProfile[];
  activeProfile: ControllerProfile;
  settings: AppSettings;
  onSelectProfile: (id: string) => void;
  onCreateProfile: (p: ControllerProfile) => void;
  onDeleteProfile: (id: string) => void;
  onResetBuiltIns: () => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
}

export const ProfilesView: React.FC<ProfilesViewProps> = React.memo(({
  profiles,
  activeProfile,
  settings,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onResetBuiltIns,
  onUpdateSettings,
}) => {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const copy: ControllerProfile = {
      ...structuredClone(activeProfile),
      id: `custom-${Date.now()}`,
      name: trimmed,
      description: newDesc.trim() || '自定义 DualSense 配置文件',
      builtIn: false,
    };
    onCreateProfile(copy);
    setNewName('');
    setNewDesc('');
    showToast(`已创建并激活配置「${trimmed}」`);
  };

  const handleDuplicate = (p: ControllerProfile) => {
    const copy: ControllerProfile = {
      ...structuredClone(p),
      id: `custom-${Date.now()}`,
      name: `${p.name} (副本)`,
      builtIn: false,
    };
    onCreateProfile(copy);
    showToast(`已复制配置「${copy.name}」`);
  };

  const handleExport = async (id: string) => {
    const res = await window.dualsense.exportProfile(id);
    if (res.ok) showToast(`已导出配置至 ${res.filePath}`);
  };

  const handleImport = async () => {
    const res = await window.dualsense.importProfile();
    if (res.ok && res.profile) {
      showToast(`已导入配置「${res.profile.name}」`);
    } else if (res.error) {
      showToast(`导入失败：${res.error}`);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="配置与设置"
        subtitle="管理内置与自定义游戏配置文件，导入导出 JSON 并配置应用后台行为"
        right={
          <>
            <button
              onClick={handleImport}
              className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#60cdff]" /> 导入 JSON
            </button>
            <button
              onClick={() => {
                onResetBuiltIns();
                showToast('已恢复全部内置默认预设');
              }}
              className="fluent-btn px-3 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-zinc-300" /> 恢复内置预设
            </button>
          </>
        }
      />

      {toast && (
        <div className="px-4 py-2.5 rounded-[6px] bg-[#6ccb5f]/15 border border-[#6ccb5f]/40 text-[#9be892] text-xs font-medium">
          {toast}
        </div>
      )}

      {/* Create New Profile Bar */}
      <div className="fluent-card p-4 space-y-3">
        <div className="text-[13px] font-semibold text-white flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-[#60cdff]" /> 基于当前参数新建配置
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            placeholder="新配置名称（如：黑神话悟空 / 使命召唤）"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="sm:col-span-4 px-3 py-1.5 text-xs placeholder:text-zinc-500"
          />
          <input
            type="text"
            placeholder="配置备注描述（可选）"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="sm:col-span-6 px-3 py-1.5 text-xs placeholder:text-zinc-500"
          />
          <button
            onClick={handleCreate}
            disabled={!newName.trim()}
            className="sm:col-span-2 fluent-btn-accent px-3 py-1.5 text-xs disabled:opacity-40 flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> 新建配置
          </button>
        </div>
      </div>

      {/* Profile Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {profiles.map((p) => {
          const isActive = p.id === activeProfile.id;
          return (
            <div
              key={p.id}
              className={`relative fluent-card p-4 transition ${
                isActive ? 'border-[#60cdff]/50 bg-[#60cdff]/[0.07]' : ''
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#60cdff]" />
              )}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-white flex items-center gap-2">
                    <span className="truncate">{p.name}</span>
                    {p.builtIn && <FluentBadge tone="neutral">内置</FluentBadge>}
                    {isActive && <FluentBadge tone="accent">使用中</FluentBadge>}
                  </div>
                  <p className="text-xs text-zinc-400 mt-1">{p.description}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-mono text-zinc-300">
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.06]">
                  L2: {p.leftTrigger.mode}
                </span>
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.06]">
                  R2: {p.linkTriggers ? p.leftTrigger.mode : p.rightTrigger.mode}
                </span>
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.06]">
                  音质: {p.audioDsp?.preset ?? 'boseHaptic'}
                </span>
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.06]">
                  死区: {p.tuning.leftInnerDeadzone}%/{p.tuning.rightInnerDeadzone}%
                </span>
              </div>

              <div className="mt-3.5 pt-3 border-t border-white/[0.06] flex items-center justify-between">
                <button
                  onClick={() => onSelectProfile(p.id)}
                  disabled={isActive}
                  className={`px-3 py-1.5 text-xs transition cursor-pointer ${
                    isActive
                      ? 'fluent-btn text-[#60cdff] opacity-80 cursor-default'
                      : 'fluent-btn-accent'
                  }`}
                >
                  {isActive ? '当前已激活' : '应用此配置'}
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleDuplicate(p)}
                    className="fluent-btn p-1.5 text-zinc-300 cursor-pointer"
                    title="复制配置"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleExport(p.id)}
                    className="fluent-btn p-1.5 text-[#60cdff] cursor-pointer"
                    title="导出 JSON"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {!p.builtIn && (
                    <button
                      onClick={() => {
                        onDeleteProfile(p.id);
                        showToast(`已删除配置「${p.name}」`);
                      }}
                      className="fluent-btn p-1.5 text-zinc-400 hover:text-[#ff99a4] cursor-pointer"
                      title="删除配置"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Windows 11 Settings Expander-style Preference Rows */}
      <div className="space-y-2 pt-2">
        <h3 className="text-[13px] font-semibold text-zinc-300 px-0.5">外观与应用偏好设置</h3>

        <FluentSettingRow
          icon={
            (settings.themeMode || 'system') === 'light' ? (
              <Sun className="w-4 h-4" />
            ) : (settings.themeMode || 'system') === 'system' ? (
              <Monitor className="w-4 h-4" />
            ) : (
              <Moon className="w-4 h-4" />
            )
          }
          title="应用主题模式（默认自动跟随系统）"
          description="启动时自动读取 Windows 11 当前白天/夜晚主题，系统切换时同步刷新"
          control={
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'system', label: '跟随系统', icon: Monitor },
                  { id: 'light', label: '白天浅色', icon: Sun },
                  { id: 'dark', label: '夜晚深色', icon: Moon },
                ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = (settings.themeMode || 'system') === opt.id;
                return (
                  <button
                    key={opt.id}
                    onClick={() => onUpdateSettings({ themeMode: opt.id })}
                    className={`px-2.5 py-1.5 text-xs flex items-center gap-1.5 cursor-pointer ${
                      active ? 'fluent-btn-accent' : 'fluent-btn'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          }
        />

        <FluentSettingRow
          icon={<Minimize2 className="w-4 h-4" />}
          title="关闭窗口时最小化到系统托盘"
          description="保持后台自动切换配置、音频防抢占守护与触控板鼠标持续运行"
          control={
            <FluentToggle
              checked={settings.minimizeToTray}
              onChange={(checked) => onUpdateSettings({ minimizeToTray: checked })}
            />
          }
        />

        <FluentSettingRow
          icon={<Zap className="w-4 h-4" />}
          title="手柄连接时自动应用当前配置"
          description="USB 插入或蓝牙回连后自动写入自适应扳机、音频功放与 EQ 参数"
          control={
            <FluentToggle
              checked={settings.autoApplyProfile}
              onChange={(checked) => onUpdateSettings({ autoApplyProfile: checked })}
            />
          }
        />

        <FluentSettingRow
          icon={<Power className="w-4 h-4 text-[#ff99a4]" />}
          title="彻底退出应用"
          description="停止后台服务、复位自适应扳机并释放手柄 HID 控制权"
          control={
            <button
              onClick={() => window.dualsense.quitApp()}
              className="fluent-btn px-3.5 py-1.5 text-xs text-[#ff99a4] hover:bg-[#ff99a4]/10 flex items-center gap-1.5 cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" /> 彻底退出
            </button>
          }
        />
      </div>
    </div>
  );
});
