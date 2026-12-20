import React from 'react';
import { DoorOpen, Map, Users, UtensilsCrossed } from 'lucide-react';

export type BottomNavTab = 'stall' | 'roster' | 'menu' | 'map';

interface BottomNavBarProps {
  activeTab: BottomNavTab | null;
  dimmed?: boolean;
  onSelectStall: () => void;
  onSelectRoster: () => void;
  onSelectMenu: () => void;
  onSelectMap: () => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  activeTab,
  dimmed = false,
  onSelectStall,
  onSelectRoster,
  onSelectMenu,
  onSelectMap
}) => {
  const items: Array<{
    id: BottomNavTab;
    step: string;
    label: string;
    subtitle: string;
    icon: (isActive: boolean) => React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'stall',
      step: '01',
      label: 'Stall',
      subtitle: 'Intro Door',
      icon: (isActive) => (
        <DoorOpen className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.5 : 2} />
      ),
      onClick: onSelectStall
    },
    {
      id: 'roster',
      step: '02',
      label: 'Roster',
      subtitle: 'Pick Challenger',
      icon: (isActive) => (
        <Users className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.5 : 2} />
      ),
      onClick: onSelectRoster
    },
    {
      id: 'menu',
      step: '03',
      label: 'Menu',
      subtitle: 'Food & Poo',
      icon: (isActive) => (
        <UtensilsCrossed className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.5 : 2} />
      ),
      onClick: onSelectMenu
    },
    {
      id: 'map',
      step: '04',
      label: 'Map',
      subtitle: 'Stops & Levels',
      icon: (isActive) => (
        <Map className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.5 : 2} />
      ),
      onClick: onSelectMap
    }
  ];

  return (
    <>
      {/* Mobile Bottom Step Navigation Bar */}
      <nav
        aria-label="Game flow navigation"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#faf3e6]/97 backdrop-blur-md border-t-2 border-[#5a463a] shadow-[0_-6px_20px_rgba(59,44,34,0.14)] transition-opacity duration-100 ${
          dimmed ? 'opacity-65 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'
        }`}
      >
        <div className="max-w-lg mx-auto grid grid-cols-4 items-center h-16 px-2 gap-1.5">
          {items.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-all duration-100 cursor-pointer active:scale-95 ${
                  isActive
                    ? 'bg-gradient-to-b from-[#f6a597] to-[#e97767] border-2 border-[#452923] text-[#231714] shadow-[0_3px_10px_rgba(233,119,103,0.3)]'
                    : 'border-2 border-transparent text-[#5c4a40] hover:bg-[#f6e59d]/40 hover:text-[#2b211c]'
                }`}
              >
                <span className={isActive ? 'text-[#231714]' : 'text-[#5c4a40]'}>
                  {item.icon(isActive)}
                </span>
                <span
                  className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
                    isActive ? 'font-display font-bold text-[#2b211c]' : 'font-semibold'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop Left Flow Sidebar */}
      <aside
        aria-label="Game flow sidebar"
        className="hidden lg:flex flex-col fixed left-0 top-12 bottom-0 w-56 z-40 bg-[#faf3e6]/97 backdrop-blur-md border-r-2 border-[#5a463a] shadow-[6px_0_22px_rgba(59,44,34,0.12)] p-3.5"
        style={{
          backgroundImage:
            'radial-gradient(ellipse at 12% 10%, rgba(166, 134, 96, 0.12) 0%, transparent 36%), radial-gradient(ellipse at 88% 92%, rgba(145, 168, 152, 0.14) 0%, transparent 38%)'
        }}
      >
        <div className="space-y-3">
          <div className="px-1 pt-0.5 pb-2.5 border-b border-[#d6c5ae]">
            <img
              src="/assets/aistudio/download_48_f6e4bc79.png"
              alt="My Second Asshole"
              className="w-full h-auto max-h-[68px] object-contain mx-auto drop-shadow-[0_3px_6px_rgba(43,33,28,0.16)]"
            />
          </div>

          <nav className="flex flex-col gap-2">
            {items.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[52px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-all duration-100 cursor-pointer active:scale-[0.98] ${
                    isActive
                      ? 'bg-gradient-to-r from-[#f8cfc5] to-[#f4b1a3] border-2 border-[#452923] text-[#231714] shadow-[0_4px_12px_rgba(233,119,103,0.24)]'
                      : 'venue-cream-card border-2 border-[#8c7665]/65 text-[#4a3a31] hover:border-[#d96152] hover:text-[#2b211c]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                      isActive
                        ? 'bg-[#e97767] border-[#452923] text-[#231714]'
                        : 'bg-[#f4ead7] border-[#cbb8a0] text-[#5c4a40]'
                    }`}
                  >
                    {item.icon(isActive)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold leading-tight truncate flex items-center gap-1.5">
                      <span className="font-mono text-[10px] opacity-60">{item.step}</span>
                      <span>{item.label}</span>
                    </div>
                    <div className="text-[10.5px] font-mono text-[#6c5548] truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>
      </aside>
    </>
  );
};
