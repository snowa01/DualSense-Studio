import React from 'react';
import { Minus, Square, X } from 'lucide-react';
import appIconImg from '../assets/app-icon.png';

interface TitleBarProps {
  subtitle?: string;
}

export const TitleBar: React.FC<TitleBarProps> = React.memo(({ subtitle }) => {
  return (
    <header className="titlebar-drag h-10 flex items-center justify-between pl-3.5 pr-0 shrink-0 select-none">
      {/* Win11 DualSense App Icon + Title */}
      <div className="flex items-center gap-2.5">
        <img
          src={appIconImg}
          alt="DualSense Studio"
          className="w-5 h-5 rounded-[4px] shadow-sm pointer-events-none"
          draggable={false}
        />
        <span className="text-[12.5px] font-semibold text-zinc-100 tracking-[-0.01em]">
          DualSense Studio
        </span>
        <span className="text-[10.5px] text-zinc-400 font-normal">v2.2.1</span>
        {subtitle && (
          <>
            <span className="text-zinc-600 text-xs">·</span>
            <span className="text-[11.5px] text-zinc-400 truncate max-w-[340px]">{subtitle}</span>
          </>
        )}
      </div>

      {/* Authentic Windows 11 Caption Buttons (46px x 40px) */}
      <div className="titlebar-no-drag flex items-stretch h-full">
        <button
          onClick={() => window.dualsense.minimizeWindow()}
          className="w-[46px] h-full flex items-center justify-center text-zinc-300 hover:bg-white/[0.07] active:bg-white/[0.04] transition-colors cursor-pointer"
          title="最小化"
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>
        <button
          onClick={() => window.dualsense.maximizeWindow()}
          className="w-[46px] h-full flex items-center justify-center text-zinc-300 hover:bg-white/[0.07] active:bg-white/[0.04] transition-colors cursor-pointer"
          title="最大化 / 还原"
        >
          <Square className="w-3 h-3" strokeWidth={1.6} />
        </button>
        <button
          onClick={() => window.dualsense.closeWindow()}
          className="w-[46px] h-full flex items-center justify-center text-zinc-300 hover:bg-[#c42b1c] hover:text-white active:bg-[#b02619] transition-colors cursor-pointer"
          title="关闭"
        >
          <X className="w-4 h-4" strokeWidth={1.6} />
        </button>
      </div>
    </header>
  );
});
