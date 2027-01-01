import React from 'react';
import { CheckIcon, DoorClosedIcon, MapIcon, UsersIcon, UtensilsCrossedIcon } from 'lucide-react';

export type BottomNavTab = 'roster' | 'menu' | 'map' | 'shit';

interface BottomNavBarProps {
  activeTab: BottomNavTab | null;
  dimmed?: boolean;
  onSelectRoster: () => void;
  onSelectMenu: () => void;
  onSelectMap: () => void;
}

export const BottomNavBar: React.FC<BottomNavBarProps> = ({ activeTab, dimmed = false, onSelectRoster, onSelectMenu, onSelectMap }) => {
  const items = [
    {
      id: 'roster',
      label: 'Who',
      icon: <UsersIcon className="w-[18px] h-[18px]" />,
      onClick: onSelectRoster
    },
    {
      id: 'menu',
      label: 'Eat',
      icon: <UtensilsCrossedIcon className="w-[18px] h-[18px]" />,
      onClick: onSelectMenu
    },
    {
      id: 'map',
      label: 'Where',
      icon: <MapIcon className="w-[18px] h-[18px]" />,
      onClick: onSelectMap
    },
    {
      id: 'shit',
      label: 'Shit',
      icon: <DoorClosedIcon className="w-[18px] h-[18px]" />
    }
  ];
  const activeIndex = Math.max(
    0,
    items.findIndex((t) => t.id === activeTab)
  );
  return (
    <nav
      aria-label="Conveyor progress"
      className={`fixed bottom-0 left-0 right-0 z-50 bg-[var(--cream-panel-hi)] border-t-[3px] border-[var(--gold-rule)] shadow-[0_-4px_0_var(--shadow-warm)] transition-opacity duration-100 ${dimmed ? 'opacity-65' : 'opacity-100'}`}
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)'
      }}
    >
      <div className="conveyor-track max-w-lg mx-auto grid grid-cols-4 items-center h-16 px-2 gap-1.5">
        {items.map((item, index) => {
          const isActive = index === activeIndex;
          const isDone = index < activeIndex;
          const canGoBack = isDone && !!item.onClick;
          return (
            <button
              key={item.id}
              type="button"
              disabled={!canGoBack}
              onClick={canGoBack ? item.onClick : undefined}
              aria-current={isActive ? 'step' : undefined}
              aria-label={`Step ${index + 1} of ${items.length}: ${item.label}${isDone ? ' (done, tap to go back)' : isActive ? ' (current)' : ''}`}
              className={`conveyor-step relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 px-1 transition-transform duration-150 ${canGoBack ? 'cursor-pointer hover:-translate-y-px active:scale-95' : 'cursor-default'} ${isActive ? 'conveyor-step-active bg-[var(--frame-red)] border-2 border-[var(--frame-gold)] text-[var(--cream-panel-hi)] shadow-[inset_0_0_0_2px_var(--cream-panel-hi),0_4px_0_var(--name-brown)]' : isDone ? 'border-2 border-[var(--frame-gold)] bg-[var(--accent-butter)] text-[var(--name-brown)] shadow-[inset_0_0_0_2px_var(--cream-panel-hi),0_2px_0_var(--frame-gold)]' : 'border-2 border-[var(--frame-gold)]/70 bg-[var(--cream-panel-hi)] text-[var(--ink-muted)] shadow-[inset_0_0_0_2px_var(--cream-field)] opacity-80'}`}
            >
              <span className="relative">
                {item.icon}
                {isDone && (
                  <CheckIcon className="absolute -top-1.5 -right-2.5 w-3.5 h-3.5 stroke-[3.5] text-[var(--cream-panel-hi)] bg-[var(--frame-red)] border border-[var(--frame-gold)] rounded-full p-[2px] shadow-[0_2px_0_var(--shadow-warm)]" />
                )}
              </span>
              <span
                className={`text-[11px] leading-none tracking-wide uppercase ${isActive ? 'font-display font-black' : 'font-display font-bold'}`}
              >
                {item.label}
              </span>
              {index < items.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-[9px] top-1/2 -translate-y-1/2 z-10 text-[var(--ink-faint)] font-black"
                >
                  ›
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
const ii = [
  {
    src: '/assets/roster/01-big-pete.webp',
    name: 'Big Pete',
    rot: -6,
    tx: -93,
    ty: 8,
    z: 1
  },
  {
    src: '/assets/roster/02-ol-nancy.webp',
    name: 'Ol’ Nancy',
    rot: -2,
    tx: -31,
    ty: -8,
    z: 3
  },
  {
    src: '/assets/roster/03-bubba-joe.webp',
    name: 'Bubba Joe',
    rot: 2,
    tx: 31,
    ty: -8,
    z: 3
  },
  {
    src: '/assets/roster/04-tina-mae.webp',
    name: 'Tina-Mae',
    rot: 6,
    tx: 93,
    ty: 8,
    z: 1
  }
];
