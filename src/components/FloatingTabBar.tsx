import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ViewId } from '../types/loyalty';

export interface FloatingNavItem {
  id: ViewId | 'more';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface FloatingTabBarProps {
  items: FloatingNavItem[];
  activeTab: ViewId;
  minimized: boolean;
  onSelectTab: (tab: ViewId) => void;
  onOpenMore?: () => void;
  isMoreActive?: boolean;
  accessory?: {
    label: string;
    detail: string;
    onClick: () => void;
  } | null;
}

export function FloatingTabBar({
  items,
  activeTab,
  minimized,
  onSelectTab,
  onOpenMore,
  isMoreActive = false,
  accessory,
}: FloatingTabBarProps) {
  const activeIndex = Math.max(
    0,
    items.findIndex((i) => (i.id === 'more' ? isMoreActive : i.id === activeTab)),
  );

  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-3 pb-[max(0.55rem,env(safe-area-inset-bottom))] md:hidden">
      {/* .tabViewBottomAccessory — frosted monochrome capsule above tab bar */}
      {accessory && !minimized && (
        <button
          type="button"
          onClick={accessory.onClick}
          className="glass-regular glass-refract pointer-events-auto flex w-full max-w-[356px] cursor-pointer items-center justify-between gap-3 rounded-full px-4 py-2 text-left transition-transform duration-200 active:scale-[0.98]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="brand-bar h-2 w-2 shrink-0 rounded-full" aria-hidden="true" />
            <span className="truncate text-[13px] font-semibold text-[#111113]">
              {accessory.label}
            </span>
            <span className="truncate text-[12px] text-[#6e6e73]">{accessory.detail}</span>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#111113]" aria-hidden="true" />
        </button>
      )}

      {/* iOS 26 Monochrome Floating Pill Tab Bar (58px normal -> 46px compact on scroll down) */}
      <nav
        aria-label="Navegación móvil"
        className={`glass-regular glass-refract pointer-events-auto relative grid items-center rounded-full transition-all duration-300 ease-out ${
          minimized
            ? 'h-[46px] w-[224px] px-1.5'
            : 'h-[58px] w-full max-w-[388px] px-1.5'
        }`}
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {/* ThreeUI glossy active sliding lens inside floating pill bar */}
        <span
          aria-hidden="true"
          className="threeui-active-pill pointer-events-none absolute bottom-[5px] top-[5px] rounded-full transition-all duration-300 ease-out"
          style={{
            width: `calc((100% - 12px) / ${items.length})`,
            left: '6px',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />

        {items.map((item) => {
          const Icon = item.icon;
          const active = item.id === 'more' ? isMoreActive : activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'more') {
                  onOpenMore?.();
                } else {
                  onSelectTab(item.id);
                }
              }}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`relative z-10 flex h-full min-w-[44px] cursor-pointer flex-col items-center justify-center rounded-full transition-colors ${
                minimized ? 'gap-0' : 'gap-0.5'
              } ${active ? '' : 'btn-inactive-hover text-[#5c5c61]'}`}
              style={active ? { color: 'var(--brand-fill-ink)' } : undefined}
            >
              <span className="relative">
                <Icon
                  className={minimized ? 'h-[19px] w-[19px]' : 'h-[20px] w-[20px]'}
                  aria-hidden="true"
                />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`absolute -right-2 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none tabular-nums ${
                      active
                        ? 'accent-solid'
                        : 'brand-fill'
                    }`}
                    aria-label={`${item.badge} pendientes`}
                  >
                    {item.badge}
                  </span>
                )}
              </span>
              <span
                className={`overflow-hidden text-[10px] font-semibold leading-tight tracking-tight transition-all duration-200 ${
                  minimized ? 'max-h-0 scale-75 opacity-0' : 'max-h-4 scale-100 opacity-100'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
