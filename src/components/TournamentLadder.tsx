import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, ChevronLeftIcon, CompassIcon, CrownIcon, LockIcon, MapPinIcon, RotateCcwIcon, RulerIcon, SparklesIcon, SwordsIcon, TrophyIcon, UtensilsCrossedIcon } from 'lucide-react';
import type { ComposedMealProfile, LadderNode, PlayerSkinId } from '../types/game';
import { sounds } from '../utils/audio';
import { ALL_COMPETITORS, TOURNAMENT_LADDER_NODES, composeMealProfile, getPlayerSkin } from '../utils/gameData';
import { PORTRAIT_URL, isNgxActive, isNgxOwnedCached } from '../utils/portrait';
import { CrownGoldIcon, MealComponentIcon, PlayerSkinAvatar, RivalAvatar, StallIcon } from './GameIcons';
import { RotatableSpecimenStage } from './RotatableSpecimenStage';

export interface LastBoutBanner {
  won: boolean;
  lengthCm: number;
  weightGrams: number;
  points: number;
  goldenAscended?: boolean;
  opponentName: string;
  opponentLengthCm: number;
  judgeScore?: number;
  judgeMax?: number;
}

interface PathSegment {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
  state: 'walked' | 'activeBranch' | 'openBranch' | 'locked';
  golden?: boolean;
  justUnlocked?: boolean;
}

interface TournamentLadderProps {
  mealProfile: ComposedMealProfile;
  playerSkinId?: PlayerSkinId;
  defeatedNodeIds: string[];
  selectedNodeId: string;
  lastBoutBanner?: LastBoutBanner | null;
  bestLengthCm?: number;
  bestScorePts?: number;
  hasGoldAward?: boolean;
  tournamentsWon?: number;
  onSelectNode: (nodeId: string) => void;
  onFightChallenger: (node: LadderNode) => void;
  onCustomizeFighter: () => void;
  onResetLadder: () => void;
  onBack: () => void;
  onChangeWho?: () => void;
  scoutedNodeId?: string | null;
  onScoutNode?: (nodeId: string) => void;
  notice?: string | null;
  ngxVersion?: number;
}

function buildCurvedPath(from: { x: number; y: number }, to: { x: number; y: number }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const midY = from.y + dy * 0.52;
  const radius = Math.min(4.5, Math.abs(dx) * 0.28, Math.abs(dy) * 0.25);
  if (Math.abs(dx) < 2) return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
  const dirX = dx > 0 ? 1 : -1;
  const dirY = dy > 0 ? 1 : -1;
  return [
    `M ${from.x} ${from.y}`,
    `L ${from.x} ${midY - dirY * radius}`,
    `Q ${from.x} ${midY} ${from.x + dirX * radius} ${midY}`,
    `L ${to.x - dirX * radius} ${midY}`,
    `Q ${to.x} ${midY} ${to.x} ${midY + dirY * radius}`,
    `L ${to.x} ${to.y}`
  ].join(' ');
}
export const TournamentLadder: React.FC<TournamentLadderProps> = ({
  mealProfile,
  playerSkinId = 'big_pete',
  defeatedNodeIds,
  selectedNodeId,
  lastBoutBanner,
  bestLengthCm = 0,
  bestScorePts = 0,
  hasGoldAward = false,
  tournamentsWon = 0,
  onSelectNode,
  onFightChallenger,
  onCustomizeFighter,
  onChangeWho,
  scoutedNodeId,
  onScoutNode,
  notice,
  onResetLadder,
  onBack,
  ngxVersion = 0
}) => {
  const ngxActive = isNgxActive();
  const isNgxLocked = (node: LadderNode) => !!node.ngxOnly && !ngxActive;
  const availableNodeIds = useMemo(
    () =>
      (defeatedNodeIds.length === 0
        ? TOURNAMENT_LADDER_NODES.filter((n) => n.tier === 0).map((n) => n.id)
        : (TOURNAMENT_LADDER_NODES.find(
            (lastDefeatedId) => lastDefeatedId.id === defeatedNodeIds[defeatedNodeIds.length - 1]
          )?.nextIds ?? [])
      ).filter((nodeId) => {
        const node = TOURNAMENT_LADDER_NODES.find((n) => n.id === nodeId);
        return node && !isNgxLocked(node);
      }),
    [defeatedNodeIds, ngxActive]
  );
  const availableNodes = useMemo(
    () => TOURNAMENT_LADDER_NODES.filter((n) => availableNodeIds.includes(n.id)),
    [availableNodeIds]
  );
  const activeNode =
    TOURNAMENT_LADDER_NODES.find((n) => n.id === selectedNodeId && availableNodeIds.includes(n.id)) ||
    availableNodes[0] ||
    TOURNAMENT_LADDER_NODES[0];
  const [localScoutedId, setLocalScoutedId] = useState(activeNode.id);
  const activeScoutedId = scoutedNodeId ?? localScoutedId;
  const scoutStop = (nodeId: string) => {
    setLocalScoutedId(nodeId);
    onScoutNode?.(nodeId);
  };
  const lastActiveIdRef = useRef(activeNode.id);
  useEffect(() => {
    if (lastActiveIdRef.current !== activeNode.id) {
      lastActiveIdRef.current = activeNode.id;
      if (!scoutedNodeId) {
        setLocalScoutedId(activeNode.id);
      }
    }
  }, [activeNode.id, scoutedNodeId]);
  const scoutedNode = TOURNAMENT_LADDER_NODES.find((n) => n.id === activeScoutedId) || activeNode;
  const scoutedOpponent = ALL_COMPETITORS[scoutedNode.competitorId];
  const scoutedOppProfile = useMemo(
    () => composeMealProfile(scoutedOpponent.mealSelection),
    [scoutedOpponent.mealSelection]
  );
  const isScoutedDefeated = defeatedNodeIds.includes(scoutedNode.id);
  const isScoutedAvailable = availableNodeIds.includes(scoutedNode.id);
  const isScoutedLocked = !isScoutedDefeated && !isScoutedAvailable;
  const prerequisiteLabels = useMemo(
    () =>
      TOURNAMENT_LADDER_NODES.filter((n) => n.nextIds.includes(scoutedNode.id)).map((n) => n.shortStopLabel),
    [scoutedNode.id]
  );
  const totalStops = ngxActive ? 6 : 4;
  const clearedStops = defeatedNodeIds.filter((nodeId) => {
    const node = TOURNAMENT_LADDER_NODES.find((n) => n.id === nodeId);
    return node && (ngxActive || !node.ngxOnly);
  }).length;
  const currentStop = Math.min(4, activeNode.tier + 1);
  const clearedCount = defeatedNodeIds.length;
  const openCount = availableNodeIds.length;
  const nextStop = availableNodes.find((node) => node.id === activeNode.id) || availableNodes[0];
  const routeProgress = Math.min(100, (clearedStops / totalStops) * 100);
  // Below 640px the map is a fixed 640px wide and swipes sideways. Some stops have their own spot there.
  const [isPhone, setIsPhone] = useState(() => window.matchMedia('(max-width: 639px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)');
    const update = () => setIsPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const mapPosOf = (node: LadderNode) => (isPhone && node.phoneMapPos) || node.mapPos;
  const mapEdge = isPhone ? 54 : 46;
  // Keep the chosen stop in the middle of the swipeable map
  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const mapShownRef = useRef(false);
  useEffect(() => {
    const scroller = mapScrollRef.current;
    if (!scroller || !isPhone) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({
      left: (mapPosOf(scoutedNode).x / 100) * scroller.scrollWidth - scroller.clientWidth / 2,
      behavior: mapShownRef.current && !still ? 'smooth' : 'auto'
    });
    mapShownRef.current = true;
  }, [isPhone, scoutedNode.id]);
  const pathSegments = useMemo(() => {
    const segs: (PathSegment & { d: string })[] = [];
    const entranceOrigin = {
      x: 20,
      y: 94.5
    };
    for (let r1 of TOURNAMENT_LADDER_NODES.filter((n) => n.tier === 0)) {
      const isR1Walked = defeatedNodeIds[0] === r1.id;
      const isR1Avail = defeatedNodeIds.length === 0 && availableNodeIds.includes(r1.id);
      const isR1Selected = isR1Avail && scoutedNode.id === r1.id;
      segs.push({
        id: `entry->${r1.id}`,
        from: entranceOrigin,
        to: mapPosOf(r1),
        d: buildCurvedPath(entranceOrigin, mapPosOf(r1)),
        state: isR1Walked ? 'walked' : isR1Selected ? 'activeBranch' : isR1Avail ? 'openBranch' : 'locked'
      });
    }
    const lastDefeatedId = defeatedNodeIds[defeatedNodeIds.length - 1];
    for (let parent of TOURNAMENT_LADDER_NODES)
      for (let nextId of parent.nextIds) {
        const child = TOURNAMENT_LADDER_NODES.find((n) => n.id === nextId);
        if (!child) continue;
        const parentIdx = defeatedNodeIds.indexOf(parent.id);
        const childIdx = defeatedNodeIds.indexOf(child.id);
        const isWalkedEdge = parentIdx !== -1 && childIdx !== -1 && childIdx === parentIdx + 1;
        const isBranchFromCurrent =
          defeatedNodeIds.length > 0 && parent.id === lastDefeatedId && availableNodeIds.includes(child.id);
        const isSelectedBranch = isBranchFromCurrent && scoutedNode.id === child.id;
        segs.push({
          id: `${parent.id}->${child.id}`,
          from: mapPosOf(parent),
          to: mapPosOf(child),
          d: buildCurvedPath(mapPosOf(parent), mapPosOf(child)),
          state: isWalkedEdge
            ? 'walked'
            : isSelectedBranch
              ? 'activeBranch'
              : isBranchFromCurrent
                ? 'openBranch'
                : 'locked',
          golden: !!(parent.goldenToilet || child.goldenToilet),
          justUnlocked:
            parent.id === 'ngx_gilded_servo' &&
            child.id === 'ngx_gold_suite' &&
            defeatedNodeIds.includes(parent.id) &&
            !defeatedNodeIds.includes(child.id)
        });
      }
    return segs;
  }, [availableNodeIds, defeatedNodeIds, scoutedNode.id, isPhone]);
  const displayLengthCm = lastBoutBanner ? lastBoutBanner.lengthCm : bestLengthCm;
  const displayPoints = lastBoutBanner ? lastBoutBanner.points : bestScorePts;
  const statusLabel =
    lastBoutBanner?.goldenAscended || hasGoldAward
      ? '24K Gold'
      : tournamentsWon > 0
        ? `${tournamentsWon}x Crown`
        : lastBoutBanner
          ? lastBoutBanner.won
            ? 'Stop Cleared'
            : 'Retry Ready'
          : 'Court Open';
  const handleTapStop = (node: LadderNode) => {
    sounds.playMenuTab();
    scoutStop(node.id);
    if (availableNodeIds.includes(node.id)) {
      onSelectNode(node.id);
    }
  };
  const fightButton = isNgxLocked(scoutedNode) ? (
    <button
      type="button"
      onClick={() => {
        sounds.playClick();
        if (!isNgxOwnedCached()) {
          window.open(PORTRAIT_URL, '_blank', 'noopener');
        }
      }}
      className="golden-banner w-full min-h-[54px] px-5 rounded-2xl font-display font-bold tracking-wide text-[#4a3405] text-base bg-gradient-to-b from-[#fbf0ba] to-[#f2d672] border-2 border-[#a88227] hover:brightness-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#f2d672] active:scale-[0.98] transition-[transform,filter] cursor-pointer flex items-center justify-center gap-2"
    >
      <LockIcon className="w-5 h-5" />
      <span className="min-w-0 text-center leading-tight">
        {isNgxOwnedCached()
          ? '◆ NGX is OFF — turn it on at the Door'
          : '◆ NGX — Unlock with the $5 Pass on Portrait'}
      </span>
    </button>
  ) : isScoutedAvailable ? (
    <button
      type="button"
      onClick={() => onFightChallenger(scoutedNode)}
      className="plaque-btn-coral w-full min-h-[54px] px-5 rounded-2xl font-display font-bold tracking-wide text-[#231714] text-lg active:scale-[0.98] transition-transform cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] flex items-center justify-center gap-2"
    >
      <SwordsIcon className="w-5 h-5" />
      <span className="min-w-0 truncate">
        {'Enter '}
        {scoutedNode.shortStopLabel}
      </span>
    </button>
  ) : (
    <button
      type="button"
      onClick={() => {
        sounds.playClick();
        scoutStop(activeNode.id);
      }}
      className="plaque-btn-butter w-full min-h-[50px] px-5 rounded-2xl font-display font-bold tracking-wide text-[#2b211c] text-base active:scale-[0.98] transition-transform cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] flex items-center justify-center gap-2"
    >
      <CompassIcon className="w-5 h-5" />
      <span className="min-w-0 truncate">Jump to Open Stop ({activeNode.shortStopLabel})</span>
    </button>
  );
  return (
    <div className="max-w-6xl mx-auto w-full space-y-3 pb-2">
      <div className="space-y-2.5">
        <header className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Eat"
              className="plaque-btn w-11 h-11 rounded-2xl flex items-center justify-center text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] shrink-0"
            >
              <ChevronLeftIcon className="w-5 h-5 stroke-[2.5]" />
            </button>
            <div className="min-w-0">
              <h2 className="text-[clamp(13px,3.9vw,20px)] sm:text-2xl name-treatment leading-none sm:truncate">
                Where — Food Court Map
              </h2>
              <p className="text-[11px] font-mono text-[#5c4a40] max-sm:leading-tight sm:truncate mt-1 sm:mt-0.5">
                <strong className="sm:hidden text-[#52390b]">
                  {'Stop '}
                  {currentStop}
                  {'/4 · '}
                </strong>
                Pick a toilet stop
                <span className="hidden sm:inline"> path · Every challenger packs a custom poo build</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs sm:text-sm font-display font-bold text-[#52390b] bg-gradient-to-b from-[#fbf0ba] to-[#f2d672] border-2 border-[#a88227] px-3 py-1 rounded-full shadow-[0_2px_8px_rgba(217,164,56,0.28)] tabular-nums whitespace-nowrap">
              <CrownGoldIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                {'Stop '}
                {currentStop}/4
              </span>
            </span>
            {defeatedNodeIds.length > 0 && (
              <button
                type="button"
                onClick={onResetLadder}
                title="Reset Food Court Run"
                aria-label="Reset Food Court Run"
                className="plaque-btn w-11 h-11 rounded-xl text-[#9e372b] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] inline-flex items-center justify-center shrink-0"
              >
                <RotateCcwIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>
        <div
          className="rounded-2xl border-2 border-[#c9973f] px-3.5 py-2 shadow-[inset_0_3px_0_#c0392b,0_4px_0_rgba(74,46,32,0.22)] flex flex-wrap items-center justify-center sm:justify-between gap-x-3 gap-y-1 text-xs sm:text-sm font-mono font-bold text-[#6e1f14] tabular-nums"
          style={{
            background: 'linear-gradient(90deg, #fffaf0 0%, #f7ecd2 52%, #f1e4ce 100%)'
          }}
        >
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <RulerIcon className="w-4 h-4 text-[#c0392b] shrink-0" />
            <span>
              {displayLengthCm.toFixed(1)}
              {' cm'}
            </span>
          </span>
          <span aria-hidden="true" className="text-[#c0392b] text-[9px]">
            ◆
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <TrophyIcon className="w-4 h-4 text-[#9a6a12] shrink-0" />
            <span>
              {displayPoints.toLocaleString()}
              {' pts'}
            </span>
          </span>
          <span aria-hidden="true" className="text-[#c0392b] text-[9px]">
            ◆
          </span>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#784f0d]">
            <CrownGoldIcon className="w-4 h-4 shrink-0" />
            <span>{statusLabel}</span>
          </span>
          {lastBoutBanner && (
            <span
              className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border whitespace-nowrap ${lastBoutBanner.won ? 'bg-[#f6e59d] border-[#c9973f] text-[#6e1f14]' : 'bg-[#fad8d3] border-[#c45646] text-[#8f2e22]'} max-w-full truncate`}
            >
              {lastBoutBanner.won ? 'Beat' : 'Fell to'} {lastBoutBanner.opponentName}
              {' ('}
              {lastBoutBanner.judgeScore === undefined
                ? `${lastBoutBanner.opponentLengthCm.toFixed(1)} cm`
                : `${lastBoutBanner.judgeScore}/${lastBoutBanner.judgeMax ?? 30}`}
              )
            </span>
          )}
        </div>
        <div className="card-frame px-5 py-4 flex flex-wrap items-center gap-2.5 sm:gap-4 text-[11px] font-mono text-[#4a3931]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="gold-seal w-8 h-8 rounded-full flex items-center justify-center shrink-0">
              <MapPinIcon className="w-4 h-4 text-[#a93226]" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-wider font-bold text-[#8f3828]">
                Next route decision
              </div>
              <div className="font-display font-bold text-sm max-sm:leading-tight text-[#2b211c] sm:truncate">
                {nextStop
                  ? `${nextStop.shortStopLabel} · ${ALL_COMPETITORS[nextStop.competitorId].name}`
                  : 'Crown route unlocked'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-[#d95848] shadow-[0_0_0_3px_rgba(217,88,72,0.14)]" />
              {openCount}
              {' open'}
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#a93226] font-bold">
              <CheckIcon className="w-3.5 h-3.5" />
              {clearedCount}
              {' clear'}
            </span>
          </div>
          <div
            className="w-full h-1.5 rounded-full bg-[#ded2bd] overflow-hidden"
            aria-label={`${Math.round(routeProgress)} percent route progress`}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(routeProgress)}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-gradient-to-r from-[#c9973f] to-[#c0392b] transition-transform duration-500"
              style={{
                transform: `scaleX(${routeProgress / 100})`
              }}
            />
          </div>
        </div>
      </div>
      {notice && (
        <div
          role="status"
          className="rounded-2xl border-2 border-[#a88227] bg-gradient-to-b from-[#fff3c4] to-[#f2d672] px-3.5 py-2 text-xs sm:text-sm font-mono font-bold text-[#5c4206]"
        >
          {notice}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section
          aria-label="Food court branching toilet map"
          className="lg:col-span-7 card-frame relative overflow-hidden p-3 sm:p-3.5 flex flex-col gap-2"
        >
          <div className="relative z-20 flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#fffaf0] border-2 border-[#c9973f] shadow-[inset_0_-3px_0_#c0392b] text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 font-bold text-[#2b211c] min-w-0">
              <CompassIcon className="w-3.5 h-3.5 text-[#a84234]" />
              <span className="sm:truncate">
                Westfield Food Court Floorplan<span className="hidden sm:inline"> · Level 2 Restrooms</span>
              </span>
            </span>
            <span className="text-[#a93226] font-bold whitespace-nowrap sm:hidden">← Swipe →</span>
            <span className="text-[#5c4a40] hidden sm:inline">Tap any toilet stop to scout rival build</span>
          </div>
          {/* On phones the floorplan is drawn at a readable size and swipes sideways */}
          <div
            ref={mapScrollRef}
            className="flex-1 flex flex-col overflow-x-auto sm:overflow-hidden overscroll-x-contain rounded-lg border-2 border-[#c9973f]"
          >
          <div className="relative flex-1 shrink-0 w-[640px] sm:w-full min-h-[600px] sm:min-h-[576px] select-none overflow-hidden shadow-[inset_0_0_0_2px_#fffaf0]">
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                backgroundColor: '#f7ecd2',
                backgroundImage:
                  'radial-gradient(ellipse at 50% 42%, transparent 55%, rgba(138,107,74,0.16) 100%), radial-gradient(rgba(110,31,20,0.10) 0.7px, transparent 0.8px), radial-gradient(rgba(201,151,63,0.14) 0.6px, transparent 0.7px), linear-gradient(to bottom, rgba(246,229,157,0.30) 0%, rgba(246,229,157,0.08) 22%, rgba(255,250,240,0.20) 23%, rgba(255,250,240,0.06) 47%, rgba(241,228,206,0.26) 48%, rgba(241,228,206,0.08) 73%, rgba(246,229,157,0.18) 74%, rgba(246,229,157,0.06) 100%), linear-gradient(to right, rgba(114,90,68,0.075) 1px, transparent 1px), linear-gradient(to bottom, rgba(114,90,68,0.075) 1px, transparent 1px)',
                backgroundSize: '100% 100%, 9px 9px, 13px 13px, 100% 100%, 28px 28px, 28px 28px',
                backgroundPosition: '0 0, 0 0, 4px 6px, 0 0, 0 0, 0 0'
              }}
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none z-0"
            >
              <path
                d="M 2 2 H 98 V 22 H 84 V 48 H 98 V 98 H 2 Z"
                fill="none"
                stroke="#856e57"
                strokeWidth="0.7"
                strokeOpacity="0.65"
              />
              <rect
                x="84.5"
                y="22.8"
                width="13"
                height="24.4"
                rx="1.2"
                fill="#e5dac7"
                fillOpacity="0.65"
                stroke="#9e8770"
                strokeWidth="0.45"
                strokeDasharray="1.2 1.2"
              />
              <text
                x="91"
                y="34.5"
                textAnchor="middle"
                fontSize="1.8"
                fontWeight="700"
                fontFamily="monospace"
                fill="#7a6452"
                transform="rotate(-90 91 34.5)"
              >
                WESTFIELD ANCHOR WING
              </text>
              <line
                x1="2.5"
                y1="22"
                x2="83.5"
                y2="22"
                stroke="#bfa98e"
                strokeWidth="0.4"
                strokeDasharray="1.4 1.4"
              />
              <line
                x1="2.5"
                y1="48"
                x2="97.5"
                y2="48"
                stroke="#bfa98e"
                strokeWidth="0.4"
                strokeDasharray="1.4 1.4"
              />
              <line
                x1="2.5"
                y1="73.5"
                x2="97.5"
                y2="73.5"
                stroke="#bfa98e"
                strokeWidth="0.4"
                strokeDasharray="1.4 1.4"
              />
              <g>
                <ellipse
                  cx="28"
                  cy="13"
                  rx="20"
                  ry="8.8"
                  fill="#fdf6dc"
                  fillOpacity="0.78"
                  stroke="#c7a040"
                  strokeWidth="0.55"
                />
                <ellipse
                  cx="28"
                  cy="13"
                  rx="16"
                  ry="6.8"
                  fill="none"
                  stroke="#d8b962"
                  strokeWidth="0.35"
                  strokeDasharray="1.2 1"
                />
                <line x1="10" y1="13" x2="46" y2="13" stroke="#d8b962" strokeWidth="0.28" strokeOpacity="0.6" />
                <line
                  x1="28"
                  y1="4.2"
                  x2="28"
                  y2="21.8"
                  stroke="#d8b962"
                  strokeWidth="0.28"
                  strokeOpacity="0.6"
                />
                <circle cx="9.5" cy="13" r="1.9" fill="#f6e59d" stroke="#a88227" strokeWidth="0.38" />
                <circle cx="9.5" cy="13" r="0.9" fill="#c9973f" />
                <circle cx="46.5" cy="13" r="1.9" fill="#f6e59d" stroke="#a88227" strokeWidth="0.38" />
                <circle cx="46.5" cy="13" r="0.9" fill="#c9973f" />
              </g>
              <g>
                <rect
                  x="52"
                  y="3.5"
                  width="44"
                  height="17"
                  rx="2.5"
                  fill="#f7ecd2"
                  fillOpacity="0.65"
                  stroke="#c9973f"
                  strokeWidth="0.45"
                />
                <circle cx="71" cy="12" r="4.6" fill="#fffaf0" stroke="#a88227" strokeWidth="0.48" />
                <circle cx="71" cy="12" r="2.8" fill="#f6e59d" stroke="#a88227" strokeWidth="0.32" />
                <circle cx="71" cy="12" r="1.05" fill="#ffffff" fillOpacity="0.9" />
                <text
                  x="71"
                  y="18.8"
                  textAnchor="middle"
                  fontSize="1.65"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill="#6e1f14"
                >
                  ATRIUM FOUNTAIN TERRACE
                </text>
                {[
                  {
                    cx: 59,
                    cy: 8.5
                  },
                  {
                    cx: 59,
                    cy: 15.5
                  },
                  {
                    cx: 83,
                    cy: 15.5
                  }
                ].map((t_2, idx) => (
                  <g key={idx}>
                    <circle cx={t_2.cx - 1.8} cy={t_2.cy} r="0.5" fill="#c9b49a" />
                    <circle cx={t_2.cx + 1.8} cy={t_2.cy} r="0.5" fill="#c9b49a" />
                    <circle
                      cx={t_2.cx}
                      cy={t_2.cy}
                      r="1.15"
                      fill="#fffaf0"
                      stroke="#7c6556"
                      strokeWidth="0.3"
                    />
                  </g>
                ))}
              </g>
              {[
                {
                  x: 6,
                  w: 14,
                  label: 'BOBA TEA',
                  awning: '#c0392b'
                },
                {
                  x: 27,
                  w: 14,
                  label: 'DETOX BAR',
                  awning: '#f6e59d'
                },
                {
                  x: 48,
                  w: 14,
                  label: 'ESPRESSO',
                  awning: '#e2d2c3'
                },
                {
                  x: 69,
                  w: 14,
                  label: 'WING PIT',
                  awning: '#e97767'
                }
              ].map((kiosk) => (
                <g key={kiosk.label}>
                  <rect
                    x={kiosk.x}
                    y="23.2"
                    width={kiosk.w}
                    height="4.4"
                    rx="0.9"
                    fill="#faf3e6"
                    stroke="#7c6556"
                    strokeWidth="0.45"
                  />
                  <rect
                    x={kiosk.x + 0.4}
                    y="23.5"
                    width={kiosk.w - 0.8}
                    height="1.65"
                    rx="0.4"
                    fill={kiosk.awning}
                  />
                  <text
                    x={kiosk.x + kiosk.w / 2}
                    y="26.8"
                    textAnchor="middle"
                    fontSize="1.7"
                    fontWeight="700"
                    fontFamily="monospace"
                    fill="#5c4a40"
                  >
                    {kiosk.label}
                  </text>
                </g>
              ))}
              <g>
                <rect
                  x="2.5"
                  y="53.5"
                  width="6.5"
                  height="14.5"
                  rx="1"
                  fill="#faf3e6"
                  stroke="#7c6556"
                  strokeWidth="0.45"
                />
                <rect x="2.9" y="54" width="2.1" height="13.5" rx="0.4" fill="#c0392b" />
                <text
                  x="6.9"
                  y="60.8"
                  textAnchor="middle"
                  fontSize="1.75"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill="#6e1f14"
                  transform="rotate(-90 6.9 60.8)"
                >
                  PIZZA PLAZA
                </text>
                <rect
                  x="91"
                  y="53.5"
                  width="6.5"
                  height="14.5"
                  rx="1"
                  fill="#faf3e6"
                  stroke="#7c6556"
                  strokeWidth="0.45"
                />
                <rect x="95" y="54" width="2.1" height="13.5" rx="0.4" fill="#f6e59d" />
                <text
                  x="93.1"
                  y="60.8"
                  textAnchor="middle"
                  fontSize="1.75"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill="#6e1f14"
                  transform="rotate(90 93.1 60.8)"
                >
                  LANTERN WOK
                </text>
              </g>
              <g>
                <rect
                  x="34"
                  y="75.2"
                  width="62.5"
                  height="17.8"
                  rx="2"
                  fill="#f7ecda"
                  fillOpacity="0.82"
                  stroke="#b39a7c"
                  strokeWidth="0.45"
                />
                {[
                  {
                    x: 35.5,
                    w: 14,
                    label: 'BURGERS',
                    awning: '#e97767'
                  },
                  {
                    x: 50.5,
                    w: 14,
                    label: 'FRY SHACK',
                    awning: '#f6e59d'
                  },
                  {
                    x: 65.5,
                    w: 14,
                    label: 'TACO ALLEY',
                    awning: '#f6e59d'
                  },
                  {
                    x: 80.5,
                    w: 14.5,
                    label: 'SLUSH BAR',
                    awning: '#fffaf0'
                  }
                ].map((shop) => (
                  <g key={shop.label}>
                    <rect
                      x={shop.x}
                      y="76"
                      width={shop.w}
                      height="3.4"
                      rx="0.6"
                      fill="#fffaf0"
                      stroke="#7c6556"
                      strokeWidth="0.38"
                    />
                    <rect
                      x={shop.x + 0.35}
                      y="76.3"
                      width={shop.w - 0.7}
                      height="1.15"
                      rx="0.3"
                      fill={shop.awning}
                    />
                    <text
                      x={shop.x + shop.w / 2}
                      y="78.8"
                      textAnchor="middle"
                      fontSize="1.45"
                      fontWeight="700"
                      fontFamily="monospace"
                      fill="#5c4a40"
                    >
                      {shop.label}
                    </text>
                  </g>
                ))}
              </g>
              {[
                {
                  cx: 14,
                  cy: 76.5
                },
                {
                  cx: 24,
                  cy: 82.5
                },
                {
                  cx: 40,
                  cy: 52.5
                },
                {
                  cx: 66.5,
                  cy: 52.5
                },
                {
                  cx: 66.5,
                  cy: 70
                },
                {
                  cx: 39,
                  cy: 70
                }
              ].map((tbl, idx) => (
                <g key={idx}>
                  <circle
                    cx={tbl.cx - 2.1}
                    cy={tbl.cy}
                    r="0.58"
                    fill="#c9b49a"
                    stroke="#7c6556"
                    strokeWidth="0.2"
                  />
                  <circle
                    cx={tbl.cx + 2.1}
                    cy={tbl.cy}
                    r="0.58"
                    fill="#c9b49a"
                    stroke="#7c6556"
                    strokeWidth="0.2"
                  />
                  <circle
                    cx={tbl.cx}
                    cy={tbl.cy - 1.9}
                    r="0.58"
                    fill="#c9b49a"
                    stroke="#7c6556"
                    strokeWidth="0.2"
                  />
                  <circle
                    cx={tbl.cx}
                    cy={tbl.cy + 1.9}
                    r="0.58"
                    fill="#c9b49a"
                    stroke="#7c6556"
                    strokeWidth="0.2"
                  />
                  <circle cx={tbl.cx} cy={tbl.cy} r="1.35" fill="#fffaf0" stroke="#7c6556" strokeWidth="0.32" />
                  <circle cx={tbl.cx} cy={tbl.cy} r="0.4" fill="#e97767" fillOpacity="0.55" />
                </g>
              ))}
              <rect
                x="33.5"
                y="68.8"
                width="1.6"
                height="2.6"
                rx="0.3"
                fill="#f1e4ce"
                stroke="#8a6d56"
                strokeWidth="0.28"
              />
              <rect
                x="70.5"
                y="68.8"
                width="1.6"
                height="2.6"
                rx="0.3"
                fill="#f1e4ce"
                stroke="#8a6d56"
                strokeWidth="0.28"
              />
              <g>
                <rect
                  x="4"
                  y="92.5"
                  width="9.5"
                  height="4.4"
                  rx="0.7"
                  fill="#e7dcc8"
                  stroke="#7c6556"
                  strokeWidth="0.4"
                />
                {[5.6, 7.2, 8.8, 10.4, 12].map((sx) => (
                  <line key={sx} x1={sx} y1="92.9" x2={sx} y2="96.5" stroke="#8e7861" strokeWidth="0.3" />
                ))}
                <text
                  x="8.75"
                  y="91.6"
                  textAnchor="middle"
                  fontSize="1.6"
                  fontWeight="700"
                  fontFamily="monospace"
                  fill="#6e5849"
                >
                  ESCALATORS
                </text>
                <rect
                  x="29.5"
                  y="93"
                  width="4.5"
                  height="2.5"
                  rx="1"
                  fill="#f1e4ce"
                  stroke="#a88227"
                  strokeWidth="0.32"
                />
                <circle cx="31" cy="94.2" r="0.75" fill="#c9973f" />
                <circle cx="32.6" cy="94.2" r="0.75" fill="#d8b962" />
              </g>
            </svg>
            <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-0">
              <div className="absolute left-2.5 top-[2.5%] px-1.5 py-0.5 rounded bg-[#faf3e6]/85 border border-[#d6be7a] text-[9px] font-mono font-bold uppercase tracking-wider text-[#78540f]">
                VIP Crown Rotunda
              </div>
              <div className="absolute left-2.5 top-[22.5%] px-1.5 py-0.5 rounded bg-[#faf3e6]/85 border border-[#c9973f] text-[9px] font-mono font-bold uppercase tracking-wider text-[#6e1f14]">
                Final Food Stands
              </div>
              <div className="absolute left-2.5 top-[48.5%] px-1.5 py-0.5 rounded bg-[#faf3e6]/85 border border-[#c9973f] text-[9px] font-mono font-bold uppercase tracking-wider text-[#a93226]">
                Midtown Promenade
              </div>
              <div className="absolute right-3 top-[72%] px-1.5 py-0.5 rounded bg-[#faf3e6]/88 border border-[#c9973f] text-[9px] font-mono font-bold uppercase tracking-wider text-[#6e1f14]">
                Fast Food Mall Strip
              </div>
            </div>
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            >
              {pathSegments.map((seg) => {
                if (seg.golden) {
                  const t =
                    seg.state === 'walked' || seg.state === 'activeBranch' || seg.state === 'openBranch';
                  const n = seg.from.y + (seg.to.y - seg.from.y) * 0.52;
                  const r = {
                    x: (seg.from.x + seg.to.x) / 2,
                    y: n
                  };
                  const i = {
                    x: seg.from.x + (seg.to.x - seg.from.x) * 0.22,
                    y: n
                  };
                  const a = {
                    x: seg.from.x + (seg.to.x - seg.from.x) * 0.78,
                    y: n
                  };
                  return (
                    <g key={seg.id}>
                      <path
                        d={seg.d}
                        fill="none"
                        stroke="#f6e59d"
                        strokeOpacity={t ? 0.85 : 0.55}
                        strokeWidth={4.6}
                        strokeLinecap="round"
                      />
                      <path d={seg.d} fill="none" stroke="#fff7d6" strokeWidth={3.2} strokeLinecap="round" />
                      <path
                        d={seg.d}
                        fill="none"
                        stroke={seg.state === 'walked' ? '#c0392b' : '#c9920e'}
                        strokeOpacity={t ? 1 : 0.8}
                        strokeWidth={t ? 1.6 : 1.15}
                        strokeDasharray={t ? undefined : '1.8 1.6'}
                        strokeLinecap="round"
                        className={seg.justUnlocked ? 'golden-route-unlock' : undefined}
                      />
                      {[i, r, a].map((e, t) => (
                        <text
                          key={t}
                          x={e.x}
                          y={e.y + 1.1}
                          textAnchor="middle"
                          fontSize="3.1"
                          fontWeight="800"
                          fill="#a88227"
                          stroke="#fffaf0"
                          strokeWidth="0.45"
                          paintOrder="stroke"
                        >
                          ◆
                        </text>
                      ))}
                    </g>
                  );
                }
                return seg.state === 'walked' ? (
                  <g key={seg.id}>
                    <path d={seg.d} fill="none" stroke="#fffaf0" strokeWidth={3.3} strokeLinecap="round" />
                    <path d={seg.d} fill="none" stroke="#f6e59d" strokeWidth={2.3} strokeLinecap="round" />
                    <path d={seg.d} fill="none" stroke="#c0392b" strokeWidth={1.3} strokeLinecap="round" />
                  </g>
                ) : seg.state === 'activeBranch' ? (
                  <g key={seg.id}>
                    <path d={seg.d} fill="none" stroke="#fffaf0" strokeWidth={3.5} strokeLinecap="round" />
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#c0392b"
                      strokeOpacity={0.35}
                      strokeWidth={2.6}
                      strokeLinecap="round"
                    />
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#c9973f"
                      strokeWidth={1.5}
                      strokeDasharray="2.3 1.4"
                      strokeLinecap="round"
                    />
                  </g>
                ) : seg.state === 'openBranch' ? (
                  <g key={seg.id}>
                    <path d={seg.d} fill="none" stroke="#fffaf0" strokeWidth={2.9} strokeLinecap="round" />
                    <path d={seg.d} fill="none" stroke="#f6e59d" strokeWidth={2} strokeLinecap="round" />
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#c9973f"
                      strokeWidth={1.05}
                      strokeDasharray="2 1.8"
                      strokeLinecap="round"
                    />
                  </g>
                ) : (
                  <g key={seg.id}>
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#fffaf0"
                      strokeOpacity={0.7}
                      strokeWidth={1.9}
                      strokeLinecap="round"
                    />
                    <path
                      d={seg.d}
                      fill="none"
                      stroke="#b3a58d"
                      strokeOpacity={0.85}
                      strokeWidth={0.85}
                      strokeDasharray="1.4 1.8"
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}
            </svg>
            <svg
              aria-hidden="true"
              viewBox="0 0 48 48"
              className="absolute bottom-2 right-2 z-[15] w-12 h-12 sm:w-14 sm:h-14 pointer-events-none drop-shadow-[0_3px_4px_rgba(74,46,32,0.30)]"
            >
              <circle
                cx="24"
                cy="24"
                r="21"
                fill="#fffaf0"
                fillOpacity="0.94"
                stroke="#c9973f"
                strokeWidth="2"
              />
              <circle
                cx="24"
                cy="24"
                r="16.5"
                fill="none"
                stroke="#c0392b"
                strokeWidth="1"
                strokeDasharray="2.5 2.5"
              />
              <polygon
                points="24,5 27.5,24 24,20.5 20.5,24"
                fill="#c0392b"
                stroke="#6e1f14"
                strokeWidth="0.8"
              />
              <polygon
                points="24,43 27.5,24 24,27.5 20.5,24"
                fill="#c9973f"
                stroke="#6e1f14"
                strokeWidth="0.8"
              />
              <polygon
                points="5,24 24,20.5 27.5,24 24,27.5"
                fill="#f6e59d"
                stroke="#6e1f14"
                strokeWidth="0.8"
              />
              <polygon
                points="43,24 24,20.5 20.5,24 24,27.5"
                fill="#f6e59d"
                stroke="#6e1f14"
                strokeWidth="0.8"
              />
              <polygon points="24,15 27,24 24,33 21,24" fill="#fffaf0" stroke="#c9973f" strokeWidth="1" />
              <rect
                x="21.6"
                y="21.6"
                width="4.8"
                height="4.8"
                transform="rotate(45 24 24)"
                fill="#c9973f"
                stroke="#6e1f14"
                strokeWidth="0.9"
              />
              <text
                x="24"
                y="12.5"
                textAnchor="middle"
                fontSize="6"
                fontWeight="800"
                fontFamily="monospace"
                fill="#6e1f14"
              >
                N
              </text>
            </svg>
            <div
              aria-hidden="true"
              className="absolute bottom-2 left-[20%] -translate-x-1/2 z-20 px-2.5 py-0.5 rounded-full bg-[#faf3e6]/96 border border-[#7c6556] text-[9px] sm:text-[9.5px] font-mono font-bold text-[#4a3931] whitespace-nowrap shadow-[0_2px_0_rgba(74,46,32,0.22)] inline-flex items-center gap-1"
            >
              <MapPinIcon className="w-3 h-3 text-[#d96152]" />
              <span>Mall Entry</span>
            </div>
            {TOURNAMENT_LADDER_NODES.map((node) => {
              const opp = ALL_COMPETITORS[node.competitorId];
              const r = defeatedNodeIds.includes(node.id);
              const isAvailable = availableNodeIds.includes(node.id);
              const isScouted = scoutedNode.id === node.id;
              const isActiveBranch = activeNode.id === node.id && isAvailable;
              const N = isNgxLocked(node);
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => handleTapStop(node)}
                  aria-pressed={isScouted}
                  style={{
                    left: `clamp(${mapEdge}px, ${mapPosOf(node).x}%, calc(100% - ${mapEdge}px))`,
                    top: `clamp(64px, ${mapPosOf(node).y}%, calc(100% - 64px))`
                  }}
                  aria-label={`${node.toiletStopName} vs ${opp.name} (${opp.poopBuildName})${isScouted ? ', selected' : ''}`}
                  className={`map-stop absolute -translate-x-1/2 z-20 w-[98px] md:w-[110px] rounded-2xl border-2 px-2 py-2 text-center transition-[transform,filter,opacity,border-color] duration-150 cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] hover:brightness-[1.04] hover:shadow-[0_10px_22px_rgba(59,44,34,0.28)] active:scale-95 ${node.goldenToilet ? 'golden-stop' : ''} ${node.goldenToilet ? `bg-gradient-to-b from-[#fff3c4] via-[#f6e59d] to-[#eec95c] border-[#a88227] shadow-[0_8px_20px_rgba(217,164,56,0.45)] ${r ? 'ring-3 ring-[#c0392b]/60' : isActiveBranch ? 'ring-4 ring-[#d95848]/60' : isScouted ? 'ring-3 ring-[#a88227]/60' : 'ring-2 ring-[#f6e59d]/70'}` : r ? (isScouted ? 'bg-[#f6e59d] border-[#c9973f] ring-3 ring-[#c0392b]/50 shadow-[inset_0_0_0_2px_#fffaf0,0_4px_0_rgba(74,46,32,0.22)]' : 'bg-[#f6e59d]/80 border-[#c9973f] shadow-[0_4px_0_rgba(74,46,32,0.22)]') : isActiveBranch ? 'venue-cream-card border-[#c0392b] ring-4 ring-[#c9973f]/55 shadow-[inset_0_0_0_2px_#c9973f,0_8px_18px_rgba(74,46,32,0.30)]' : isAvailable ? (isScouted ? 'venue-cream-card border-[#c9973f] ring-3 ring-[#c0392b]/45 shadow-[0_4px_0_rgba(74,46,32,0.22)]' : 'venue-cream-card border-[#c9973f] hover:border-[#c0392b] shadow-[0_4px_0_rgba(74,46,32,0.22)]') : isScouted ? 'bg-[#efe7d6] border-[#8a7a63] ring-3 ring-[#c9973f]/50 shadow-[0_4px_0_rgba(74,46,32,0.22)] saturate-[0.45]' : 'bg-[#e9e0cd]/95 border-[#b3a58d] opacity-85 hover:opacity-100 hover:border-[#8a7a63] saturate-[0.45]'} ${isActiveBranch ? 'animate-pulse' : ''} ${isScouted ? '-translate-y-[calc(50%+2px)]' : '-translate-y-1/2'}`}
                >
                  <div className="relative flex items-center justify-center mb-1">
                    <div
                      className={`w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 shadow-[0_2px_0_rgba(74,46,32,0.25)] ${node.goldenToilet ? 'bg-gradient-to-b from-[#fffbe8] to-[#f2d672] border-[#a88227]' : r ? 'bg-[#f6e59d] border-[#c9973f]' : isAvailable ? 'bg-[#fffaf0] border-[#c9973f]' : 'bg-[#e9e0cd] border-[#b3a58d]'}`}
                    >
                      <StallIcon nodeId={node.id} className="w-6 h-6" />
                    </div>
                    <div className="absolute -bottom-1 right-2 w-6 h-6 rounded-full bg-[#faf3e6] border border-[#5a463a] flex items-center justify-center shadow-[0_2px_0_rgba(74,46,32,0.22)]">
                      <RivalAvatar competitorId={opp.id} className="w-5 h-5" />
                    </div>
                    {r && (
                      <span
                        className="absolute -top-1.5 -left-1 w-5 h-5 rounded-full bg-[#c0392b] border-2 border-[#f6e59d] text-[#fffaf0] flex items-center justify-center shadow-[0_2px_0_rgba(74,46,32,0.35)] z-10"
                        aria-hidden="true"
                      >
                        <CheckIcon className="w-3 h-3 stroke-[3.5]" />
                      </span>
                    )}
                    {node.goldenToilet && !r && (
                      <span
                        className="absolute -top-1.5 -left-1 w-5 h-5 rotate-45 bg-[#f6e59d] border-2 border-[#a88227] shadow-[0_0_8px_rgba(217,164,56,0.75)] z-10"
                        aria-hidden="true"
                      />
                    )}
                    {node.isBoss && (
                      <CrownIcon className="absolute -top-2 -left-0.5 w-4 h-4 text-[#b87b16] fill-[#f6e59d]" />
                    )}
                    {node.ngxOnly && (
                      <span className="ngx-badge absolute top-0 right-0 px-1.5 py-0.5 rounded-md bg-[#c0392b] text-[#fffaf0] text-[8.5px] font-mono font-black inline-flex items-center gap-0.5 z-10">
                        {N && <LockIcon className="w-2.5 h-2.5" />}◆ NGX
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-display font-bold text-[#2b211c] leading-tight truncate">
                    {node.shortStopLabel}
                  </div>
                  <div className="text-[10px] font-mono text-[#5c4a40] tabular-nums truncate">
                    {opp.targetLength}
                    {' cm'}
                  </div>
                  <div className="mt-1 flex justify-center">
                    {r ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#f6e59d] border-2 border-[#c9973f] text-[9px] font-mono font-bold text-[#6e1f14]">
                        <CheckIcon className="w-2.5 h-2.5 stroke-[3]" />
                        <span>Clear</span>
                      </span>
                    ) : isActiveBranch ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#c0392b] border-2 border-[#c9973f] text-[9px] font-mono font-extrabold text-[#fffaf0]">
                        <SparklesIcon className="w-2.5 h-2.5" />
                        <span>Next</span>
                      </span>
                    ) : isAvailable ? (
                      <span className="gold-seal inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold">
                        Open
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#e9e0cd] border border-[#b3a58d] text-[9px] font-mono font-semibold text-[#6b5d4c]">
                        <LockIcon className="w-2.5 h-2.5" />
                        <span>Locked</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          </div>
          <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[10px] bg-[#fffaf0] border-2 border-[#c9973f] shadow-[inset_0_3px_0_#c0392b] text-[10px] font-mono text-[#4a3931]">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <span className="w-4 h-1 rounded-full bg-[#c0392b] inline-block" />
                <span>Cleared Route</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold">
                <span className="w-4 border-t-[3px] border-dashed border-[#c9973f] inline-block" />
                <span>Active Branch</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-4 border-t-2 border-dashed border-[#c9973f]/70 inline-block" />
                <span>Open Choice</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#6b4e08]">
                <span className="w-3.5 h-3.5 rounded bg-gradient-to-b from-[#fff3c4] to-[#f2d672] border border-[#a88227] inline-block shadow-[0_0_6px_rgba(217,164,56,0.6)]" />
                <span>◆ Golden NGX stops</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-bold text-[#6e1f14]">
                <span className="w-3 h-3 rotate-45 bg-[#fffaf0] border-2 border-[#c9973f] inline-block shadow-[0_0_6px_rgba(201,151,63,0.55)]" />
                <span>◆ Alien guest judges (NGX)</span>
              </span>
            </div>
            <span className="text-[#7c6556] font-bold uppercase tracking-wider">
              Level 2 · Restroom Directory
            </span>
          </div>
        </section>
        <aside
          aria-label="Challenger poo build dossier"
          className="lg:col-span-5 card-frame p-5 sm:p-6 flex flex-col justify-between gap-3"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-full border-2 flex items-center justify-center shrink-0 shadow-[0_2px_0_rgba(74,46,32,0.25)] ${scoutedNode.goldenToilet ? 'bg-gradient-to-b from-[#fffbe8] to-[#f2d672] border-[#a88227]' : isScoutedDefeated ? 'bg-[#f6e59d] border-[#c9973f]' : isScoutedAvailable ? 'bg-[#fffaf0] border-[#c9973f]' : 'bg-[#e9e0cd] border-[#b3a58d]'}`}
                >
                  <StallIcon nodeId={scoutedNode.id} className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-mono font-bold uppercase tracking-wider text-[#8f3828] max-sm:leading-tight sm:truncate">
                    {'Stop '}
                    {scoutedNode.tier + 1}
                    {' · '}
                    {scoutedNode.district}
                  </div>
                  <h3 className="text-base sm:text-lg name-treatment leading-tight sm:truncate">
                    {scoutedNode.toiletStopName}
                  </h3>
                  <div className="text-[11px] font-mono text-[#5c4a40] sm:truncate">{scoutedNode.arenaName}</div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full border-2 text-[11px] font-mono font-bold shrink-0 shadow-[0_2px_0_rgba(74,46,32,0.22)] ${isScoutedDefeated ? 'bg-[#f6e59d] border-[#c9973f] text-[#6e1f14]' : isScoutedAvailable ? 'bg-[#c0392b] border-[#c9973f] text-[#fffaf0]' : 'bg-[#e9e0cd] border-[#b3a58d] text-[#6b5d4c]'}`}
              >
                {isScoutedDefeated ? 'Cleared' : isScoutedAvailable ? 'Open Now' : 'Locked'}
              </span>
            </div>
            <div className="flex items-center gap-2" aria-hidden="true">
              <span className="h-[2px] flex-1 bg-[#c9973f]" />
              <span className="block w-2 h-2 rotate-45 bg-[#c0392b] border border-[#6e1f14] shrink-0" />
              <span className="h-[2px] flex-1 bg-[#c9973f]" />
            </div>
            <div
              className={`rounded-2xl border-2 p-2.5 flex items-center gap-2.5 ${scoutedNode.goldenToilet ? 'bg-gradient-to-r from-[#fff3c4] via-[#fffaf0] to-[#f6e59d] border-[#a88227] shadow-[inset_0_2px_0_rgba(255,255,255,0.9),0_4px_14px_rgba(217,164,56,0.35)]' : 'bg-[#fffaf0]/92 border-[#cbb79b]'}`}
            >
              <div className="card-frame-sm p-1 shrink-0">
                <RivalAvatar competitorId={scoutedOpponent.id} className="w-11 h-11 block" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="text-sm name-treatment max-sm:leading-tight sm:truncate">
                    {scoutedNode.goldenToilet ? '◆ ' : ''}
                    {scoutedOpponent.name}
                  </span>
                  <span className="text-[10.5px] font-mono font-bold text-[#6b5514] bg-[#fcf4ce] border border-[#c7ab4e] px-2 py-0.5 rounded-lg sm:shrink-0 sm:max-w-[45%] sm:truncate">
                    {scoutedOppProfile.rpgArchetype}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-[#5c4a40] italic max-sm:leading-snug sm:truncate mt-1 sm:mt-0.5">
                  “{scoutedOpponent.dialogue}”
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <div className="card-frame-sm overflow-hidden p-1">
                <RotatableSpecimenStage
                  mealProfile={scoutedOppProfile}
                  variant="compact"
                  active
                  className="w-full h-[185px] sm:h-[205px]"
                />
              </div>
              <div className="rounded-2xl bg-[#fffaf0]/95 border border-[#cbb79b] px-3 py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-mono font-bold text-[#8f3828] uppercase tracking-wider">
                    Rival Poo Build
                  </span>
                  <span className="text-sm font-display font-bold text-[#2b211c] min-w-0 truncate text-right">
                    {scoutedOpponent.poopBuildName}
                  </span>
                </div>
                <p className="text-[11.5px] font-mono text-[#4a3931] leading-snug">
                  {scoutedOpponent.poopTraitBrief}
                </p>
                <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-[#e5d9c6]">
                  {[
                    {
                      tag: 'Starter',
                      item: scoutedOppProfile.side
                    },
                    {
                      tag: 'Main',
                      item: scoutedOppProfile.main
                    },
                    {
                      tag: 'Drink',
                      item: scoutedOppProfile.drink
                    }
                  ].map(({ tag, item }) => (
                    <div
                      key={tag}
                      className="rounded-xl bg-[#faf3e6] border border-[#d6c4aa] px-1.5 py-1 flex items-center gap-1.5 min-w-0"
                    >
                      <MealComponentIcon itemId={item.id} className="w-4 h-4 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[8.5px] font-mono uppercase text-[#7c6556] font-bold">{tag}</div>
                        <div className="text-[10px] font-display font-bold text-[#2b211c] max-sm:leading-tight sm:truncate">
                          {item.shortName}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono tabular-nums text-center">
              <div className="rounded-xl bg-[#faf3e6] border border-[#cbb79b] px-2 py-1.5">
                <div className="text-[9.5px] text-[#6e5849] uppercase font-bold">Target</div>
                <div className="text-sm font-extrabold text-[#2b211c]">
                  {scoutedOpponent.targetLength}
                  {' cm'}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf3e6] border border-[#cbb79b] px-2 py-1.5">
                <div className="text-[9.5px] text-[#6e5849] uppercase font-bold">Pace</div>
                <div className="text-sm font-extrabold text-[#a84234]">
                  {scoutedOpponent.pushSpeed.toFixed(1)}
                  {' cm/s'}
                </div>
              </div>
              <div className="rounded-xl bg-[#faf3e6] border border-[#cbb79b] px-2 py-1.5">
                <div className="text-[9.5px] text-[#6e5849] uppercase font-bold">Snap Limit</div>
                <div className="text-sm font-extrabold text-[#c0392b]">
                  {scoutedOpponent.tensileLimit}
                  {' cm'}
                </div>
              </div>
            </div>
            {scoutedNode.goldenToilet && (
              <div className="golden-banner rounded-xl bg-gradient-to-r from-[#fff3c4] to-[#f2d672] border-2 border-[#a88227] px-3 py-2.5 text-[11px] font-mono font-black text-[#5c4206] flex items-center gap-2">
                <span className="w-9 h-9 rounded-lg bg-gradient-to-b from-[#fffbe8] to-[#f2d672] border border-[#a88227] flex items-center justify-center shrink-0">
                  <StallIcon nodeId={scoutedNode.id} className="w-6 h-6" />
                </span>
                <span className="min-w-0">
                  {'GOLDEN TOILET · deeper bowl '}
                  {scoutedNode.waterDepthCm}cm · +10% GOLDEN BOWL score
                </span>
                <SparklesIcon className="w-4 h-4 shrink-0 ml-auto" />
              </div>
            )}
            {isScoutedLocked && prerequisiteLabels.length > 0 && (
              <div className="rounded-xl bg-[#f3ead8] border border-[#b39d82] px-3 py-2 text-[11px] font-mono text-[#5c4a40] flex items-center gap-2">
                <LockIcon className="w-3.5 h-3.5 shrink-0 text-[#8a6d56]" />
                <span className="min-w-0">
                  Unlock by clearing{' '}
                  <strong className="text-[#2b211c]">{prerequisiteLabels.join(' or ')}</strong>
                </span>
              </div>
            )}
          </div>
          <div className="space-y-2 pt-1 border-t border-[#dfd1bc]">
            <div className="grid grid-cols-2 gap-2">
              {onChangeWho && (
                <button
                  type="button"
                  onClick={onChangeWho}
                  className="plaque-btn min-h-[44px] px-2.5 rounded-xl flex items-center justify-center sm:justify-between gap-1.5 text-xs font-bold text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] min-w-0"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <PlayerSkinAvatar skinId={playerSkinId} className="w-6 h-6 shrink-0" />
                    <span className="hidden sm:inline truncate">{getPlayerSkin(playerSkinId).name}</span>
                  </span>
                  <span className="text-[#a84234] shrink-0">Change Who</span>
                </button>
              )}
              <button
                type="button"
                onClick={onCustomizeFighter}
                className="plaque-btn min-h-[44px] px-2.5 rounded-xl flex items-center justify-center sm:justify-between gap-1.5 text-xs font-bold text-[#2b211c] cursor-pointer focus-visible:outline-[3px] focus-visible:outline-solid focus-visible:outline-[#c0392b] focus-visible:outline-offset-[-3px] min-w-0"
              >
                <span className="hidden sm:inline truncate">
                  {mealProfile.rpgArchetype}
                  {' ('}
                  {mealProfile.main.shortName})
                </span>
                <span className="inline-flex items-center gap-1 text-[#a84234] shrink-0">
                  <UtensilsCrossedIcon className="w-3.5 h-3.5" />
                  <span>Change Eat</span>
                </span>
              </button>
            </div>
            <div className="hidden lg:block">{fightButton}</div>
          </div>
        </aside>
      </div>
      <div
        className="lg:hidden sticky z-30 rounded-2xl border-2 border-[#c9973f] bg-[#fffaf0] p-2 shadow-[inset_0_3px_0_#c0392b,0_-6px_20px_rgba(74,46,32,0.22)]"
        style={{
          bottom: 'calc(4rem + env(safe-area-inset-bottom) + 0.5rem)'
        }}
      >
        {fightButton}
      </div>
    </div>
  );
};
