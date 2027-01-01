import React from 'react';

export interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  badge?: number;
}

interface GlassSegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
}

export function GlassSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = 'md',
}: GlassSegmentedControlProps<T>) {
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );
  const count = Math.max(1, options.length);

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid items-center rounded-[13px] bg-black/[0.06] p-[3px] ${
        fullWidth ? 'w-full' : 'inline-grid'
      }`}
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden="true"
        className="threeui-active-pill pointer-events-none absolute bottom-[3px] top-[3px] rounded-[10px] transition-transform duration-200 ease-out"
        style={{
          width: `calc((100% - 6px) / ${count})`,
          left: '3px',
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />

      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={event => {
              const index = event.key === 'ArrowRight' ? (activeIndex + 1) % count
                : event.key === 'ArrowLeft' ? (activeIndex + count - 1) % count
                : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : -1;
              if (index < 0) return;
              event.preventDefault();
              event.currentTarget.parentElement?.querySelectorAll('button')[index]?.focus();
              onChange(options[index].id);
            }}
            onClick={() => onChange(option.id)}
            className={`relative z-10 inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 font-semibold transition-colors ${
              size === 'sm' ? 'min-h-[34px] text-[12px]' : 'min-h-[38px] text-[13px]'
            } ${active ? '' : 'btn-inactive-hover text-[#5c5c61]'}`}

          >
            <span className="truncate">{option.label}</span>
            {typeof option.badge === 'number' && option.badge > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none tabular-nums ${
                  active ? 'accent-solid' : 'bg-black/10 text-[#111113]'
                }`}
              >
                {option.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
