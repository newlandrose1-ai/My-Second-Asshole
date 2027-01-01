import React from 'react';
import type { Competitor } from '../types/game';
import { MealComponentIcon, RivalAvatar } from './GameIcons';

interface CompetitorStallCardProps {
  competitor: Competitor;
}

export const CompetitorStallCard: React.FC<CompetitorStallCardProps> = ({ competitor }) => {
  const isPushing = competitor.status === 'pushing';
  const isSnipped = competitor.status === 'snipped';
  const isSnapped = competitor.status === 'snapped';
  const oppProfile = isSnapped ? 'Snapped' : isSnipped ? 'Snipped' : isPushing ? 'Straining' : 'Ready';
  const statusColor = isSnapped
    ? 'text-[#b4362a]'
    : isSnipped
      ? 'text-[#9a6a1f]'
      : isPushing
        ? 'text-[#b4473a]'
        : 'text-[#9a6a1f]';
  const barBgColor = isSnapped
    ? '#c0392b'
    : isSnipped
      ? 'linear-gradient(90deg, #f6e59d, #c9973f)'
      : isPushing
        ? 'linear-gradient(90deg, #f6e59d, #e97767)'
        : '#f6e59d';
  return (
    <div className="card-frame-sm cv-card p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="shrink-0 rounded-lg border-2 border-[#c9973f] bg-[#fffaf0] p-0.5 shadow-[inset_0_0_0_2px_#c0392b]">
            <RivalAvatar competitorId={competitor.id} className="w-8 h-8 block" />
          </span>
          <div className="min-w-0">
            <h4 title={competitor.name} className="text-sm name-treatment truncate leading-tight">
              {competitor.name}
            </h4>
            <div
              title={competitor.poopBuildName}
              className="text-[11px] font-mono text-[#8f3828] font-bold truncate"
            >
              {competitor.poopBuildName}
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-sm font-extrabold font-mono text-[#2b211c] tabular-nums">
            {competitor.currentLength.toFixed(1)}
            {' cm'}
          </div>
          <div className={`text-[10px] font-mono font-extrabold uppercase ${statusColor}`}>
            <span aria-hidden="true" className="text-[#c9973f]">
              {'◆ '}
            </span>
            {oppProfile}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-[#6c594d] tabular-nums">
        <span className="inline-flex items-center -space-x-1">
          <MealComponentIcon itemId={competitor.mealSelection.sideId} className="w-4 h-4" />
          <MealComponentIcon itemId={competitor.mealSelection.mainId} className="w-4 h-4" />
          <MealComponentIcon itemId={competitor.mealSelection.drinkId} className="w-4 h-4" />
        </span>
        <span>
          {Math.round(competitor.currentWeight)}g · ~{competitor.targetLength}
          {' cm'}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${competitor.name} length`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(
          Math.min(100, (competitor.currentLength / Math.max(1, competitor.targetLength)) * 100)
        )}
        className="w-full h-2.5 bg-[#f1e4ce] rounded-full overflow-hidden border border-[#c9973f]"
      >
        <div
          className="h-full w-full origin-left motion-safe:transition-transform motion-safe:duration-150"
          style={{
            transform: `scaleX(${Math.min(1, competitor.currentLength / Math.max(1, competitor.targetLength))})`,
            background: barBgColor
          }}
        />
      </div>
    </div>
  );
};
