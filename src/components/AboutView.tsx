import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Gamepad2,
  Lock,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import appIconImg from '../assets/app-icon.png';
import { FluentBadge, PageHeader } from './FluentUI';

interface AccordionItemProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const FluentExpander: React.FC<AccordionItemProps> = ({
  icon,
  title,
  subtitle,
  defaultOpen = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="fluent-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-white/[0.05] border border-white/[0.06] flex items-center justify-center text-[#60cdff] shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-white">{title}</div>
            <div className="text-[11.5px] text-zinc-400 mt-0.5">{subtitle}</div>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
        )}
      </button>
      {open && (
        <div className="px-5 py-4 border-t border-white/[0.06] text-xs text-zinc-300 leading-relaxed space-y-2.5">
          {children}
        </div>
      )}
    </div>
  );
};

export const AboutView: React.FC = React.memo(() => {
  return (
    <div className="space-y-4">
      <PageHeader
        title="关于 DualSense Studio"
        subtitle="应用版本信息、手柄操控说明、使用条款、隐私声明与开源许可协议"
      />

      {/* Hero App Identity Card */}
      <div className="fluent-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={appIconImg}
            alt="DualSense Studio"
            className="w-16 h-16 rounded-2xl shadow-lg shrink-0"
            draggable={false}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-white">DualSense Studio</h2>
              <FluentBadge tone="accent">v2.2.1</FluentBadge>
              <FluentBadge tone="neutral">Windows 11 Fluent 2</FluentBadge>
            </div>
            <p className="text-xs text-zinc-400 mt-1">
              面向 Windows 11 的 DualSense / DualSense Edge 专业控制器管理与硬件诊断套件
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-mono text-zinc-400">
              <span>Electron · React 19 · TypeScript · node-hid</span>
              <span>·</span>
              <span>MIT License</span>
            </div>
          </div>
        </div>
      </div>

      {/* Controller Navigation Quick Guide */}
      <div className="fluent-card p-4 space-y-3">
        <div className="text-[13.5px] font-semibold text-white flex items-center gap-2">
          <Gamepad2 className="w-4 h-4 text-[#60cdff]" /> 手柄操控软件界面快捷指南
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {[
            { key: 'L1 / R1', desc: '快速切换左侧导航页面' },
            { key: '十字键 / 左摇杆', desc: '在页面控件间移动焦点；聚焦滑块时左右调节数值' },
            { key: '× 叉键', desc: '确认点击按钮、切换开关或下拉选项' },
            { key: '○ 圆圈键', desc: '取消当前输入焦点，或快速返回「设备总览」' },
            { key: '右摇杆 上下', desc: '平滑上下滚动当前页面内容' },
            { key: '长按 ○ (1.2秒)', desc: '选入「开始全按键检测」锁定后，长按 ○ 键退出锁定恢复导航' },
          ].map((item) => (
            <div key={item.key} className="fluent-subcard p-2.5 flex items-start gap-2.5">
              <span className="px-2 py-0.5 rounded bg-[#60cdff]/15 text-[#60cdff] font-mono text-[11px] font-semibold shrink-0">
                {item.key}
              </span>
              <span className="text-zinc-300 text-[11.5px] leading-snug">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Legal, Terms, Privacy & Open-Source Expanders */}
      <div className="space-y-2.5">
        <FluentExpander
          icon={<FileText className="w-4 h-4" />}
          title="使用条款与最终用户协议（Terms of Use）"
          subtitle="软件授权范围、使用规范与功能说明"
          defaultOpen
        >
          <p>
            1. <b>授权许可</b>：DualSense Studio 为免费开源的 Windows 桌面工具，依据 <b>MIT 许可证</b> 向个人用户授予使用、学习与修改权限。本软件按「现状（AS IS）」提供，不附带任何明示或暗示的商业适销性或特定用途适用性担保。
          </p>
          <p>
            2. <b>USB 回报率超频功能</b>：软件内置微软认证签名版 <span className="font-mono">hidusbf (NoPatch)</span> 过滤驱动，仅在用户主动点击切换频率并授予 UAC 管理员权限后才对 DualSense USB 设备生效。您可随时在「回报率与性能」页面一键恢复默认 250Hz 或彻底卸载该驱动。
          </p>
          <p>
            3. <b>音频 DSP 与 Equalizer APO</b>：Bose / 杜比风格调音 presets 为基于参数均衡器（PEQ）与 4 声道低通分频的声学风格模拟方案，并非 Bose Corporation 或 Dolby Laboratories 官方授权组件；所有音频配置仅作用于 DualSense 播放设备，不修改系统其他声卡。
          </p>
          <p>
            4. <b>防反作弊提醒</b>：本软件仅通过标准 Windows HID 与 CoreAudio 接口控制手柄参数，不注入任何游戏进程、不提供宏连发或自动瞄准等破坏游戏公平性的功能。
          </p>
        </FluentExpander>

        <FluentExpander
          icon={<ShieldAlert className="w-4 h-4" />}
          title="商标权属与免责声明（Trademarks & Disclaimer）"
          subtitle="第三方独立工具声明与知识产权归属"
        >
          <p>
            • 本软件为独立第三方开发项目，与 <b>Sony Interactive Entertainment Inc.（索尼互动娱乐）</b>、<b>Microsoft Corporation</b>、<b>Bose Corporation</b> 及 <b>Dolby Laboratories</b> 均无隶属、赞助或官方合作关系。
          </p>
          <p>
            • 「PlayStation」「PS5」「DualSense」「DualSense Edge」及相关按键符号均为 Sony Interactive Entertainment Inc. 的注册商标或商标；「Windows」「Fluent Design」为 Microsoft Corporation 的注册商标；「Bose」「Dolby」分别归属其各自版权与商标持有人。文中提及仅用于硬件兼容性与声学风格说明。
          </p>
          <p>
            • 因不当调节过高功放增益、异常 USB 供电或第三方系统修改导致的硬件磨损或数据问题，需由用户自行评估并承担相应风险。建议保持推荐档位（1000Hz 回报率、+12dB 硬件功放增益）。
          </p>
        </FluentExpander>

        <FluentExpander
          icon={<Lock className="w-4 h-4" />}
          title="隐私政策与本地数据说明（Privacy Statement）"
          subtitle="100% 离线本地运行 · 零遥测 · 零云端上传"
        >
          <p>
            • <b>零数据收集</b>：DualSense Studio 完全在您的本地电脑运行，<b>不连接任何远程服务器、不上传硬件序列号/MAC 地址、不收集任何按键记录或前台应用日志</b>。
          </p>
          <p>
            • <b>前台进程监测说明</b>：当您启用「按游戏自动切换配置」或「全屏自动暂停触控板鼠标」时，软件仅在内存中读取当前前台窗口的进程文件名（如 <span className="font-mono">game.exe</span>）用于本地规则匹配，不会记录或上传任何窗口内容。
          </p>
          <p>
            • <b>本地存储位置</b>：您的自定义配置与偏好设置仅保存于本机 <span className="font-mono">%APPDATA%\DualSense Studio\dualsense-studio-store.json</span>，卸载或删除该文件即可完全清除全部本地数据。
          </p>
        </FluentExpander>

        <FluentExpander
          icon={<Scale className="w-4 h-4" />}
          title="开源许可与第三方组件致谢（Open Source Licenses）"
          subtitle="核心框架、底层驱动与协议参考列表"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              { name: 'Electron', lic: 'MIT License', desc: '跨平台桌面应用运行时与 Win11 Mica 窗口集成' },
              { name: 'React & React DOM', lic: 'MIT License', desc: '声明式用户界面渲染框架' },
              { name: 'Tailwind CSS', lic: 'MIT License', desc: '原子化样式系统与 Fluent 2 深浅双主题适配' },
              { name: 'Lucide Icons', lic: 'ISC License', desc: '开源矢量界面图标库' },
              { name: 'node-hid', lic: 'MIT / X11', desc: 'USB 与蓝牙底层原生 HID 通信封装' },
              { name: 'hidusbf (LordOfMice)', lic: 'Freeware / MS Signed', desc: '微软认证签名 USB 轮询率过滤驱动 (NoPatch)' },
              { name: 'Equalizer APO', lic: 'GPL v2', desc: '独立安装的系统级音频 DSP 引擎（通过文本配置热重载交互）' },
              { name: 'TriggerEffectGenerator (Nielk1)', lic: 'MIT License', desc: 'DualSense 自适应扳机固件参数编码参考' },
            ].map((lib) => (
              <div key={lib.name} className="fluent-subcard p-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white text-xs">{lib.name}</span>
                  <span className="text-[10.5px] font-mono text-[#60cdff]">{lib.lic}</span>
                </div>
                <div className="text-[11px] text-zinc-400">{lib.desc}</div>
              </div>
            ))}
          </div>
        </FluentExpander>
      </div>
    </div>
  );
});
