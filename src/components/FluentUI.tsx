import React from 'react';

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => (
  <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
    <div>
      <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-white leading-tight">
        {title}
      </h1>
      {subtitle && <p className="text-[12.5px] text-zinc-400 mt-1">{subtitle}</p>}
    </div>
    {right && <div className="flex items-center gap-2">{right}</div>}
  </div>
);

export const FluentToggle: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}> = ({ checked, onChange, disabled = false, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="inline-flex items-center gap-2.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed group"
  >
    {label && <span className="text-xs text-zinc-300">{label}</span>}
    <span
      className={`relative inline-flex items-center w-10 h-5 rounded-full transition-colors duration-150 ${
        checked
          ? 'border border-transparent'
          : 'bg-transparent border border-zinc-400/70 group-hover:bg-white/[0.06]'
      }`}
      style={checked ? { backgroundColor: 'var(--win-accent)' } : undefined}
    >
      <span
        className={`inline-block rounded-full transition-all duration-150 ${
          checked
            ? 'w-3.5 h-3.5 translate-x-[21px]'
            : 'w-3 h-3 translate-x-[3px] bg-zinc-400 group-hover:w-3.5 group-hover:h-3.5'
        }`}
        style={checked ? { backgroundColor: 'var(--win-accent-text)' } : undefined}
      />
    </span>
  </button>
);

export const FluentSettingRow: React.FC<{
  icon?: React.ReactNode;
  title: string;
  description?: string;
  control: React.ReactNode;
}> = ({ icon, title, description, control }) => (
  <div className="fluent-card px-4 py-3.5 flex items-center justify-between gap-4">
    <div className="flex items-center gap-3.5 min-w-0">
      {icon && (
        <div className="w-8 h-8 rounded-md bg-white/[0.05] border border-white/[0.06] flex items-center justify-center text-[#60cdff] shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="text-[13px] font-medium text-white">{title}</div>
        {description && <div className="text-[11.5px] text-zinc-400 mt-0.5">{description}</div>}
      </div>
    </div>
    <div className="shrink-0">{control}</div>
  </div>
);

export const FluentSliderRow: React.FC<{
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}> = ({
  label,
  hint,
  value,
  min,
  max,
  step = 1,
  displayValue,
  disabled = false,
  onChange,
}) => {
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <div className={`space-y-1.5 ${disabled ? 'opacity-45' : ''}`}>
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-200 font-medium">
          {label}
          {hint && <span className="text-[11px] text-zinc-400 font-normal ml-2">{hint}</span>}
        </span>
        <span className="font-mono text-[12px] text-[#60cdff] font-semibold tabular-nums">
          {displayValue ?? value}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full fluent-slider"
        style={{
          background: `linear-gradient(to right, var(--win-accent) 0%, var(--win-accent) ${pct}%, var(--win-slider-track) ${pct}%, var(--win-slider-track) 100%)`,
        }}
      />
    </div>
  );
};

export const FluentBadge: React.FC<{
  tone?: 'accent' | 'success' | 'caution' | 'critical' | 'neutral';
  children: React.ReactNode;
}> = ({ tone = 'neutral', children }) => {
  const cls =
    tone === 'accent'
      ? 'bg-[#60cdff]/15 text-[#60cdff] border-[#60cdff]/35'
      : tone === 'success'
      ? 'bg-[#6ccb5f]/15 text-[#6ccb5f] border-[#6ccb5f]/35'
      : tone === 'caution'
      ? 'bg-[#fce100]/14 text-[#fce100] border-[#fce100]/35'
      : tone === 'critical'
      ? 'bg-[#ff99a4]/15 text-[#ff99a4] border-[#ff99a4]/35'
      : 'bg-white/[0.06] text-zinc-300 border-white/[0.1]';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap shrink-0 ${cls}`}>
      {children}
    </span>
  );
};
