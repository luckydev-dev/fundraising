import React from 'react';
import { BookOpen, Compass, HeartHandshake, Trophy } from 'lucide-react';
import type { JourneyTab } from '../utils/routeUtils';

interface LiquidGlassTabsProps {
  activeTab: JourneyTab;
  onChange: (tab: JourneyTab) => void;
  supporterCount?: number;
}

const TAB_ITEMS: { id: JourneyTab; label: string; shortLabel: string; Icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', Icon: Compass },
  { id: 'donate', label: 'Donate', shortLabel: 'Donate', Icon: HeartHandshake },
  { id: 'leaderboard', label: 'Leaderboard', shortLabel: 'Leaders', Icon: Trophy },
  { id: 'story', label: 'Kahani', shortLabel: 'Kahani', Icon: BookOpen },
];

export const LiquidGlassTabs: React.FC<LiquidGlassTabsProps> = ({
  activeTab,
  onChange,
  supporterCount,
}) => {
  const activeIndex = Math.max(
    0,
    TAB_ITEMS.findIndex((t) => t.id === activeTab)
  );

  return (
    <div className="w-full flex justify-center">
      <div
        role="tablist"
        aria-label="Journey sections"
        className="liquid-glass-bar relative grid grid-cols-4 items-center w-full max-w-[540px] p-1 rounded-full"
      >
        {/* Sliding liquid-glass droplet active indicator */}
        <div
          aria-hidden="true"
          className="liquid-glass-pill pointer-events-none absolute top-1 bottom-1 left-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            width: 'calc((100% - 8px) / 4)',
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />

        {TAB_ITEMS.map((item) => {
          const isActive = item.id === activeTab;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${item.id}`}
              onClick={() => onChange(item.id)}
              className={`relative z-10 inline-flex items-center justify-center gap-1.5 h-9 sm:h-9.5 px-2 sm:px-3 rounded-full text-[11.5px] sm:text-[12.5px] font-medium transition-colors duration-200 whitespace-nowrap cursor-pointer select-none ${
                isActive
                  ? 'text-[#FBF8F0]'
                  : 'text-[#A2A1AA] hover:text-[#E8E7E1]'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                  isActive ? 'text-[#F2CA79] scale-105' : 'text-[#7F7E88]'
                }`}
              />
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sm:hidden">{item.shortLabel}</span>
              {item.id === 'leaderboard' && typeof supporterCount === 'number' && supporterCount > 0 && (
                <span
                  className={`hidden sm:inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-mono tabular-nums transition-colors ${
                    isActive
                      ? 'bg-[#E5A93C]/28 text-[#F2CA79]'
                      : 'bg-white/[0.08] text-[#9A99A3]'
                  }`}
                >
                  {supporterCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
