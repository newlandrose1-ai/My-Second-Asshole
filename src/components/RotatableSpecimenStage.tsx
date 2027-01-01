import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Pause,
  Play,
  RotateCw,
  Target,
  UtensilsCrossed,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { ComposedMealProfile, PlayerSkinId, SnipRecord } from '../types/game';
import { getDrinkToneMeta } from '../utils/pooColor';
import { CrownGoldIcon, MealComponentIcon } from './GameIcons';

export type InspectIngredientKind =
  | 'corn'
  | 'chili'
  | 'mac'
  | 'oat'
  | 'flax'
  | 'tots'
  | 'popcorn'
  | 'fries'
  | 'pickle';

interface IngredientCalloutMeta {
  kind: InspectIngredientKind;
  chipLabel: string;
  mealItemId: string;
  dishTitle: string;
  statSummary: string;
  accentDot: string;
}

const CALLOUT_BY_KIND: Record<InspectIngredientKind, IngredientCalloutMeta> = {
  corn: {
    kind: 'corn',
    chipLabel: 'Corn',
    mealItemId: 'corn_cup',
    dishTitle: 'Buttered Sweet Corn Cup',
    statSummary: '+22% Grade · +8% Grip · -8% Risk',
    accentDot: '#facc15'
  },
  chili: {
    kind: 'chili',
    chipLabel: 'Chili',
    mealItemId: 'chili_crisps',
    dishTitle: 'Blistered Chili Crisps',
    statSummary: '+14% Rate · +28% Slap · +12% Score',
    accentDot: '#dc2626'
  },
  mac: {
    kind: 'mac',
    chipLabel: 'Macaroni',
    mealItemId: 'mac_cup',
    dishTitle: 'Elbow Mac & Crunch Cup',
    statSummary: '+28% Mass · +22% Slap · +12% Girth',
    accentDot: '#fbbf24'
  },
  oat: {
    kind: 'oat',
    chipLabel: 'Oats & Flax',
    mealItemId: 'oat_seeds',
    dishTitle: 'Toasted Oat & Flax Cluster',
    statSummary: '+26% Grip · -16% Strain · -10% Risk',
    accentDot: '#a3e635'
  },
  flax: {
    kind: 'flax',
    chipLabel: 'Oats & Flax',
    mealItemId: 'oat_seeds',
    dishTitle: 'Toasted Oat & Flax Cluster',
    statSummary: '+26% Grip · -16% Strain · -10% Risk',
    accentDot: '#44403c'
  },
  tots: {
    kind: 'tots',
    chipLabel: 'Bacon Tots',
    mealItemId: 'crumble_tots',
    dishTitle: 'Bacon & Jalapeno Tots',
    statSummary: '+24% Slap · +10% Mass · +6% Score',
    accentDot: '#b91c1c'
  },
  popcorn: {
    kind: 'popcorn',
    chipLabel: 'Popcorn',
    mealItemId: 'popcorn_bucket',
    dishTitle: 'Loaded Popcorn Bucket',
    statSummary: '+16% Grade · +18% Gas Relief · +5% Girth',
    accentDot: '#fef08a'
  },
  fries: {
    kind: 'fries',
    chipLabel: 'Fries',
    mealItemId: 'sesame_fries',
    dishTitle: 'Sesame Scallion Fries',
    statSummary: '+14% Rate · +8% Grip · +5% Score',
    accentDot: '#f59e0b'
  },
  pickle: {
    kind: 'pickle',
    chipLabel: 'Pickles',
    mealItemId: 'pickle_rings',
    dishTitle: 'Dill Pickle & Onion Rings',
    statSummary: '+10% Girth · +10% Mass · +16% Slap',
    accentDot: '#84cc16'
  }
};

function getStarterKind(sideId: string): InspectIngredientKind {
  switch (sideId) {
    case 'chili_crisps':
      return 'chili';
    case 'mac_cup':
      return 'mac';
    case 'oat_seeds':
      return 'oat';
    case 'crumble_tots':
      return 'tots';
    case 'popcorn_bucket':
      return 'popcorn';
    case 'sesame_fries':
      return 'fries';
    case 'pickle_rings':
      return 'pickle';
    case 'corn_cup':
    default:
      return 'corn';
  }
}

interface SurfaceChunk {
  id: number;
  kind: InspectIngredientKind;
  u: number;
  theta: number;
  scale: number;
  tilt: number;
}

interface HitTarget {
  id: number;
  kind: InspectIngredientKind;
  x: number;
  y: number;
  r: number;
}

const seeded = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function buildSurfaceChunks(sideId: string): SurfaceChunk[] {
  const primary = getStarterKind(sideId);
  const secondaryPool: InspectIngredientKind[] = ['corn', 'chili', 'mac', 'oat', 'flax'];
  const count = 24;
  return Array.from({ length: count }, (_, i) => {
    const kind: InspectIngredientKind =
      i % 3 !== 2 ? primary : secondaryPool[i % secondaryPool.length];
    return {
      id: i,
      kind,
      u: 0.12 + (i / (count - 1)) * 0.76 + (seeded(i * 19 + 3) - 0.5) * 0.03,
      theta: (i * 2.39996 + seeded(i * 31 + 7) * 0.45) % (Math.PI * 2),
      scale: 0.88 + seeded(i * 43 + 11) * 0.34,
      tilt: (seeded(i * 59 + 13) - 0.5) * 2.1
    };
  });
}

interface RotatableSpecimenStageProps {
  mealProfile: ComposedMealProfile;
  playerSkinId?: PlayerSkinId;
  /** 'display' is the log by itself: no tiles, plate, steam or controls */
  variant?: 'fullscreen' | 'embedded' | 'compact' | 'display';
  active?: boolean;
  latestRecord?: SnipRecord | null;
  onClose?: () => void;
  onOpenFullscreen?: () => void;
  onEditLoadout?: () => void;
  onStartPrecisionTrial?: () => void;
  onSelectStarter?: (sideId: string) => void;
  showMultipliers?: boolean;
  className?: string;
}

export const RotatableSpecimenStage: React.FC<RotatableSpecimenStageProps> = ({
  mealProfile,
  variant = 'embedded',
  active = true,
  latestRecord,
  onClose,
  onOpenFullscreen,
  onEditLoadout,
  onStartPrecisionTrial,
  onSelectStarter,
  showMultipliers = false,
  className = ''
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const profileRef = useRef<ComposedMealProfile>(mealProfile);
  profileRef.current = mealProfile;

  const rotationRef = useRef<number>(0.42);
  const velocityRef = useRef<number>(0);
  const pokeRef = useRef<number>(0);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    lastX: number;
    startY: number;
    movedPx: number;
  }>({ active: false, startX: 0, lastX: 0, startY: 0, movedPx: 0 });
  const hitTargetsRef = useRef<HitTarget[]>([]);

  const starterKind: InspectIngredientKind = getStarterKind(mealProfile.side.id);

  const [selectedKind, setSelectedKind] = useState<InspectIngredientKind>(starterKind);
  const [selectedChunkId, setSelectedChunkId] = useState<number | null>(null);
  const [angleDeg, setAngleDeg] = useState<number>(24);
  const [autoSpin, setAutoSpin] = useState<boolean>(
    () =>
      variant === 'compact' &&
      !(typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);

  const selectedKindRef = useRef<InspectIngredientKind>(selectedKind);
  selectedKindRef.current = selectedKind;
  const selectedChunkIdRef = useRef<number | null>(selectedChunkId);
  selectedChunkIdRef.current = selectedChunkId;
  const autoSpinRef = useRef<boolean>(autoSpin);
  autoSpinRef.current = autoSpin;
  const zoomTargetRef = useRef<number>(zoomLevel);
  zoomTargetRef.current = zoomLevel;
  const zoomAnimRef = useRef<number>(zoomLevel);

  useEffect(() => {
    setSelectedKind(starterKind);
    setSelectedChunkId(null);
  }, [starterKind]);

  useEffect(() => {
    if (active && variant === 'fullscreen') {
      rotationRef.current = 0.42;
      velocityRef.current = 0;
      setAngleDeg(24);
      setZoomLevel(1.0);
    }
  }, [active, variant]);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let running = true;
    let startTime = performance.now();
    let lastDegEmit = 0;
    let lastDeg = -1;
    let chunksForSide: string | null = null;
    let surfaceChunks: SurfaceChunk[] = [];
    let backdrop: { canvas: HTMLCanvasElement; width: number; height: number; dpr: number } | null = null;

    // Stop drawing while the tab is hidden or the stage is scrolled away
    let frameQueued = false;
    let onScreen = true;
    let pausedAt: number | null = null;
    const canDraw = () => running && onScreen && !document.hidden;
    const queueFrame = () => {
      if (!frameQueued && canDraw()) {
        frameQueued = true;
        rafId = requestAnimationFrame(drawFrame);
      }
    };
    const pause = () => {
      if (pausedAt === null) pausedAt = performance.now();
      if (frameQueued) cancelAnimationFrame(rafId);
      frameQueued = false;
    };
    const resume = () => {
      if (pausedAt !== null && canDraw()) {
        startTime += performance.now() - pausedAt;
        pausedAt = null;
      }
      queueFrame();
    };
    const onVisibilityChange = () => (document.hidden ? pause() : resume());
    document.addEventListener('visibilitychange', onVisibilityChange);

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          onScreen = entries[0]?.isIntersecting ?? true;
          if (onScreen) resume();
          else pause();
        },
        { rootMargin: '80px' }
      );
      observer.observe(canvas);
    }

    // Studio ceramic tile inspection backdrop
    const drawStudioBackdrop = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, '#eef1eb');
      bgGrad.addColorStop(0.58, '#dde5dd');
      bgGrad.addColorStop(1, '#c8d3cb');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle ceramic tile grid
      const tileW = variant === 'compact' ? 28 : 38;
      const tileH = variant === 'compact' ? 20 : 26;
      for (let row = 0, ty = 0; ty < height; row++, ty += tileH) {
        const off = (row % 2) * (tileW * 0.5);
        for (let col = -1, tx = off - tileW; tx < width; col++, tx += tileW) {
          const hsh = seeded(row * 37 + col * 19);
          if (hsh > 0.82) {
            ctx.fillStyle = 'rgba(238, 224, 182, 0.2)';
            ctx.fillRect(tx + 1, ty + 1, tileW - 2, tileH - 2);
          } else if (hsh < 0.14) {
            ctx.fillStyle = 'rgba(196, 178, 158, 0.12)';
            ctx.fillRect(tx + 1, ty + 1, tileW - 2, tileH - 2);
          }
          ctx.fillStyle = 'rgba(255, 253, 248, 0.42)';
          ctx.fillRect(tx + 1, ty + 1, tileW - 2, 1.1);
        }
      }

      ctx.strokeStyle = 'rgba(72, 62, 54, 0.14)';
      ctx.lineWidth = 1;
      for (let row = 0, gy = 0; gy < height; row++, gy += tileH) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
        const off = (row % 2) * (tileW * 0.5);
        for (let gx = off; gx < width; gx += tileW) {
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx, Math.min(height, gy + tileH));
          ctx.stroke();
        }
      }

      // Soft studio spotlight centered behind specimen
      const spot = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        Math.min(width, height) * 0.06,
        width * 0.5,
        height * 0.46,
        Math.max(width, height) * 0.66
      );
      spot.addColorStop(0, 'rgba(255, 251, 240, 0.65)');
      spot.addColorStop(0.5, 'rgba(244, 232, 212, 0.16)');
      spot.addColorStop(1, 'rgba(54, 45, 38, 0.28)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, width, height);
    };

    const drawFrame = (now: number) => {
      frameQueued = false;
      if (!canDraw()) {
        if (pausedAt === null) pausedAt = performance.now();
        return;
      }
      const elapsed = (now - startTime) * 0.001;
      const p = profileRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, variant === 'fullscreen' ? 2 : 1.5);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (width === 0 || height === 0) {
        queueFrame();
        return;
      }

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      if (!dragStateRef.current.active) {
        if (Math.abs(velocityRef.current) > 0.0004) {
          rotationRef.current += velocityRef.current;
          velocityRef.current *= 0.92;
        } else if (autoSpinRef.current) {
          rotationRef.current += 0.0055;
        }
      }
      pokeRef.current *= 0.9;
      zoomAnimRef.current += (zoomTargetRef.current - zoomAnimRef.current) * 0.14;

      if (now - lastDegEmit > 140 && (autoSpinRef.current || Math.abs(velocityRef.current) > 0.003)) {
        const deg = ((Math.round((rotationRef.current * 180) / Math.PI) % 360) + 360) % 360;
        if (deg !== lastDeg) {
          lastDeg = deg;
          setAngleDeg(deg);
        }
        lastDegEmit = now;
      }

      const rot = rotationRef.current;
      const poke = pokeRef.current;
      const zoom = zoomAnimRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // 1. Blit the cached tile backdrop (repainted only when the size changes)
      if (variant !== 'display' && (!backdrop || backdrop.width !== width || backdrop.height !== height || backdrop.dpr !== dpr)) {
        const offscreen = backdrop?.canvas ?? document.createElement('canvas');
        offscreen.width = Math.round(width * dpr);
        offscreen.height = Math.round(height * dpr);
        const octx = offscreen.getContext('2d');
        if (octx) {
          octx.scale(dpr, dpr);
          drawStudioBackdrop(octx, width, height);
        }
        backdrop = { canvas: offscreen, width, height, dpr };
      }
      if (backdrop) ctx.drawImage(backdrop.canvas, 0, 0, width, height);

      // 2. Stage Bounds & Turntable Platter
      const isCompactMode = variant === 'compact' || variant === 'display';
      const isCompactH = height < 520;
      const topY = isCompactMode ? 24 : isCompactH ? 52 : 76;
      const botReserve = isCompactMode
        ? 36
        : variant === 'fullscreen'
        ? isCompactH
          ? 166
          : 204
        : isCompactH
        ? 136
        : 174;
      const botY = height - botReserve;
      const cx = width * (isCompactMode ? 0.5 : showMultipliers ? 0.49 : 0.52);
      const midY = (topY + botY) * 0.5;
      const turdHeight = Math.max(92, botY - topY - (isCompactMode ? 8 : 16));
      const baseR =
        Math.min(width * (isCompactMode ? 0.155 : 0.195), turdHeight * 0.195) *
        Math.min(1.26, Math.max(0.9, p.girthScale));
      const floatY = Math.sin(elapsed * 1.45) * (isCompactMode ? 1.5 : 2.5);

      const colors = p.specimenColors;
      const mainId = p.main.id;
      const drinkId = p.drink.id;
      const drinkTone = getDrinkToneMeta(drinkId);

      // Apply smooth inspection zoom around specimen center
      ctx.save();
      ctx.translate(cx, midY);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -midY);

      // Ceramic Inspection Turntable Platter beneath the specimen
      const platterY = botY + (isCompactMode ? 10 : 12);
      const platterRx = Math.max(46, baseR * (isCompactMode ? 1.85 : 2.15));
      const platterRy = isCompactMode ? 10 : 16;

      if (variant !== 'display') {
        // Platter drop shadow
        const platShadow = ctx.createRadialGradient(cx, platterY + 6, 8, cx, platterY + 6, platterRx * 1.15);
        platShadow.addColorStop(0, 'rgba(34, 24, 18, 0.34)');
        platShadow.addColorStop(1, 'rgba(34, 24, 18, 0)');
        ctx.fillStyle = platShadow;
        ctx.beginPath();
        ctx.ellipse(cx, platterY + 6, platterRx * 1.15, platterRy * 1.18, 0, 0, Math.PI * 2);
        ctx.fill();

        // Platter outer rim thickness
        ctx.fillStyle = '#bfb19d';
        ctx.strokeStyle = '#4e3f35';
        ctx.lineWidth = isCompactMode ? 1.4 : 1.8;
        ctx.beginPath();
        ctx.ellipse(cx, platterY + (isCompactMode ? 3 : 5), platterRx, platterRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Platter top surface
        const platGrad = ctx.createLinearGradient(cx - platterRx, platterY, cx + platterRx, platterY);
        platGrad.addColorStop(0, '#f3ebdd');
        platGrad.addColorStop(0.5, '#fffdf7');
        platGrad.addColorStop(1, '#dfd2be');
        ctx.fillStyle = platGrad;
        ctx.beginPath();
        ctx.ellipse(cx, platterY, platterRx, platterRy, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Rotating 360° degree tick marks around platter edge
        const tickCount = 24;
        for (let t = 0; t < tickCount; t++) {
          const theta = (t / tickCount) * Math.PI * 2 + rot;
          const isMajor = t % 6 === 0;
          const innerF = isMajor ? 0.8 : 0.88;
          const x1 = cx + Math.sin(theta) * platterRx * innerF;
          const y1 = platterY + Math.cos(theta) * platterRy * innerF;
          const x2 = cx + Math.sin(theta) * platterRx * 0.96;
          const y2 = platterY + Math.cos(theta) * platterRy * 0.96;
          ctx.strokeStyle = isMajor ? 'rgba(69, 53, 44, 0.7)' : 'rgba(92, 74, 64, 0.34)';
          ctx.lineWidth = isMajor ? 1.6 : 1;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        // Soft ambient poo shadow on platter surface
        const floorShadow = ctx.createRadialGradient(cx + 2, platterY + 1, 4, cx + 2, platterY + 1, baseR * 1.65);
        floorShadow.addColorStop(0, 'rgba(30, 16, 8, 0.42)');
        floorShadow.addColorStop(0.65, 'rgba(30, 16, 8, 0.16)');
        floorShadow.addColorStop(1, 'rgba(30, 16, 8, 0)');
        ctx.fillStyle = floorShadow;
        ctx.beginPath();
        ctx.ellipse(cx + 2, platterY + 1, baseR * 1.55, platterRy * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Sculpted Segmented Bolus Poo Geometry (Bristol Type 3-4 with natural pinched waists)
      const segCount = 26;
      const nodes: Array<{ x: number; y: number; radius: number; pinch: number }> = [];
      for (let i = 0; i < segCount; i++) {
        const u = i / (segCount - 1);
        const y = topY + floatY + u * turdHeight;

        // Realistic organic S-bend + subtle twist from rotating
        const curveX =
          Math.sin(u * Math.PI * 1.55 + rot) * (baseR * 0.36) +
          Math.cos(u * Math.PI * 0.9 - rot * 0.55) * (baseR * 0.16) +
          Math.sin(elapsed * 22 + i * 0.5) * poke * 5.5;

        // Taper: plump crown head, robust middle, pinched tapered tail tip
        let taper = 0.84 + Math.sin(u * Math.PI) * 0.22;
        if (u < 0.12) taper *= 0.72 + (u / 0.12) * 0.28;
        if (u > 0.72) taper *= 1 - ((u - 0.72) / 0.28) * 0.56;

        if (mainId === 'chili_mac') {
          taper *= u > 0.38 && u < 0.82 ? 1.12 : 0.96;
        } else if (mainId === 'rye_braid') {
          taper *= 1.03 + Math.sin(i * 1.7 + rot) * 0.08;
        } else if (mainId === 'ghost_burrito') {
          taper *= 0.96 + (i % 3 === 0 ? 0.09 : -0.05);
        }

        // Pinched bulbous segment waists (creates 4–5 distinct organic fecal lumps!)
        const segPhase = u * Math.PI * 4.4 + 0.38;
        const bolusWave = Math.abs(Math.sin(segPhase));
        const pinch = 0.76 + bolusWave * 0.3;

        // Slight individual asymmetry per segment
        const lumpSeed = 0.95 + Math.sin(i * 1.35 + rot * 0.25) * 0.06;

        nodes.push({
          x: cx + curveX,
          y,
          radius: Math.max(isCompactMode ? 8 : 13, baseR * taper * pinch * lumpSeed * (1 + poke * 0.04)),
          pinch
        });
      }

      const leftPts: Array<{ x: number; y: number }> = [];
      const rightPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < nodes.length; i++) {
        const curr = nodes[i];
        const prev = nodes[Math.max(0, i - 1)];
        const next = nodes[Math.min(nodes.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;

        // Natural irregular lumpiness on both sides as it rotates
        const leftLump =
          0.95 +
          Math.sin(i * 1.45 + rot * 0.95) * 0.1 +
          Math.cos(i * 2.7 - rot * 0.4) * 0.05;
        const rightLump =
          0.95 +
          Math.sin(i * 1.45 + rot * 0.95 + 1.15) * 0.1 +
          Math.cos(i * 2.7 + rot * 0.4 + 0.9) * 0.05;

        leftPts.push({
          x: curr.x + nx * curr.radius * leftLump,
          y: curr.y + ny * curr.radius * leftLump
        });
        rightPts.push({
          x: curr.x - nx * curr.radius * rightLump,
          y: curr.y - ny * curr.radius * rightLump
        });
      }

      const head = nodes[0];
      const tip = nodes[nodes.length - 1];

      const buildTurdPath = () => {
        ctx.beginPath();
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        // Sculpted pinched crown top
        ctx.bezierCurveTo(
          head.x - head.radius * 0.55,
          head.y - head.radius * 1.02,
          head.x + head.radius * 0.48,
          head.y - head.radius * 0.92,
          rightPts[0].x,
          rightPts[0].y
        );
        for (let i = 0; i < rightPts.length - 1; i++) {
          const mx = (rightPts[i].x + rightPts[i + 1].x) * 0.5;
          const my = (rightPts[i].y + rightPts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(rightPts[i].x, rightPts[i].y, mx, my);
        }
        const lastR = rightPts[rightPts.length - 1];
        ctx.lineTo(lastR.x, lastR.y);
        // Slight organic pinched/twisted tail tip
        const tipTwist = Math.sin(rot * 1.1) * (baseR * 0.22);
        ctx.quadraticCurveTo(
          tip.x + tipTwist,
          tip.y + tip.radius * 1.55,
          leftPts[leftPts.length - 1].x,
          leftPts[leftPts.length - 1].y
        );
        for (let i = leftPts.length - 1; i > 0; i--) {
          const mx = (leftPts[i].x + leftPts[i - 1].x) * 0.5;
          const my = (leftPts[i].y + leftPts[i - 1].y) * 0.5;
          ctx.quadraticCurveTo(leftPts[i].x, leftPts[i].y, mx, my);
        }
        ctx.closePath();
      };

      // Soft cast shadow behind turd
      ctx.save();
      ctx.translate(8, 8);
      buildTurdPath();
      ctx.fillStyle = 'rgba(34, 22, 16, 0.24)';
      ctx.fill();
      ctx.restore();

      // Cylindrical pigment body gradient (blended Main + Drink tone!)
      const bodyGrad = ctx.createLinearGradient(cx - baseR * 1.3, topY, cx + baseR * 1.3, topY + 28);
      bodyGrad.addColorStop(0, colors[0]);
      bodyGrad.addColorStop(0.46, colors[1]);
      bodyGrad.addColorStop(1, colors[2]);
      ctx.fillStyle = bodyGrad;
      buildTurdPath();
      ctx.fill();

      // Clip interior shading, deep crevices, mottling & natural damp glints
      ctx.save();
      buildTurdPath();
      ctx.clip();

      // Soft warm diffuse lobe lighting
      const sss = ctx.createRadialGradient(
        cx - baseR * 0.42,
        topY + turdHeight * 0.36,
        baseR * 0.25,
        cx,
        topY + turdHeight * 0.45,
        baseR * 2.5
      );
      sss.addColorStop(0, 'rgba(255, 224, 184, 0.2)');
      sss.addColorStop(0.58, 'rgba(182, 108, 62, 0.08)');
      sss.addColorStop(1, 'rgba(54, 24, 10, 0)');
      ctx.fillStyle = sss;
      ctx.fillRect(cx - baseR * 3.2, topY - 40, baseR * 6.4, turdHeight + 90);

      // Right-side cylindrical core shadow
      ctx.strokeStyle = 'rgba(18, 8, 3, 0.44)';
      ctx.lineWidth = Math.max(14, baseR * 0.54);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < nodes.length; i++) {
        const pt = nodes[i];
        const sx = pt.x + pt.radius * 0.68;
        if (i === 0) ctx.moveTo(sx, pt.y);
        else ctx.lineTo(sx, pt.y);
      }
      ctx.stroke();

      // Subtle bounce light rim on far right side
      ctx.strokeStyle = 'rgba(255, 226, 196, 0.14)';
      ctx.lineWidth = Math.max(2, baseR * 0.08);
      ctx.beginPath();
      for (let i = 0; i < nodes.length; i++) {
        const pt = nodes[i];
        const rx = pt.x + pt.radius * 0.9;
        if (i === 0) ctx.moveTo(rx, pt.y);
        else ctx.lineTo(rx, pt.y);
      }
      ctx.stroke();

      // Organic matte-damp surface bumps, pores & subtle fecal color variation
      for (let i = 0; i < nodes.length; i++) {
        const pt = nodes[i];
        for (let m = 0; m < 5; m++) {
          const theta = (i * 1.65 + m * 1.26 + rot) % (Math.PI * 2);
          const vis = Math.cos(theta);
          if (vis < -0.15) continue;
          const mx = pt.x + Math.sin(theta) * pt.radius * 0.82;
          const my = pt.y + (seeded(i * 29 + m * 7) - 0.5) * 12;
          const mr = (2.2 + seeded(i * 13 + m * 19) * 3.8) * (0.65 + vis * 0.35);
          if (m === 0) {
            ctx.fillStyle = drinkTone.mottleColor;
          } else {
            ctx.fillStyle = m % 2 === 0 ? 'rgba(26, 11, 4, 0.22)' : 'rgba(248, 218, 184, 0.12)';
          }
          ctx.beginPath();
          ctx.ellipse(mx, my, mr * 1.35, mr * 0.78, seeded(i + m) * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Micro-grain speckles for textured organic feel (not smooth glossy plastic)
      for (let s = 0; s < (isCompactMode ? 55 : 110); s++) {
        const u = seeded(s * 17 + 3);
        const f = u * (nodes.length - 1.001);
        const idx = Math.floor(f);
        const a = nodes[idx];
        const b = nodes[idx + 1];
        const frac = f - idx;
        const sxBase = a.x + (b.x - a.x) * frac;
        const syBase = a.y + (b.y - a.y) * frac;
        const srBase = a.radius + (b.radius - a.radius) * frac;
        const theta = (seeded(s * 31 + 11) * Math.PI * 2 + rot) % (Math.PI * 2);
        if (Math.cos(theta) < 0) continue;
        const px = sxBase + Math.sin(theta) * srBase * 0.88;
        const py = syBase + (seeded(s * 43) - 0.5) * 8;
        ctx.fillStyle = s % 3 === 0 ? 'rgba(18, 8, 2, 0.28)' : 'rgba(255, 232, 200, 0.12)';
        ctx.beginPath();
        ctx.arc(px, py, 0.9 + seeded(s * 19) * 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Deep pinched fecal segment fissures/cracks wrapping around the curved body
      for (let i = 1; i < nodes.length - 1; i++) {
        const pt = nodes[i];
        const prev = nodes[Math.max(0, i - 1)];
        const next = nodes[Math.min(nodes.length - 1, i + 1)];
        const isWaist = pt.pinch < 0.88 || pt.radius < (prev.radius + next.radius) * 0.5;
        if (!isWaist && i % 3 !== 0) continue;

        const tilt = Math.sin(i * 1.9 + rot * 0.5) * 0.22;
        const crackAlpha = isWaist ? 0.56 : 0.3;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(tilt);

        // Soft crevice AO shadow band
        ctx.strokeStyle = `rgba(22, 9, 2, ${crackAlpha * 0.52})`;
        ctx.lineWidth = isWaist ? Math.max(4.5, baseR * 0.16) : 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.radius * (isWaist ? 0.98 : 0.72), isWaist ? 5.6 : 3.8, 0, 0.1, Math.PI - 0.1);
        ctx.stroke();

        // Crisp dark crack crease
        ctx.strokeStyle = `rgba(16, 6, 2, ${crackAlpha})`;
        ctx.lineWidth = isWaist ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0.5, pt.radius * (isWaist ? 0.92 : 0.66), isWaist ? 4.8 : 3.1, 0, 0.16, Math.PI - 0.16);
        ctx.stroke();

        // Subtle warm highlight hugging the upper lip of the next lump below the crack
        ctx.strokeStyle = 'rgba(255, 224, 186, 0.22)';
        ctx.lineWidth = isWaist ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.ellipse(-1.5, isWaist ? 3.8 : 2.5, pt.radius * 0.72, isWaist ? 3.5 : 2.3, 0, 0.28, Math.PI - 0.32);
        ctx.stroke();

        ctx.restore();
      }

      // Main-dish texture flecks & natural drink-dye tone streaks (NO bubbles!)
      for (let i = 1; i < nodes.length - 1; i++) {
        const pt = nodes[i];
        const r1 = seeded(i * 23 + 5);
        const r2 = seeded(i * 47 + 11);
        const r3 = seeded(i * 71 + 19);

        if (mainId === 'oat_brioche' && i % 2 === 0) {
          ctx.fillStyle = r3 > 0.5 ? 'rgba(136, 19, 55, 0.42)' : 'rgba(253, 230, 138, 0.28)';
          ctx.beginPath();
          ctx.ellipse(pt.x + (r1 - 0.5) * pt.radius * 0.8, pt.y, 3.2, 2.0, r2 * 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (mainId === 'ghost_burrito') {
          ctx.fillStyle = r2 > 0.45 ? 'rgba(69, 10, 10, 0.42)' : 'rgba(239, 68, 68, 0.3)';
          ctx.beginPath();
          ctx.ellipse(pt.x + (r1 - 0.5) * pt.radius * 0.85, pt.y, 4.0, 2.2, r3 * 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (mainId === 'rye_braid') {
          ctx.strokeStyle = 'rgba(132, 169, 72, 0.38)';
          ctx.lineWidth = 2.0;
          ctx.lineCap = 'round';
          const dir = i % 2 === 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(pt.x - pt.radius * 0.65, pt.y - 3 * dir);
          ctx.quadraticCurveTo(pt.x, pt.y + 4 * dir, pt.x + pt.radius * 0.65, pt.y + 2 * dir);
          ctx.stroke();
        } else if (mainId === 'chili_mac') {
          ctx.fillStyle = r3 > 0.42 ? 'rgba(234, 179, 8, 0.38)' : 'rgba(104, 34, 18, 0.4)';
          ctx.beginPath();
          ctx.ellipse(pt.x + (r1 - 0.5) * pt.radius * 0.72, pt.y, pt.radius * 0.34, 3.2, (r2 - 0.5) * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Subtle organic drink tone mottling (replaces fake neon stripes & bubbles)
        if (drinkId === 'blue_slushie') {
          ctx.fillStyle = 'rgba(28, 86, 84, 0.28)';
          ctx.beginPath();
          ctx.ellipse(
            pt.x + (r2 - 0.5) * pt.radius * 0.85,
            pt.y + (r1 - 0.5) * 8,
            pt.radius * 0.38,
            4.5,
            (r3 - 0.5) * 1.2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else if (drinkId === 'triple_espresso') {
          ctx.fillStyle = 'rgba(22, 10, 4, 0.32)';
          ctx.beginPath();
          ctx.ellipse(
            pt.x + (r3 - 0.5) * pt.radius * 0.7,
            pt.y + (r2 - 0.5) * 6,
            pt.radius * 0.28,
            3.8,
            r1 * 2,
            0,
            Math.PI * 2
          );
          ctx.fill();
        } else if (drinkId === 'chili_cooler') {
          ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
          ctx.beginPath();
          ctx.ellipse(
            pt.x + (r3 - 0.5) * pt.radius * 0.95,
            pt.y + (r1 - 0.5) * 7,
            1.7,
            1.2,
            r2 * 3,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      // Soft broken damp moisture glints hugging the rounded bulges (no rigid sausage stripe)
      for (let i = 1; i < nodes.length - 1; i += 2) {
        const pt = nodes[i];
        if (pt.pinch < 0.85) continue;
        const gx = pt.x - pt.radius * 0.4;
        const gy = pt.y + (seeded(i * 19 + 5) - 0.5) * 3;
        ctx.fillStyle = drinkTone.highlightTint;
        ctx.globalAlpha = drinkTone.glossAlpha * 0.5;
        ctx.beginPath();
        ctx.ellipse(gx, gy, Math.max(2.6, pt.radius * 0.14), isCompactMode ? 5 : 7.5, -0.18, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 250, 242, 0.78)';
        ctx.globalAlpha = drinkTone.glossAlpha * 0.72;
        ctx.beginPath();
        ctx.ellipse(gx - 1, gy - 1.5, Math.max(1.1, pt.radius * 0.055), isCompactMode ? 2.4 : 3.6, -0.18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      // Crisp dark exterior contour
      ctx.strokeStyle = '#241812';
      ctx.lineWidth = isCompactMode ? 2.8 : 3.4;
      ctx.lineJoin = 'round';
      buildTurdPath();
      ctx.stroke();

      // 4. Rotating 3/4 Surface Ingredients nestled into recessed pockets
      const nextHitTargets: HitTarget[] = [];
      const activeKind = selectedKindRef.current;
      const activeChunkId = selectedChunkIdRef.current;

      const interpNode = (u: number) => {
        const f = Math.max(0, Math.min(nodes.length - 1.001, u * (nodes.length - 1)));
        const idx = Math.floor(f);
        const frac = f - idx;
        const a = nodes[idx];
        const b = nodes[idx + 1];
        return {
          x: a.x + (b.x - a.x) * frac,
          y: a.y + (b.y - a.y) * frac,
          radius: a.radius + (b.radius - a.radius) * frac
        };
      };

      if (chunksForSide !== p.side.id) {
        chunksForSide = p.side.id;
        surfaceChunks = buildSurfaceChunks(p.side.id);
      }
      const projected = surfaceChunks
        .map((chunk) => {
          const rel = chunk.theta + rot;
          const cosZ = Math.cos(rel);
          const sinX = Math.sin(rel);
          return { chunk, cosZ, sinX };
        })
        .filter((item) => item.cosZ > -0.3)
        .sort((a, b) => a.cosZ - b.cosZ);

      for (const { chunk, cosZ, sinX } of projected) {
        const spine = interpNode(chunk.u);
        const isRim = Math.abs(sinX) > 0.7;
        const xOffset = sinX * spine.radius * (isRim ? 0.96 : 0.76);
        const cxPos = spine.x + xOffset;
        const cyPos = spine.y;
        const sc = (baseR / 38) * chunk.scale * (0.8 + Math.max(0, cosZ) * 0.24);
        const isHighlighted =
          activeChunkId !== null ? chunk.id === activeChunkId : chunk.kind === activeKind;

        // Recessed fecal socket around embedded ingredient
        ctx.fillStyle = 'rgba(22, 9, 3, 0.56)';
        ctx.beginPath();
        ctx.ellipse(
          cxPos + 0.6 * sc,
          cyPos + 1.0 * sc,
          7.8 * sc,
          5.6 * sc,
          chunk.tilt,
          0,
          Math.PI * 2
        );
        ctx.fill();

        if (chunk.kind === 'corn') {
          const kGrad = ctx.createRadialGradient(
            cxPos - 1.6 * sc,
            cyPos - 1.4 * sc,
            0.5,
            cxPos,
            cyPos,
            6.5 * sc
          );
          kGrad.addColorStop(0, '#fef08a');
          kGrad.addColorStop(0.55, '#eab308');
          kGrad.addColorStop(1, '#a16207');
          ctx.fillStyle = kGrad;
          ctx.strokeStyle = '#4e260a';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(cxPos, cyPos, 6.0 * sc, 4.5 * sc, chunk.tilt, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = 'rgba(255, 252, 230, 0.8)';
          ctx.beginPath();
          ctx.arc(cxPos - 1.5 * sc, cyPos - 1.2 * sc, 1.3 * sc, 0, Math.PI * 2);
          ctx.fill();
        } else if (chunk.kind === 'chili') {
          ctx.save();
          ctx.translate(cxPos, cyPos);
          ctx.rotate(chunk.tilt);
          ctx.fillStyle = '#dc2626';
          ctx.strokeStyle = '#5c0f0f';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(-8.2 * sc, -2.2 * sc);
          ctx.quadraticCurveTo(0, -7.8 * sc, 8.8 * sc, -1.0 * sc);
          ctx.quadraticCurveTo(1.2 * sc, 4.8 * sc, -8.2 * sc, -2.2 * sc);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(254, 215, 215, 0.72)';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(-4.0 * sc, -2.0 * sc);
          ctx.quadraticCurveTo(0, -4.8 * sc, 4.6 * sc, -1.4 * sc);
          ctx.stroke();
          ctx.restore();
        } else if (chunk.kind === 'mac') {
          ctx.save();
          ctx.translate(cxPos, cyPos);
          ctx.rotate(chunk.tilt + sinX * 0.6);
          ctx.strokeStyle = '#5e2e0a';
          ctx.lineWidth = 7.0 * sc;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(0, 0, 6.0 * sc, 0.2, Math.PI * 1.05);
          ctx.stroke();

          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 4.9 * sc;
          ctx.beginPath();
          ctx.arc(0, 0, 6.0 * sc, 0.2, Math.PI * 1.05);
          ctx.stroke();

          ctx.strokeStyle = '#fef9c3';
          ctx.lineWidth = 1.4 * sc;
          ctx.beginPath();
          ctx.arc(-0.5 * sc, -0.5 * sc, 6.0 * sc, 0.35, Math.PI * 0.85);
          ctx.stroke();
          ctx.restore();
        } else if (chunk.kind === 'oat') {
          ctx.save();
          ctx.translate(cxPos, cyPos);
          ctx.rotate(chunk.tilt);
          ctx.fillStyle = '#e5cf8e';
          ctx.strokeStyle = '#5a2d0a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(0, 0, 7.2 * sc, 2.8 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(104, 48, 12, 0.55)';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(-4.2 * sc, 0);
          ctx.lineTo(4.2 * sc, 0);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(cxPos, cyPos);
          ctx.rotate(chunk.tilt);
          ctx.fillStyle = '#292524';
          ctx.strokeStyle = '#0c0a09';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.ellipse(0, 0, 4.1 * sc, 2.2 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(253, 230, 138, 0.45)';
          ctx.beginPath();
          ctx.arc(-1.1 * sc, -0.5 * sc, 0.8 * sc, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (isHighlighted && !isCompactMode && cosZ > 0.1) {
          const pulse = 1 + Math.sin(elapsed * 4.8) * 0.1;
          ctx.strokeStyle = 'rgba(233, 119, 103, 0.88)';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(cxPos, cyPos, 11.2 * sc * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (cosZ > -0.1) {
          // Store screen-space hit target accounting for zoom
          const screenX = cx + (cxPos - cx) * zoom;
          const screenY = midY + (cyPos - midY) * zoom;
          nextHitTargets.push({
            id: chunk.id,
            kind: chunk.kind,
            x: screenX,
            y: screenY,
            r: Math.max(18, 13 * sc * zoom)
          });
        }
      }

      hitTargetsRef.current = nextHitTargets;

      // 5. Viscous Soft Drips + Warm Rising Steam
      const dripIndices = [Math.floor(nodes.length * 0.66), nodes.length - 1];
      for (let d = 0; d < dripIndices.length; d++) {
        const dn = nodes[dripIndices[d]];
        if (!dn) continue;
        const cycle = (elapsed * 0.44 + d * 0.42) % 1;
        const dripLen = (isCompactMode ? 6 : 9) + cycle * (isCompactMode ? 5 : 8);
        const dx = d === dripIndices.length - 1 ? dn.x + Math.sin(rot * 1.1) * (baseR * 0.12) : dn.x - dn.radius * 0.5;
        const dy = dn.y + (d === dripIndices.length - 1 ? dn.radius * 1.0 : 5);

        ctx.fillStyle = colors[1];
        ctx.strokeStyle = '#241812';
        ctx.lineWidth = isCompactMode ? 1.7 : 2.1;
        ctx.beginPath();
        ctx.moveTo(dx - 3.6, dy);
        ctx.quadraticCurveTo(dx - 4.0, dy + dripLen * 0.62, dx, dy + dripLen);
        ctx.quadraticCurveTo(dx + 4.0, dy + dripLen * 0.62, dx + 3.6, dy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 250, 240, 0.65)';
        ctx.beginPath();
        ctx.arc(dx - 0.9, dy + dripLen * 0.6, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      const isSpicy = drinkId === 'chili_cooler' || mainId === 'ghost_burrito';
      ctx.strokeStyle = isSpicy ? 'rgba(216, 88, 56, 0.62)' : 'rgba(255, 250, 240, 0.66)';
      ctx.lineWidth = isCompactMode ? 1.7 : 2.2;
      ctx.lineCap = 'round';
      const wisps = variant === 'display' ? 0 : 3;
      for (let w = 0; w < wisps; w++) {
        const idx = Math.min(nodes.length - 1, Math.floor(((w + 1) * nodes.length) / 4));
        const n = nodes[idx];
        const side = w % 2 === 0 ? -1 : 1;
        const wx = n.x + side * (n.radius + (isCompactMode ? 9 : 14));
        const progress = (elapsed * 0.34 + w * 0.31) % 1;
        const wy = n.y - progress * (isCompactMode ? 22 : 34);
        ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.72;
        ctx.beginPath();
        ctx.moveTo(wx, wy + 14);
        ctx.quadraticCurveTo(wx + side * 7, wy + 5, wx - side * 2, wy - 8);
        ctx.stroke();
      }
      ctx.restore();

      ctx.restore(); // End zoom transform
      ctx.restore(); // End DPR scale
      queueFrame();
    };

    queueFrame();
    return () => {
      running = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      observer?.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [active, variant, showMultipliers]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      lastX: e.clientX,
      startY: e.clientY,
      movedPx: 0
    };
    velocityRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.lastX;
    dragStateRef.current.lastX = e.clientX;
    dragStateRef.current.movedPx = Math.max(
      dragStateRef.current.movedPx,
      Math.hypot(e.clientX - dragStateRef.current.startX, e.clientY - dragStateRef.current.startY)
    );
    const deltaRot = dx * 0.012;
    rotationRef.current += deltaRot;
    velocityRef.current = deltaRot * 0.85;
    const deg = ((Math.round((rotationRef.current * 180) / Math.PI) % 360) + 360) % 360;
    setAngleDeg(deg);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasTap = dragStateRef.current.movedPx < 10;
    dragStateRef.current.active = false;
    if (wasTap) {
      const rect = e.currentTarget.getBoundingClientRect();
      const tapX = e.clientX - rect.left;
      const tapY = e.clientY - rect.top;
      let closest: HitTarget | null = null;
      let bestDist = Infinity;
      for (const t of hitTargetsRef.current) {
        const dist = Math.hypot(tapX - t.x, tapY - t.y);
        if (dist <= t.r + 12 && dist < bestDist) {
          bestDist = dist;
          closest = t;
        }
      }
      if (closest) {
        setSelectedKind(closest.kind);
        setSelectedChunkId(closest.id);
        pokeRef.current = 0.72;
      } else {
        pokeRef.current = 1.0;
      }
    }
  };

  const activeCallout = CALLOUT_BY_KIND[selectedKind];
  const drinkTone = getDrinkToneMeta(mealProfile.drink.id);
  const caliberCm = (mealProfile.girthScale * 3.8).toFixed(1);
  const heroSizeCm = (
    latestRecord
      ? latestRecord.lengthCm
      : Math.max(21.5, Math.min(31.5, 25.9 * (mealProfile.tensileStrengthMult * 0.55 + 0.45)))
  ).toFixed(1);
  const heroGrade = latestRecord?.goldenAscended
    ? 'S+'
    : latestRecord?.cleanCut
    ? 'A+'
    : mealProfile.qualityGainMult >= 1.12
    ? 'A+'
    : mealProfile.qualityGainMult >= 1.0
    ? 'A'
    : 'B+';

  const calloutChips: IngredientCalloutMeta[] = (() => {
    const basePool: InspectIngredientKind[] = ['corn', 'chili', 'mac', 'oat'];
    const ordered: InspectIngredientKind[] = basePool.includes(starterKind)
      ? basePool
      : [starterKind, ...basePool.slice(0, 3)];
    return ordered.map((k) => CALLOUT_BY_KIND[k]);
  })();

  if (variant === 'display') return <canvas ref={canvasRef} aria-hidden="true" className={className} />;

  return (
    <div
      className={`relative overflow-hidden bg-[#dde5dd] flex flex-col justify-between select-none ${
        variant === 'embedded'
          ? 'rounded-2xl border-2 border-[#6e5849] shadow-[0_14px_30px_rgba(59,44,34,0.14)]'
          : variant === 'compact'
          ? 'rounded-xl border border-white/20'
          : ''
      } ${className}`}
    >
      {/* Interactive Rotatable 3D Poo Canvas */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStateRef.current.active = false;
        }}
        className="absolute inset-0 w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Top Floating Bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-3 sm:px-4 pt-2.5 sm:pt-3 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 bg-[#faf3e6]/92 border border-[#b49e82] rounded-xl px-2.5 py-1.5 shadow-xs">
          <span className="text-[11px] font-display font-bold text-[#2b211c] whitespace-nowrap">
            {variant === 'compact' ? 'Live Poo' : 'Inspect Mode'}
          </span>
          <span aria-hidden="true" className="text-[#9e886e]">·</span>
          <span className="text-[11px] font-mono font-semibold text-[#5c4a40] tabular-nums whitespace-nowrap">
            {angleDeg}°
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {variant !== 'compact' && (
            <>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => (z > 1.1 ? 1.0 : 1.38))}
                aria-label={zoomLevel > 1.1 ? 'Zoom out specimen' : 'Zoom in specimen'}
                title={zoomLevel > 1.1 ? 'Reset Zoom' : 'Zoom In'}
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[#faf3e6]/92 hover:bg-[#fffaf0] border border-[#b49e82] flex items-center justify-center gap-1 text-xs font-bold text-[#3f3027] shadow-xs transition-colors cursor-pointer"
              >
                {zoomLevel > 1.1 ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline tabular-nums">{zoomLevel > 1.1 ? '1×' : '1.4×'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoSpin((s) => !s)}
                aria-label={autoSpin ? 'Pause turntable spin' : 'Auto-spin turntable'}
                title={autoSpin ? 'Pause Spin' : 'Auto Spin'}
                className={`min-w-[44px] min-h-[44px] px-2.5 rounded-xl border flex items-center justify-center gap-1 text-xs font-bold shadow-xs transition-colors cursor-pointer ${
                  autoSpin
                    ? 'bg-[#e97767] border-[#452923] text-[#231714]'
                    : 'bg-[#faf3e6]/92 hover:bg-[#fffaf0] border-[#b49e82] text-[#3f3027]'
                }`}
              >
                {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{autoSpin ? 'Spinning' : 'Auto'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              velocityRef.current = 0.095;
            }}
            aria-label="Spin specimen"
            title="Give a Spin"
            className="min-w-[44px] min-h-[44px] px-2 rounded-xl bg-[#faf3e6]/92 hover:bg-[#fffaf0] border border-[#b49e82] flex items-center justify-center gap-1 text-xs font-bold text-[#3f3027] shadow-xs transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            {variant !== 'compact' && <span className="hidden sm:inline">Spin</span>}
          </button>

          {onOpenFullscreen && (
            <button
              type="button"
              onClick={onOpenFullscreen}
              aria-label="Open full inspect mode"
              title="Inspect Mode"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[#fbbf24] hover:bg-[#fcd34d] border border-[#594726] flex items-center justify-center gap-1 text-xs font-display font-bold text-[#231714] shadow-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Inspect</span>
            </button>
          )}

          {variant === 'fullscreen' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspection mode"
              className="plaque-btn min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl text-[#2b211c] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Left Ruler in Full/Embedded Inspect Mode */}
      {variant !== 'compact' && (
        <aside
          aria-label="Caliber ruler"
          className={`pointer-events-none absolute left-2.5 sm:left-3.5 top-16 ${
            variant === 'fullscreen' ? 'bottom-52' : 'bottom-40'
          } flex flex-col justify-between py-2 px-1.5 rounded-xl bg-[#faf3e6]/86 border border-[#b49e82] shadow-xs font-mono tabular-nums text-[10px] font-bold text-[#3f3027] z-10`}
        >
          <div className="text-[9px] text-[#7a5d48] text-center leading-tight">
            CAL
            <span className="block text-[10px] text-[#2b211c]">Ø{caliberCm}</span>
          </div>
          <div className="flex-1 flex flex-col justify-between my-2 border-l-2 border-[#7a6456]/55 pl-1.5">
            {[0, 5, 10, 15, 20, 25, 30].map((cm) => (
              <div key={cm} className="flex items-center gap-1">
                <span
                  className={`block bg-[#6e5849] ${
                    cm % 10 === 0 ? 'w-3 h-[2px]' : 'w-1.5 h-[1.5px] opacity-60'
                  }`}
                />
                {cm % 10 === 0 && <span className="text-[9.5px] leading-none">{cm}</span>}
              </div>
            ))}
          </div>
          <div className="text-[9px] text-[#455e54] text-center">
            {mealProfile.girthScale.toFixed(2)}x
          </div>
        </aside>
      )}

      {/* Top-Right Compact Spec Card (Size / Grade / Colour Tone) */}
      {variant !== 'compact' && !showMultipliers && (
        <div
          aria-label="Specimen key stats"
          className="pointer-events-none absolute top-16 right-2.5 sm:right-3.5 z-10 flex flex-col items-end gap-1.5 font-mono tabular-nums"
        >
          <div className="px-2.5 py-1.5 rounded-xl bg-[#faf3e6]/92 border border-[#b49e82] shadow-xs text-right">
            <div className="text-[10px] text-[#7c6556] font-bold leading-none">
              Est. Length
            </div>
            <div className="text-sm sm:text-base font-display font-bold text-[#2b211c] leading-tight mt-0.5">
              {heroSizeCm} cm · {heroGrade}
            </div>
          </div>

          <div className="px-2.5 py-1.5 rounded-xl bg-[#faf3e6]/90 border border-[#b49e82] shadow-xs flex items-center gap-2 text-[10.5px] font-bold text-[#3f3027]">
            <div className="flex items-center -space-x-1" aria-hidden="true">
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#2b211c]/45"
                style={{ backgroundColor: mealProfile.main.specimenColors[1] }}
              />
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#2b211c]/45"
                style={{ backgroundColor: drinkTone.swatchHex }}
              />
              <span
                className="w-3.5 h-3.5 rounded-full border border-[#2b211c]/65"
                style={{ backgroundColor: mealProfile.specimenColors[1] }}
              />
            </div>
            <span>{drinkTone.label}</span>
          </div>
        </div>
      )}

      {/* Compact Variant Footer Readout */}
      {variant === 'compact' && (
        <div className="relative z-10 flex items-center justify-between gap-2 px-2.5 pb-2 pointer-events-none">
          <span className="px-2 py-0.5 rounded-lg bg-[#faf3e6]/92 border border-[#7c6556] text-[10px] font-mono font-bold text-[#2b211c] tabular-nums shadow-xs inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full border border-[#2b211c]/50 shrink-0"
              style={{ backgroundColor: mealProfile.specimenColors[1] }}
            />
            <span>{drinkTone.label} · Ø{caliberCm} cm</span>
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-[#faf3e6]/88 border border-[#b49e82] text-[10px] font-mono font-bold text-[#4a3912] shadow-xs">
            Drag · Tap
          </span>
        </div>
      )}

      {/* Bottom Inspect Panel */}
      {variant !== 'compact' && (
        <div
          className={`relative z-10 px-2.5 sm:px-3.5 pb-2.5 sm:pb-3 w-full mx-auto space-y-2 pointer-events-auto ${
            variant === 'fullscreen' ? 'max-w-xl' : 'max-w-full'
          }`}
        >
          <div className="rounded-2xl bg-[#faf3e6]/94 border border-[#b49e82] p-2.5 sm:p-3 shadow-[0_6px_18px_rgba(59,44,34,0.14)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#efe3cf] border border-[#b49e82] flex items-center justify-center shrink-0">
                  <MealComponentIcon itemId={activeCallout.mealItemId} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-[13px] font-display font-bold text-[#2b211c] leading-tight truncate">
                    {activeCallout.dishTitle}
                  </div>
                  <div className="text-[11px] font-mono text-[#355e4f] font-semibold leading-tight truncate">
                    {activeCallout.statSummary}
                  </div>
                </div>
              </div>

              {latestRecord?.goldenAscended && (
                <div className="hidden sm:flex items-center gap-1 text-[10.5px] font-mono font-bold text-[#4a3912] shrink-0">
                  <CrownGoldIcon className="w-3.5 h-3.5" />
                  <span>{latestRecord.lengthCm.toFixed(1)} cm</span>
                </div>
              )}
            </div>

            {/* Tone Formula Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#5c4a40] border-t border-[#d8c8b0] pt-1.5">
              <span className="truncate">
                Base: <strong className="text-[#2b211c]">{mealProfile.main.shortName}</strong>
                <span className="mx-1.5">+</span>
                Tone: <strong className="text-[#2b211c]">{mealProfile.drink.shortName}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 shrink-0 font-bold text-[#2b211c]">
                <span
                  className="inline-block w-14 h-2.5 rounded-sm border border-[#2b211c]/45"
                  style={{
                    background: `linear-gradient(90deg, ${mealProfile.specimenColors[0]} 0%, ${mealProfile.specimenColors[1]} 50%, ${mealProfile.specimenColors[2]} 100%)`
                  }}
                />
                <span>{drinkTone.label}</span>
              </span>
            </div>

            {/* Tappable Ingredient Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {calloutChips.map((chip) => {
                const isSel =
                  selectedKind === chip.kind || (chip.kind === 'oat' && selectedKind === 'flax');
                const isEquipped = mealProfile.side.id === chip.mealItemId;
                return (
                  <button
                    key={chip.kind}
                    type="button"
                    onClick={() => {
                      setSelectedKind(chip.kind);
                      setSelectedChunkId(null);
                      pokeRef.current = 0.72;
                      if (onSelectStarter && !isEquipped) {
                        onSelectStarter(chip.mealItemId);
                      }
                    }}
                    title={
                      onSelectStarter
                        ? isEquipped
                          ? `${chip.dishTitle} (Equipped)`
                          : `Tap to equip ${chip.dishTitle}`
                        : chip.dishTitle
                    }
                    className={`min-h-[44px] px-2.5 py-1 rounded-xl border text-[11px] font-display font-bold transition-[transform,opacity,background-color,border-color,filter] cursor-pointer flex items-center justify-center gap-1.5 truncate ${
                      isEquipped
                        ? 'bg-[#dfeee8] border-[#3d6b57] text-[#1a3328]'
                        : isSel
                        ? 'bg-[#f6e59d]/90 border-[#a88227] text-[#2b211c]'
                        : 'bg-[#fffaf0]/90 border-[#cbb8a0] text-[#5c4a40] hover:border-[#8c7665] hover:text-[#2b211c]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#2b211c]/35 shrink-0"
                      style={{ backgroundColor: chip.accentDot }}
                    />
                    <span className="truncate">{chip.chipLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {variant === 'fullscreen' && onEditLoadout && onStartPrecisionTrial && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onEditLoadout();
                }}
                className="plaque-btn min-h-[44px] px-3 rounded-xl font-display font-bold text-sm text-[#2b211c] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UtensilsCrossed className="w-4 h-4" />
                <span>Change Meal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onStartPrecisionTrial();
                }}
                className="plaque-btn-coral min-h-[44px] px-3 rounded-xl font-display font-bold text-sm text-[#231714] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Target className="w-4 h-4" />
                <span>Precision Trial</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
