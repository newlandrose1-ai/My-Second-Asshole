import React, { useEffect, useRef } from 'react';
import { GameMode, PlayerSkinId, PoopExpression, PoopQualityTier } from '../types/game';
import { sounds, triggerHaptic } from '../utils/audio';
import { getAssProfile, evaluateAssPhysicsFrame } from '../utils/assEngine';
import { getDrinkToneMeta } from '../utils/pooColor';

interface PoopLogCanvasProps {
  gameMode?: GameMode;
  playerSkinId?: PlayerSkinId;
  lengthCm: number;
  weightGrams: number;
  maxWaterDepthCm: number;
  precisionTargetCm?: number;
  girthScale?: number;
  tension: number; // 0 - 100
  dietId?: string;
  mealMainId?: string;
  mealDrinkId?: string;
  mealSideId?: string;
  specimenColors?: [string, string, string];
  qualityScore?: number; // 0 - 100
  qualityTier?: PoopQualityTier;
  isGoldenAscended?: boolean;
  isPushing: boolean;
  isFarting?: boolean;
  goldenToilet?: boolean; // NGX golden stops
  isSnipping: boolean;
  isQuickSnipping?: boolean;
  isSnapped: boolean;
  isInspecting?: boolean;
  inspectZoom?: number;
  showRuler?: boolean;
  measuredLengthCm?: number;
  isFlushing?: boolean;
  droppedEarly?: boolean;
  expression: PoopExpression;
  cleanCut: boolean;
  lastSmackTimestamp?: number;
  lastSmackSide?: 'left' | 'right';
  lastSmackBonus?: number;
  lastShartTimestamp?: number;
  onSmackBum?: (side: 'left' | 'right') => void;
  onPushStart?: () => void;
  onPushEnd?: () => void;
  onDropImpact?: () => void;
  onFlushClick?: () => void;
  onFlushComplete?: () => void;
}

interface VerletNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  radius: number;
}

interface FartParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  rotation: number;
  musicNote?: '♪' | '♫';
  isLaser?: boolean;
  laserColor?: string;
}

interface SplashDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  lineWidth: number;
}

interface ShartSprayParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  color: string;
  stroke: string;
}

interface SeatPoopSplatter {
  dx: number;
  dy: number;
  rx: number;
  ry: number;
  rot: number;
  color: string;
  highlight: string;
  stroke: string;
  target: 'seat' | 'bowlRim';
  dots: Array<{ ox: number; oy: number; r: number }>;
}

export const PoopLogCanvas: React.FC<PoopLogCanvasProps> = (props) => {
  const {
    gameMode = 'TOURNAMENT',
    lengthCm,
    weightGrams,
    maxWaterDepthCm,
    precisionTargetCm = 26,
    girthScale = 1.0,
    tension,
    dietId = 'balanced',
    mealMainId = 'oat_brioche',
    mealDrinkId = 'prune_fizz',
    mealSideId = 'corn_cup',
    specimenColors = ['#9a5b25', '#7c4316', '#431e07'],
    qualityScore = 50,
    qualityTier = 'smooth',
    isGoldenAscended = false,
    isPushing,
    isFarting = false,
    isSnipping,
    isQuickSnipping = false,
    isSnapped,
    isInspecting = false,
    inspectZoom = 1.35,
    showRuler = true,
    measuredLengthCm,
    isFlushing = false,
    droppedEarly = false,
    expression: _expression,
    cleanCut,
    lastSmackTimestamp = 0,
    lastSmackSide = 'right',
    lastSmackBonus = 0,
    lastShartTimestamp = 0,
    onSmackBum,
    onFlushClick
  } = props;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const backdropCacheRef = useRef<{
    canvas: HTMLCanvasElement;
    width: number;
    height: number;
    dpr: number;
  } | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Sync latest props to ref so RAF never resets every 50ms game tick!
  const propsRef = useRef<PoopLogCanvasProps>(props);
  propsRef.current = props;

  // Physics Verlet chain
  const nodesRef = useRef<VerletNode[]>([]);
  const isSeveredRef = useRef<boolean>(false);
  const hasImpactedRef = useRef<boolean>(false);
  const impactVelocityRef = useRef<number>(0);

  // Visual particles
  const fartParticlesRef = useRef<FartParticle[]>([]);
  const splashDropsRef = useRef<SplashDrop[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const sweatDropsRef = useRef<Array<{ x: number; y: number; vx: number; vy: number; life: number }>>([]);

  // Animation states & Inspection camera
  const screenShakeRef = useRef<number>(0);
  const fartPulseRef = useRef<number>(0);
  const audioVizStateRef = useRef<{
    strainSmooth: number;
    fartSmooth: number;
    prevStrainPeak: number;
    prevFartPeak: number;
    lastRingAt: number;
    bandsSmooth: Float32Array;
    bandPolarity: Float32Array;
    rings: Array<{ r: number; maxR: number; alpha: number; kind: 'strain' | 'fart' }>;
  }>({
    strainSmooth: 0,
    fartSmooth: 0,
    prevStrainPeak: 0,
    prevFartPeak: 0,
    lastRingAt: 0,
    bandsSmooth: new Float32Array(16),
    bandPolarity: new Float32Array(16),
    rings: []
  });
  const impactTextRef = useRef<{ text: string; alpha: number; y: number; color?: string } | null>(null);
  const flushAnimRef = useRef<number>(0);
  const inspectZoomAnimRef = useRef<number>(1.0);
  const inspectOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });

  // Smack Bum jiggle & handprint refs
  const slapTriggeredAtRef = useRef<number>(0);
  const slapSideRef = useRef<'left' | 'right'>('right');
  const slapHandprintAlphaRef = useRef<number>(0);
  const prevSmackTimestampRef = useRef<number>(0);
  const prevShartTimestampRef = useRef<number>(0);
  const shartSprayRef = useRef<ShartSprayParticle[]>([]);
  const seatPoopSplattersRef = useRef<SeatPoopSplatter[]>([]);
  const severedAtRef = useRef<number>(0);
  const canvasHoldPushRef = useRef<boolean>(false);
  const floatRef = useRef<FloatState>({ startedAt: 0, pose: [] });

  // Reset physics chain & inspection camera when round resets
  useEffect(() => {
    if (lengthCm <= 0.1 && !isSnipping && !isSnapped) {
      nodesRef.current = [];
      isSeveredRef.current = false;
      severedAtRef.current = 0;
      hasImpactedRef.current = false;
      floatRef.current = { startedAt: 0, pose: [] };
      impactVelocityRef.current = 0;
      flushAnimRef.current = 0;
      slapHandprintAlphaRef.current = 0;
      slapTriggeredAtRef.current = 0;
      shartSprayRef.current = [];
      seatPoopSplattersRef.current = [];
      inspectZoomAnimRef.current = 1.0;
      inspectOffsetRef.current = { x: 0, y: 0 };
    }
  }, [lengthCm, isSnipping, isSnapped]);

  // Reset pan when zooming back to 1.0x or leaving inspection
  useEffect(() => {
    if (!isInspecting || inspectZoom <= 1.05) {
      inspectOffsetRef.current = { x: 0, y: 0 };
    }
  }, [isInspecting, inspectZoom]);

  // Handle cut release
  useEffect(() => {
    if ((isSnipping || isSnapped || droppedEarly) && !isSeveredRef.current && nodesRef.current.length > 0) {
      isSeveredRef.current = true;
      severedAtRef.current = performance.now();
    }
  }, [isSnipping, isSnapped, droppedEarly]);

  // Handle flush trigger
  useEffect(() => {
    if (isFlushing) {
      flushAnimRef.current = 0.01;
    }
  }, [isFlushing]);

  // Handle Smack Bum jiggle, Verlet whip, & comic callout
  useEffect(() => {
    if (lastSmackTimestamp > 0 && lastSmackTimestamp !== prevSmackTimestampRef.current) {
      prevSmackTimestampRef.current = lastSmackTimestamp;
      slapTriggeredAtRef.current = performance.now();
      slapSideRef.current = lastSmackSide;
      slapHandprintAlphaRef.current = 1.0;
      screenShakeRef.current = Math.max(screenShakeRef.current, droppedEarly ? 14 : 9);

      // Jolt Verlet nodes so the hanging turd visibly whips & bounces!
      const dir = lastSmackSide === 'left' ? 1 : -1;
      for (let i = 1; i < nodesRef.current.length; i++) {
        const n = nodesRef.current[i];
        n.oldX -= dir * (1.5 + i * 0.35);
        if (droppedEarly) {
          n.oldY -= 2.4;
        }
      }

      const canvas = canvasRef.current;
      const h = canvas ? canvas.clientHeight / stallScale(canvas) : 360;
      const isRobot = propsRef.current.playerSkinId === 'br0d1e';
      const isBigPete = (propsRef.current.playerSkinId ?? 'big_pete') === 'big_pete';
      impactTextRef.current = {
        text: droppedEarly
          ? isRobot
            ? 'THUNK-DROPPED EARLY!'
            : 'SLAP-DROPPED EARLY!'
          : isRobot
          ? `THUNK! +${lastSmackBonus} PTS`
          : isBigPete
          ? `CRACK! +${lastSmackBonus} PTS`
          : `SMACK! +${lastSmackBonus} PTS`,
        alpha: 1.0,
        y: Math.min(160, h * 0.42),
        color: droppedEarly ? '#fb7185' : isRobot ? '#38bdf8' : isBigPete ? '#fb923c' : '#f472b6'
      };
    }
  }, [lastSmackTimestamp, lastSmackSide, lastSmackBonus, droppedEarly]);

  // Handle Random Shart on fart release: airborne spray + persistent toilet seat splatters
  useEffect(() => {
    if (lastShartTimestamp > 0 && lastShartTimestamp !== prevShartTimestampRef.current) {
      prevShartTimestampRef.current = lastShartTimestamp;
      screenShakeRef.current = Math.max(screenShakeRef.current, 7.5);

      const canvas = canvasRef.current;
      const cx = canvas ? canvas.clientWidth / stallScale(canvas) / 2 : 200;
      const h = canvas ? canvas.clientHeight / stallScale(canvas) : 360;
      const latest = propsRef.current;
      const [colHi, colMid, colDark] = latest.specimenColors ?? ['#9a5b25', '#7c4316', '#431e07'];
      const skinId = latest.playerSkinId ?? 'big_pete';

      impactTextRef.current = {
        text: 'SHART!',
        alpha: 1.0,
        y: Math.min(148, h * 0.36),
        color: '#f59e0b'
      };

      // Airborne wet poop spit droplets spraying out beneath the cheeks
      for (let i = 0; i < 15; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        shartSprayRef.current.push({
          x: cx + (Math.random() - 0.5) * 18,
          y: 88 + Math.random() * 8,
          vx: dir * (2.6 + Math.random() * 5.2),
          vy: -1.8 + Math.random() * 4.2,
          radius: 2.2 + Math.random() * 3.4,
          alpha: 0.96,
          color: i % 3 === 0 ? colHi : colMid,
          stroke: '#1b0d06'
        });
      }

      // Spit out 3-4 small sculpted poop splatters onto visible toilet seat surfaces
      const splatCount = 3 + (Math.random() < 0.45 ? 1 : 0);
      for (let s = 0; s < splatCount; s++) {
        const side = skinId === 'jen_and_jan' ? (Math.random() < 0.72 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
        const useUpperShoulder = skinId === 'fat_jackson' || skinId === 'tina_mae' || Math.random() < 0.32;
        const useBowlRim =
          (skinId === 'fat_jackson' && Math.random() < 0.55) ||
          (skinId === 'tina_mae' && Math.random() < 0.3) ||
          (skinId === 'jen_and_jan' && side === 1);

        let dx = side * (86 + Math.random() * 28);
        let dy = -16 + Math.random() * 25;
        let target: 'seat' | 'bowlRim' = 'seat';

        if (useBowlRim) {
          target = 'bowlRim';
          dx = side * (96 + Math.random() * 48);
          dy = 52 + Math.random() * 20;
        } else if (useUpperShoulder) {
          dx = side * ((skinId === 'fat_jackson' ? 102 : 90) + Math.random() * 18);
          dy = -37 + Math.random() * 12;
        }

        const dots = Array.from({ length: 3 }, () => ({
          ox: (Math.random() - 0.5) * 14,
          oy: (Math.random() - 0.5) * 9,
          r: 1.4 + Math.random() * 2.1
        }));

        seatPoopSplattersRef.current.push({
          dx,
          dy,
          rx: 4.5 + Math.random() * 4.5,
          ry: 3.0 + Math.random() * 2.8,
          rot: (Math.random() - 0.5) * 1.4,
          color: Math.random() < 0.45 ? colMid : colDark,
          highlight: colHi,
          stroke: '#1b0d06',
          target,
          dots
        });
      }

      if (seatPoopSplattersRef.current.length > 26) {
        seatPoopSplattersRef.current.splice(0, seatPoopSplattersRef.current.length - 26);
      }
    }
  }, [lastShartTimestamp]);

  // Fart particles & sustained Web Audio boost generator
  useEffect(() => {
    if (!isFarting) return;

    const emitFartBurst = (volumeScale: number) => {
      if (document.hidden) return;
      const skinId = propsRef.current.playerSkinId ?? 'big_pete';
      sounds.playFartBoost(volumeScale, skinId);
      const canvas = canvasRef.current;
      const cx = canvas ? canvas.clientWidth / stallScale(canvas) / 2 : 200;
      const count = volumeScale >= 0.9 ? 14 : 9;
      for (let i = 0; i < count; i++) {
        const isLaser = skinId === 'guy_manson' && i % 2 === 0;
        const spreadVx = isLaser ? (Math.random() - 0.5) * 9 : (Math.random() - 0.5) * 5;
        const speedVy = isLaser ? 6 + Math.random() * 9 : 2 + Math.random() * 7;
        fartParticlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 28,
          y: 78 + Math.random() * 8,
          vx: spreadVx,
          vy: speedVy,
          radius: isLaser ? 12 + Math.random() * 10 : 8 + Math.random() * 12,
          alpha: isLaser ? 1.0 : 0.9,
          rotation: isLaser ? Math.atan2(speedVy, spreadVx) : Math.random() * Math.PI * 2,
          musicNote: skinId === 'bubba_joe' && i % 2 === 0 ? (i % 4 === 0 ? '♫' : '♪') : undefined,
          isLaser,
          laserColor: isLaser ? (i % 4 === 0 ? '#67e8f9' : '#a3e635') : undefined
        });
      }
      fartPulseRef.current = 1.0;
    };

    emitFartBurst(1.0);
    const interval = window.setInterval(() => {
      emitFartBurst(0.72);
    }, 420);

    return () => {
      window.clearInterval(interval);
    };
  }, [isFarting]);

  // Single-mount high-FPS animation loop driven by propsRef + delta-time + cached backdrop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let running = true;
    let lastTime = performance.now();

    // Stop drawing while the tab is hidden or the canvas is scrolled away
    let frameQueued = false;
    let onScreen = true;
    let pausedAt: number | null = null;
    const canDraw = () => running && onScreen && !document.hidden;
    const queueFrame = () => {
      if (!frameQueued && canDraw()) {
        frameQueued = true;
        animFrameRef.current = requestAnimationFrame(render);
      }
    };
    const pause = () => {
      if (pausedAt === null) pausedAt = performance.now();
      if (frameQueued && animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      frameQueued = false;
    };
    const resume = () => {
      if (pausedAt !== null && canDraw()) {
        pausedAt = null;
        lastTime = performance.now();
        audioVizStateRef.current.lastRingAt = lastTime;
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

    const render = (now: number) => {
      frameQueued = false;
      if (!canDraw()) {
        if (pausedAt === null) pausedAt = performance.now();
        return;
      }
      const dtSec = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const dtScale = dtSec * 60;

      const p = propsRef.current;
      // On short screens the whole stall is drawn smaller, so the drop to the water stays readable
      const scale = stallScale(canvas);
      const dpr = Math.min(window.devicePixelRatio || 1, 2) * scale;
      const width = canvas.clientWidth / scale;
      const height = canvas.clientHeight / scale;
      if (width === 0 || height === 0) {
        queueFrame();
        return;
      }

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      // Regenerate offscreen static backdrop only when dimensions or DPR change
      const cached = backdropCacheRef.current;
      if (!cached || cached.width !== width || cached.height !== height || cached.dpr !== dpr) {
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.round(width * dpr);
        offscreen.height = Math.round(height * dpr);
        const octx = offscreen.getContext('2d');
        if (octx) {
          octx.scale(dpr, dpr);
          drawRestroomBackdrop(octx, width, height);
        }
        backdropCacheRef.current = { canvas: offscreen, width, height, dpr };
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const centerX = width / 2;
      const startY = 88;
      const waterY = height - 66;

      // Smooth inspection camera zoom toward porcelain bowl & specimen
      const targetCamZoom = p.isInspecting && !p.isFlushing ? (p.inspectZoom ?? 1.32) : 1.0;
      inspectZoomAnimRef.current += (targetCamZoom - inspectZoomAnimRef.current) * Math.min(1, 0.14 * dtScale);
      const camZoom = inspectZoomAnimRef.current;

      if (camZoom > 1.005) {
        const focusY = waterY - 26;
        ctx.translate(centerX + inspectOffsetRef.current.x, focusY + inspectOffsetRef.current.y);
        ctx.scale(camZoom, camZoom);
        ctx.translate(-centerX, -focusY);
      }

      // Decay handprint slap mark slowly
      if (slapHandprintAlphaRef.current > 0.005) {
        slapHandprintAlphaRef.current *= Math.pow(0.988, dtScale);
      } else {
        slapHandprintAlphaRef.current = 0;
      }

      // Screen shake translation
      if (screenShakeRef.current > 0.05) {
        const sx = (Math.random() - 0.5) * screenShakeRef.current * 1.4;
        const sy = (Math.random() - 0.5) * screenShakeRef.current * 1.4;
        ctx.translate(sx, sy);
        screenShakeRef.current *= Math.pow(0.86, dtScale);
      }

      // 0. Blit Cached Gritty Tungsten-Lit Stall Backdrop (1 drawImage call!)
      if (backdropCacheRef.current) {
        ctx.drawImage(backdropCacheRef.current.canvas, 0, 0, width, height);
      }

      // 0b. Subtle Web Audio API Background Visualizer reacting to Straining & Farting intensity
      const audioSnap = sounds.getVisualizerSnapshot();
      const viz = audioVizStateRef.current;
      const strainAttack = audioSnap.strainIntensity > viz.strainSmooth ? 0.38 : 0.08;
      const fartAttack = audioSnap.fartIntensity > viz.fartSmooth ? 0.42 : 0.075;
      viz.strainSmooth += (audioSnap.strainIntensity - viz.strainSmooth) * Math.min(1, strainAttack * dtScale);
      viz.fartSmooth += (audioSnap.fartIntensity - viz.fartSmooth) * Math.min(1, fartAttack * dtScale);

      for (let i = 0; i < 16; i++) {
        const sBand = audioSnap.strainBands[i];
        const fBand = audioSnap.fartBands[i];
        const targetMag = Math.min(1, Math.max(sBand, fBand));
        const rate = targetMag > viz.bandsSmooth[i] ? 0.4 : 0.09;
        viz.bandsSmooth[i] += (targetMag - viz.bandsSmooth[i]) * Math.min(1, rate * dtScale);

        const total = sBand + fBand;
        if (total > 0.02) {
          const targetPol = (sBand - fBand) / total; // +1 = strain warm amber, -1 = fart lime
          viz.bandPolarity[i] += (targetPol - viz.bandPolarity[i]) * Math.min(1, 0.28 * dtScale);
        }
      }

      if (now - viz.lastRingAt > 180) {
        const strainSpike = audioSnap.strainIntensity - viz.prevStrainPeak > 0.16 && audioSnap.strainIntensity > 0.24;
        const fartSpike = audioSnap.fartIntensity - viz.prevFartPeak > 0.18 && audioSnap.fartIntensity > 0.25;
        if (fartSpike && viz.rings.length < 6) {
          viz.rings.push({
            r: 28,
            maxR: Math.min(width, height) * 0.56,
            alpha: 0.14 * Math.min(1, 0.5 + audioSnap.fartIntensity * 0.7),
            kind: 'fart'
          });
          viz.lastRingAt = now;
        } else if (strainSpike && viz.rings.length < 6) {
          viz.rings.push({
            r: 24,
            maxR: Math.min(width, height) * 0.48,
            alpha: 0.12 * Math.min(1, 0.5 + audioSnap.strainIntensity * 0.7),
            kind: 'strain'
          });
          viz.lastRingAt = now;
        }
      }
      viz.prevStrainPeak = viz.prevStrainPeak * 0.85 + audioSnap.strainIntensity * 0.15;
      viz.prevFartPeak = viz.prevFartPeak * 0.85 + audioSnap.fartIntensity * 0.15;

      if (viz.strainSmooth > 0.005 || viz.fartSmooth > 0.005 || viz.rings.length > 0) {
        drawBackgroundAudioVisualizer(ctx, width, height, viz, dtScale);
      }

      // 1. Draw Comic-Inked 3D Porcelain Toilet Bowl & Swirling Water
      drawPorcelainBowl(
        ctx,
        width,
        height,
        waterY,
        ripplesRef.current,
        flushAnimRef,
        dtScale,
        Boolean(p.goldenToilet)
      );

      // 1a-rim. Draw any shart poop splatters that landed on the lower porcelain bowl rim
      drawSeatPoopSplatters(ctx, centerX, height - 62, seatPoopSplattersRef.current, 'bowlRim');

      // 1a. Dynamic shadow cast onto bowl water/ceramic from hanging specimen
      if (nodesRef.current.length >= 2 && !p.isFlushing) {
        const tip = nodesRef.current[nodesRef.current.length - 1];
        const distRatio = Math.max(0, Math.min(1, (tip.y - startY) / Math.max(1, waterY - startY)));
        ctx.save();
        ctx.fillStyle = `rgba(12, 10, 9, ${0.14 + distRatio * 0.22})`;
        ctx.beginPath();
        if (floatRef.current.startedAt > 0) {
          const xs = nodesRef.current.map((n) => n.x);
          const left = Math.min(...xs);
          const right = Math.max(...xs);
          ctx.ellipse((left + right) / 2 + 4, waterY + 12, (right - left) / 2 + 14, 14, 0, 0, Math.PI * 2);
        } else {
          ctx.ellipse(tip.x + 4, waterY + 2, 16 + distRatio * 10, 6 + distRatio * 4, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }

      // 1b. Draw Precision Sniper Judge Target Sightline when in Precision Mode
      if (p.gameMode === 'PRECISION_SNIP' && !p.isFlushing) {
        drawPrecisionTargetLine(
          ctx,
          width,
          centerX,
          startY,
          waterY,
          p.maxWaterDepthCm,
          p.precisionTargetCm ?? 26,
          p.lengthCm
        );
      }

      // 2. Multi-Segment Soft-Body Physics Simulation (with vortex suction + dt normalization)
      updatePoopPhysics(
        nodesRef.current,
        p.lengthCm,
        p.maxWaterDepthCm,
        p.girthScale ?? 1.0,
        centerX,
        startY,
        waterY,
        isSeveredRef.current,
        p.isPushing,
        Boolean(p.isFarting),
        p.tension,
        p.weightGrams,
        hasImpactedRef,
        screenShakeRef,
        splashDropsRef,
        ripplesRef,
        impactTextRef,
        Boolean(p.isQuickSnipping),
        Boolean(p.isFlushing),
        flushAnimRef,
        dtScale,
        p.onDropImpact,
        p.onFlushComplete,
        p.playerSkinId ?? 'big_pete',
        floatRef.current
      );

      // 3. Draw Poop Soft-Body Mesh with 3-Part Meal Variant Textures & High-Contrast 3D Volume
      if (nodesRef.current.length >= 2) {
        drawPoopSoftBody(
          ctx,
          nodesRef.current,
          p.tension,
          p.isPushing,
          p.isSnapped,
          isSeveredRef.current,
          p.dietId ?? 'balanced',
          p.mealMainId ?? 'oat_brioche',
          p.mealDrinkId ?? 'prune_fizz',
          p.mealSideId ?? 'corn_cup',
          p.specimenColors ?? ['#9a5b25', '#7c4316', '#431e07'],
          p.qualityScore ?? 50,
          Boolean(p.isGoldenAscended)
        );
      }

      // 3b. Specimen Inspection Steel Caliper & Live Length Ruler Overlay
      if (p.isInspecting && !p.isFlushing && (p.showRuler ?? true) && nodesRef.current.length >= 2) {
        drawInspectionCaliperOverlay(
          ctx,
          nodesRef.current,
          p.measuredLengthCm ?? p.lengthCm,
          p.gameMode === 'PRECISION_SNIP' ? p.precisionTargetCm : undefined,
          Boolean(p.isSnapped),
          Boolean(p.isGoldenAscended)
        );
      }

      // 4. Draw Fart Smoke Puffs
      drawFartPuffs(ctx, fartParticlesRef.current, dtScale);

      // 5. Draw Water Splashes & Droplets
      drawSplashDrops(ctx, splashDropsRef.current, dtScale);

      // 6. Draw Sweat Drops when straining
      if (p.tension > 40 && (p.isPushing || p.tension > 72) && Math.random() < (p.tension > 75 ? 0.55 : 0.32)) {
        sweatDropsRef.current.push({
          x: centerX + (Math.random() - 0.5) * 64,
          y: startY - 12 + Math.random() * 14,
          vx: (Math.random() - 0.5) * 4.2,
          vy: -Math.random() * 2.5 - 1,
          life: 1.0
        });
      }
      drawSweatDrops(ctx, sweatDropsRef.current, dtScale);

      // 7. Draw Sculpted Cartoon Butt, Tank Hinges, Porcelain Seat, Seat Shart Splatters & Slap Effects
      drawAsscheeksAndPorcelainSeat(
        ctx,
        centerX,
        startY,
        p.isPushing,
        Boolean(p.isFarting),
        p.tension,
        isSeveredRef.current,
        Boolean(p.isFlushing),
        flushAnimRef,
        slapTriggeredAtRef.current,
        slapSideRef.current,
        slapHandprintAlphaRef.current,
        p.playerSkinId ?? 'big_pete',
        p.lengthCm,
        severedAtRef.current,
        p.mealDrinkId ?? 'prune_fizz',
        seatPoopSplattersRef.current,
        Boolean(p.goldenToilet)
      );

      // 7b. Draw Airborne Shart Spray Droplets shooting outward onto the toilet seat
      drawShartSpray(ctx, shartSprayRef.current, dtScale);

      // 8. Snip Scissor Blades Flash (only on intentional snip, not accidental slap drop)
      if (p.isSnipping && !p.droppedEarly && !p.isInspecting) {
        drawScissorSnipFlash(ctx, centerX, startY + 6, Boolean(p.isQuickSnipping));
      }

      // 9. Impact / Slap Score Floating Callout
      if (impactTextRef.current && impactTextRef.current.alpha > 0.02) {
        ctx.save();
        ctx.font = '800 18px Outfit, sans-serif';
        ctx.textAlign = 'center';
        const fillHex = impactTextRef.current.color || '#f59e0b';
        ctx.globalAlpha = Math.max(0, Math.min(1, impactTextRef.current.alpha));
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 4.5;
        ctx.lineJoin = 'round';
        ctx.strokeText(impactTextRef.current.text, centerX, impactTextRef.current.y);
        ctx.fillStyle = fillHex;
        ctx.fillText(impactTextRef.current.text, centerX, impactTextRef.current.y);
        impactTextRef.current.y -= 0.75 * dtScale;
        impactTextRef.current.alpha -= 0.02 * dtScale;
        ctx.restore();
      }

      ctx.restore();
      queueFrame();
    };

    queueFrame();

    return () => {
      running = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      observer?.disconnect();
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const isSeveredAwaitingFlush = (isSnipping || isSnapped || droppedEarly) && !isFlushing;
  const canSmackCanvas = !isSeveredAwaitingFlush && !isFlushing && lengthCm >= 3 && Boolean(onSmackBum);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isInspecting && !isFlushing) {
      dragStateRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: inspectOffsetRef.current.x,
        origY: inspectOffsetRef.current.y,
        moved: false
      };
      return;
    }

    if (!isSeveredAwaitingFlush && !isFlushing && !isSnapped && canvasRef.current && props.onPushStart) {
      const rect = canvasRef.current.getBoundingClientRect();
      const clickY = (e.clientY - rect.top) / stallScale(canvasRef.current);
      // Lower bowl area acts as tap-and-hold to push; upper cheeks (y <= 155) remain slap target!
      if (clickY > 155) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore if unsupported
        }
        canvasHoldPushRef.current = true;
        props.onPushStart();
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active || !isInspecting) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragStateRef.current.moved = true;
    }
    inspectOffsetRef.current = {
      x: Math.max(-110, Math.min(110, dragStateRef.current.origX + dx)),
      y: Math.max(-90, Math.min(90, dragStateRef.current.origY + dy))
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragStateRef.current.active = false;
    if (canvasHoldPushRef.current) {
      canvasHoldPushRef.current = false;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      props.onPushEnd?.();
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }

    if (isInspecting && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = (e.clientY - rect.top) / stallScale(canvasRef.current);
      // Clicking top-left flush handle flushes immediately
      if (clickX < rect.width * 0.35 && clickY < 105 && onFlushClick) {
        onFlushClick();
        return;
      }
      // Poking the specimen in the bowl bounces it playfully with ripples!
      for (let i = 0; i < nodesRef.current.length; i++) {
        nodesRef.current[i].oldX -= (Math.random() - 0.5) * 4.5;
        // Pushed under, then it bobs back up
        nodesRef.current[i].oldY -= 5;
      }
      const tip = nodesRef.current[nodesRef.current.length - 1];
      if (tip) {
        ripplesRef.current.push({
          x: tip.x,
          y: rect.height / stallScale(canvasRef.current) - 66,
          r: 6,
          maxR: 95,
          alpha: 0.85,
          lineWidth: 3
        });
      }
      sounds.playPlop(0.45, propsRef.current.playerSkinId ?? 'big_pete');
      return;
    }

    if (isSeveredAwaitingFlush && onFlushClick) {
      onFlushClick();
      return;
    }

    if (canSmackCanvas && onSmackBum && canvasRef.current) {
      const rect = canvasRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = (e.clientY - rect.top) / stallScale(canvasRef.current);
      // Clicking the upper butt area (or anywhere near the cheeks) slaps that side!
      if (clickY <= 155) {
        const side: 'left' | 'right' = clickX < rect.width / 2 ? 'left' : 'right';
        onSmackBum(side);
      }
    }
  };

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden bg-[#d8e8e0] shadow-inner border-2 border-[#5a463a]">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        onClick={handleCanvasClick}
        className={`w-full h-full block touch-none select-none ${
          isInspecting
            ? 'cursor-grab active:cursor-grabbing'
            : isSeveredAwaitingFlush || canSmackCanvas
            ? 'cursor-pointer'
            : ''
        }`}
        style={{ touchAction: 'none' }}
      />
    </div>
  );
};

// ==========================================
// VERLET PHYSICS ENGINE FOR ORGANIC POOP LOG
// ==========================================

interface FloatState {
  startedAt: number;
  pose: Array<{ x: number; y: number }>;
}

// Below this height the stall is drawn to scale instead of squashed
const MIN_STALL_HEIGHT = 305;
const stallScale = (canvas: HTMLCanvasElement) => Math.min(1, canvas.clientHeight / MIN_STALL_HEIGHT) || 1;

// Where each part of the log rests, measured from the middle of the pond.
// Longer logs curl into a deeper S so they still fit between the porcelain.
function buildFloatPose(count: number, segmentDist: number, facing: number) {
  const pondSpan = 190;
  const layOut = (bend: number) => {
    const pts = [{ x: 0, y: 0 }];
    for (let i = 1; i < count; i++) {
      const u = (i - 0.5) / Math.max(1, count - 1);
      const heading = 0.14 + bend * Math.cos(u * Math.PI * 2);
      const prev = pts[i - 1];
      pts.push({ x: prev.x + Math.cos(heading) * segmentDist, y: prev.y + Math.sin(heading) * segmentDist });
    }
    return pts;
  };
  let bend = 0.3;
  let pts = layOut(bend);
  while (pts[count - 1].x > pondSpan && bend < 1.5) {
    bend += 0.05;
    pts = layOut(bend);
  }
  const midX = pts.reduce((sum, pt) => sum + pt.x, 0) / count;
  const midY = pts.reduce((sum, pt) => sum + pt.y, 0) / count;
  return pts.map((pt) => ({ x: (pt.x - midX) * facing, y: pt.y - midY }));
}

function updatePoopPhysics(
  nodes: VerletNode[],
  lengthCm: number,
  maxWaterDepthCm: number,
  girthScale: number,
  centerX: number,
  startY: number,
  waterY: number,
  isSevered: boolean,
  isPushing: boolean,
  isFarting: boolean,
  tension: number,
  weightGrams: number,
  hasImpactedRef: React.MutableRefObject<boolean>,
  screenShakeRef: React.MutableRefObject<number>,
  splashDropsRef: React.MutableRefObject<SplashDrop[]>,
  ripplesRef: React.MutableRefObject<Ripple[]>,
  impactTextRef: React.MutableRefObject<{ text: string; alpha: number; y: number; color?: string } | null>,
  isQuickSnipping: boolean,
  isFlushing: boolean,
  flushAnimRef: React.MutableRefObject<number>,
  dtScale: number,
  onDropImpact?: () => void,
  onFlushComplete?: () => void,
  playerSkinId: PlayerSkinId = 'big_pete',
  float: FloatState = { startedAt: 0, pose: [] }
) {
  // If actively flushing down the toilet, apply swirling whirlpool vortex suction!
  if (isFlushing && flushAnimRef.current > 0) {
    flushAnimRef.current += 0.016 * dtScale;
    const progress = Math.min(1.0, flushAnimRef.current);
    const drainX = centerX;
    const drainY = waterY + 6;

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const dx = n.x - drainX;
      const dy = n.y - drainY;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;

      const currentAngle = Math.atan2(dy, dx);
      const spinSpeed = (4.0 + (1 - Math.min(1, dist / 120)) * 6.0) * (1 + progress * 2.2);
      const newAngle = currentAngle + spinSpeed * 0.04 * dtScale;

      const pullSpeed = (3.2 + progress * 10.0) * dtScale;
      const newDist = Math.max(0, dist - pullSpeed);

      n.x = drainX + Math.cos(newAngle) * newDist;
      n.y = drainY + Math.sin(newAngle) * (newDist * 0.42) + pullSpeed * 0.35;

      n.radius = Math.max(0.2, n.radius * Math.pow(0.965, dtScale));
      n.oldX = n.x;
      n.oldY = n.y;
    }

    screenShakeRef.current = Math.max(screenShakeRef.current, Math.sin(progress * Math.PI) * 4.5);

    if (progress >= 1.0) {
      nodes.length = 0;
      if (onFlushComplete) {
        onFlushComplete();
      }
    }
    return;
  }

  const availableHeight = waterY - startY;
  const targetTotalPx = Math.max(12, (lengthCm / maxWaterDepthCm) * availableHeight);

  const segmentDist = 14;
  const targetNodeCount = Math.max(2, Math.floor(targetTotalPx / segmentDist) + 1);

  while (nodes.length < targetNodeCount && !isSevered) {
    const i = nodes.length;
    const progress = i / targetNodeCount;
    const r = Math.max(12.5, 21 - progress * 8) * girthScale;
    const prevY = nodes.length > 0 ? nodes[nodes.length - 1].y : startY;
    nodes.push({
      x: centerX,
      y: prevY + segmentDist,
      oldX: centerX,
      oldY: prevY + segmentDist,
      radius: r
    });
  }

  if (nodes.length === 0) return;

  // Once cut and in the water, the log dips, then bobs up and settles on the surface
  const nowMs = performance.now();
  const floating = isSevered && hasImpactedRef.current;
  if (floating && float.pose.length !== nodes.length) {
    float.startedAt = nowMs;
    float.pose = buildFloatPose(nodes.length, segmentDist, nodes[0].x <= nodes[nodes.length - 1].x ? 1 : -1);
  }
  const lift = floating ? Math.max(0, Math.min(1, (nowMs - float.startedAt - 180) / 700)) : 0;
  const bob = reducedMotion() ? 0 : Math.sin(nowMs * 0.0019) * 2.4;
  const roll = reducedMotion() ? 0 : Math.sin(nowMs * 0.0013) * 0.035;

  const gravity = (isSevered ? 0.95 * (1 - lift) : 0.35) * dtScale;
  const damping = Math.pow(0.96, dtScale);
  const fartPush = (isFarting ? 2.5 : 0) * dtScale;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];

    if (i === 0 && !isSevered) {
      n.x = centerX;
      n.y = startY;
      n.oldX = centerX;
      n.oldY = startY;
      continue;
    }

    const baseVx = (n.x - n.oldX) * damping;
    let vy = (n.y - n.oldY) * damping + gravity + fartPush;

    let vx = baseVx;
    if (lift > 0) {
      const pose = float.pose[i];
      const drag = Math.pow(1 - 0.16 * lift, dtScale);
      vx = vx * drag + (centerX + pose.x - pose.y * roll - n.x) * 0.035 * lift * dtScale;
      vy = vy * drag + (waterY - 9 + bob + pose.y + pose.x * roll - n.y) * 0.035 * lift * dtScale;
    } else if (n.y > waterY) {
      vy *= Math.pow(0.55, dtScale);
      vy -= 0.12 * dtScale;
    }

    if (isPushing && !isSevered) {
      const wobble = Math.sin(Date.now() * 0.02 + i * 0.6) * (tension * 0.02) * dtScale;
      n.x += wobble;
    }

    n.oldX = n.x;
    n.oldY = n.y;
    n.x += vx;
    n.y += vy;
  }

  const iterations = 5;
  for (let iter = 0; iter < iterations; iter++) {
    if (!isSevered) {
      nodes[0].x = centerX;
      nodes[0].y = startY;
    }

    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const diff = (dist - segmentDist) / dist;

      const pA = i === 0 && !isSevered ? 0 : 0.5;
      const pB = 1 - pA;

      a.x += dx * diff * pA;
      a.y += dy * diff * pA;
      b.x -= dx * diff * pB;
      b.y -= dy * diff * pB;
    }

    for (let i = 1; i < nodes.length - 1; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      const next = nodes[i + 1];

      const midX = (prev.x + next.x) * 0.5;
      const midY = (prev.y + next.y) * 0.5;

      curr.x += (midX - curr.x) * 0.08;
      curr.y += (midY - curr.y) * 0.08;
    }
  }

  const tip = nodes[nodes.length - 1];
  if (tip.y >= waterY && !hasImpactedRef.current) {
    hasImpactedRef.current = true;

    const thunkIntensity = Math.min(24, 7 + weightGrams / 32);
    screenShakeRef.current = thunkIntensity;

    sounds.playHeavyThunk(Math.max(0.8, weightGrams / 240), playerSkinId);
    triggerHaptic([Math.round(Math.min(120, 30 + weightGrams / 4))]); // heavier log, longer thud

    if (onDropImpact) onDropImpact();

    const splashCount = Math.min(50, 20 + Math.floor(weightGrams / 20));
    for (let i = 0; i < splashCount; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const speed = 4 + Math.random() * 9 + weightGrams / 70;
      splashDropsRef.current.push({
        x: tip.x + (Math.random() - 0.5) * 35,
        y: waterY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 4,
        alpha: 1.0
      });
    }

    ripplesRef.current.push({
      x: tip.x,
      y: waterY,
      r: 8,
      maxR: 150,
      alpha: 1.0,
      lineWidth: 4.5
    });
    ripplesRef.current.push({
      x: tip.x,
      y: waterY,
      r: 4,
      maxR: 90,
      alpha: 0.8,
      lineWidth: 2.5
    });

    impactTextRef.current = {
      text: isQuickSnipping ? 'QUICK-SNIP THUNK!' : 'HEAVY THUNK!',
      alpha: 1.0,
      y: waterY - 32,
      color: '#f59e0b'
    };
  }
}

// ==========================================
// RENDERING ROUTINES
// ==========================================

// Cached 64x64 soft-pixel Bayer micro-dither grain pattern for authentic painterly grit
let cachedSoftPixelGrainCanvas: HTMLCanvasElement | null = null;
function getSoftPixelGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!cachedSoftPixelGrainCanvas && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d');
    if (g) {
      const img = g.createImageData(64, 64);
      const d = img.data;
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = (y * 64 + x) * 4;
          const bayer = ((x & 1) ^ (y & 1)) === 0 ? 1 : -1;
          const seed = Math.sin((y * 64 + x) * 12.9898) * 43758.5453;
          const n = seed - Math.floor(seed);
          const bright = bayer > 0 ? 235 : 18;
          d[i] = bright;
          d[i + 1] = bright - 8;
          d[i + 2] = bright - 16;
          d[i + 3] = Math.round(8 + n * 12);
        }
      }
      g.putImageData(img, 0, 0);
    }
    cachedSoftPixelGrainCanvas = c;
  }
  return cachedSoftPixelGrainCanvas ? ctx.createPattern(cachedSoftPixelGrainCanvas, 'repeat') : null;
}

// Soft Pastel Grimy Shopping Mall Stall Tile & Pipe Interior
function drawRestroomBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const wallBottom = height - 48;
  const cx = width / 2;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, wallBottom);
  bgGrad.addColorStop(0, '#e3f0ea');
  bgGrad.addColorStop(0.55, '#d2e6dd');
  bgGrad.addColorStop(1, '#c3dad0');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, wallBottom);

  // Dusty mint & warm cream ceramic tiles with light grime patina & top bevel highlights
  const tileW = 46;
  const tileH = 22;

  ctx.save();
  for (let row = 0, y = 0; y < wallBottom; row++, y += tileH) {
    const offset = (row % 2) * (tileW / 2);
    for (let col = -1, x = offset - tileW; x < width; col++, x += tileW) {
      const hash = Math.abs(Math.sin(row * 17.3 + col * 31.7));
      if (hash > 0.78) {
        ctx.fillStyle = 'rgba(246, 229, 157, 0.25)';
        ctx.fillRect(x + 1, y + 1, tileW - 2, tileH - 2);
      } else if (hash < 0.18) {
        ctx.fillStyle = 'rgba(246, 197, 175, 0.18)';
        ctx.fillRect(x + 1, y + 1, tileW - 2, tileH - 2);
      } else if (hash > 0.45 && hash < 0.52) {
        ctx.fillStyle = 'rgba(250, 243, 230, 0.28)';
        ctx.fillRect(x + 1, y + 1, tileW - 2, tileH - 2);
      }
      ctx.fillStyle = 'rgba(255, 252, 245, 0.36)';
      ctx.fillRect(x + 2, y + 1, tileW - 4, 1.5);
    }
  }

  // Soft muted ink grout lines
  ctx.strokeStyle = 'rgba(72, 92, 84, 0.28)';
  ctx.lineWidth = 1.2;
  for (let row = 0, y = 0; y < wallBottom; row++, y += tileH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();

    const offset = (row % 2) * (tileW / 2);
    for (let x = offset; x < width; x += tileW) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, Math.min(wallBottom, y + tileH));
      ctx.stroke();
    }
  }

  // Faint tea/water stain streaks & corner grime patina
  const topLeftStain = ctx.createRadialGradient(42, 74, 4, 42, 74, 95);
  topLeftStain.addColorStop(0, 'rgba(156, 122, 82, 0.16)');
  topLeftStain.addColorStop(1, 'rgba(156, 122, 82, 0)');
  ctx.fillStyle = topLeftStain;
  ctx.fillRect(0, 0, width, wallBottom);

  const botRightStain = ctx.createRadialGradient(width - 48, wallBottom - 56, 4, width - 48, wallBottom - 56, 105);
  botRightStain.addColorStop(0, 'rgba(148, 114, 78, 0.17)');
  botRightStain.addColorStop(1, 'rgba(148, 114, 78, 0)');
  ctx.fillStyle = botRightStain;
  ctx.fillRect(0, 0, width, wallBottom);

  // Brushed cream/brass plumbing pipes & soft coral shutoff valve framing the stall
  const drawPipe = (px: number, withValve: boolean) => {
    const pipeGrad = ctx.createLinearGradient(px, 0, px + 14, 0);
    pipeGrad.addColorStop(0, '#9c8c7b');
    pipeGrad.addColorStop(0.38, '#f4ead8');
    pipeGrad.addColorStop(1, '#857463');
    ctx.fillStyle = pipeGrad;
    ctx.strokeStyle = '#4a3b31';
    ctx.lineWidth = 1.6;
    ctx.fillRect(px, 0, 14, wallBottom);
    ctx.strokeRect(px, 0, 14, wallBottom);

    // Faint rust/water drip underneath pipe brackets
    ctx.fillStyle = 'rgba(164, 118, 72, 0.18)';
    ctx.fillRect(px + 2, 72, 4, 24);
    ctx.fillRect(px + 8, wallBottom - 62, 4, 28);

    ctx.fillStyle = '#d4b47e';
    ctx.fillRect(px - 3, 64, 20, 8);
    ctx.strokeRect(px - 3, 64, 20, 8);
    ctx.fillRect(px - 3, wallBottom - 70, 20, 8);
    ctx.strokeRect(px - 3, wallBottom - 70, 20, 8);

    if (withValve) {
      const vx = px + 7;
      const vy = Math.min(wallBottom - 108, 136);
      ctx.strokeStyle = '#452923';
      ctx.fillStyle = '#e97767';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(vx, vy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6e59d';
      ctx.beginPath();
      ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };
  if (width > 280) {
    drawPipe(18, true);
    drawPipe(width - 32, false);
  }

  // Warm cream wainscot trim & soft pastel grime floor
  ctx.fillStyle = '#eadbc4';
  ctx.fillRect(0, wallBottom - 7, width, 7);
  ctx.strokeStyle = '#5a463a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, wallBottom - 7);
  ctx.lineTo(width, wallBottom - 7);
  ctx.stroke();

  const floorGrad = ctx.createLinearGradient(0, wallBottom, 0, height);
  floorGrad.addColorStop(0, '#e3d5be');
  floorGrad.addColorStop(1, '#cbb99e');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, wallBottom, width, height - wallBottom);

  ctx.strokeStyle = 'rgba(90, 70, 58, 0.25)';
  ctx.lineWidth = 1.2;
  for (let i = -5; i <= 5; i++) {
    const topX = cx + i * 52;
    const botX = cx + i * 74;
    ctx.beginPath();
    ctx.moveTo(topX, wallBottom);
    ctx.lineTo(botX, height);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, wallBottom + 22);
  ctx.lineTo(width, wallBottom + 22);
  ctx.stroke();

  // Warm overhead butter-cream spotlight cone + pastel coral enamel shade lamp
  const coneGrad = ctx.createLinearGradient(cx, 0, cx, height * 0.85);
  coneGrad.addColorStop(0, 'rgba(255, 244, 194, 0.42)');
  coneGrad.addColorStop(0.55, 'rgba(250, 232, 168, 0.16)');
  coneGrad.addColorStop(1, 'rgba(250, 232, 168, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 56, 0);
  ctx.lineTo(cx + 56, 0);
  ctx.lineTo(cx + Math.min(260, width * 0.45), height);
  ctx.lineTo(cx - Math.min(260, width * 0.45), height);
  ctx.closePath();
  ctx.fill();

  const spotGrad = ctx.createRadialGradient(
    cx,
    height * 0.36,
    24,
    cx,
    height * 0.45,
    Math.max(width, height) * 0.72
  );
  spotGrad.addColorStop(0, 'rgba(255, 250, 235, 0.22)');
  spotGrad.addColorStop(0.55, 'rgba(232, 218, 192, 0.04)');
  spotGrad.addColorStop(1, 'rgba(72, 58, 46, 0.26)');
  ctx.fillStyle = spotGrad;
  ctx.fillRect(0, 0, width, height);

  // Overhead enamel lamp shade
  ctx.fillStyle = '#e97767';
  ctx.strokeStyle = '#452923';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 28, 12);
  ctx.quadraticCurveTo(cx, -4, cx + 28, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef6cf';
  ctx.beginPath();
  ctx.arc(cx, 13, 6, 0, Math.PI);
  ctx.fill();

  // Cached soft-pixel micro-dither texture pass across wall & floor
  const grainPattern = getSoftPixelGrainPattern(ctx);
  if (grainPattern) {
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

// Subtle Web Audio API Reactive Stall Wall Visualizer tuned for Pastel Tiles (Straining = Warm Coral-Peach, Farting = Moss-Mint)
function drawBackgroundAudioVisualizer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viz: {
    strainSmooth: number;
    fartSmooth: number;
    bandsSmooth: Float32Array;
    bandPolarity: Float32Array;
    rings: Array<{ r: number; maxR: number; alpha: number; kind: 'strain' | 'fart' }>;
  },
  dtScale: number
) {
  const wallBottom = height - 48;
  const cx = width / 2;
  const strain = Math.min(1, viz.strainSmooth);
  const fart = Math.min(1, viz.fartSmooth);
  const combined = Math.min(1, strain * 0.85 + fart);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, wallBottom - 7);
  ctx.clip();

  // 1. Subtle strain coral/terracotta & fart sage/mint aura across back wall tiles
  if (strain > 0.01) {
    const r = Math.max(width, height) * 0.52;
    const warmGrad = ctx.createRadialGradient(cx, height * 0.42, 16, cx, height * 0.45, r);
    const roseBlend = Math.max(0, strain - 0.55) * 2.2;
    const redCh = Math.round(233 - roseBlend * 18);
    const greenCh = Math.round(135 - roseBlend * 52);
    const blueCh = Math.round(92 - roseBlend * 10);
    warmGrad.addColorStop(0, `rgba(${redCh}, ${greenCh}, ${blueCh}, ${(0.06 + strain * 0.18).toFixed(3)})`);
    warmGrad.addColorStop(0.55, `rgba(217, 97, 82, ${(strain * 0.09).toFixed(3)})`);
    warmGrad.addColorStop(1, 'rgba(217, 97, 82, 0)');
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, width, wallBottom - 7);
  }

  if (fart > 0.01) {
    const r = Math.max(width, height) * 0.56;
    const gasGrad = ctx.createRadialGradient(cx, height * 0.44, 18, cx, height * 0.46, r);
    gasGrad.addColorStop(0, `rgba(68, 148, 102, ${(0.05 + fart * 0.16).toFixed(3)})`);
    gasGrad.addColorStop(0.55, `rgba(82, 162, 114, ${(fart * 0.08).toFixed(3)})`);
    gasGrad.addColorStop(1, 'rgba(82, 162, 114, 0)');
    ctx.fillStyle = gasGrad;
    ctx.fillRect(0, 0, width, wallBottom - 7);
  }

  // 2. Subtle overhead lamp aura synced to combined Web Audio intensity
  if (combined > 0.02) {
    const bulbGrad = ctx.createRadialGradient(cx, 14, 2, cx, 18, 92 + combined * 44);
    const isFartDom = fart > strain * 1.1;
    const bulbColor = isFartDom ? '76, 158, 112' : '233, 119, 103';
    bulbGrad.addColorStop(0, `rgba(${bulbColor}, ${(combined * 0.28).toFixed(3)})`);
    bulbGrad.addColorStop(1, `rgba(${bulbColor}, 0)`);
    ctx.fillStyle = bulbGrad;
    ctx.fillRect(cx - 140, 0, 280, 140);
  }

  // 3. Soft-pixel tile-aligned symmetric spectral columns rising along the lower back wall
  const binCount = 12;
  const sideMargin = width > 280 ? 40 : 12;
  const usableHalfW = Math.max(48, cx - sideMargin);
  const colStep = usableHalfW / binCount;
  const colW = Math.max(4, Math.min(18, colStep - 3));
  const maxBarH = Math.min(138, wallBottom * 0.42);
  const blockStep = 6;
  const blockH = 4;

  for (let i = 0; i < binCount; i++) {
    const mag = viz.bandsSmooth[i];
    if (mag < 0.025) continue;

    const pol = viz.bandPolarity[i]; // +1 strain (coral/terracotta), -1 fart (moss-mint)
    const strainWeight = Math.max(0, Math.min(1, (pol + 1) * 0.5));
    const rCh = Math.round(62 + strainWeight * 155);
    const gCh = Math.round(145 - strainWeight * 48);
    const bCh = Math.round(104 - strainWeight * 22);

    const barH = Math.min(maxBarH, mag * maxBarH * (0.65 + combined * 0.55));
    const blocks = Math.floor(barH / blockStep);
    const baseAlpha = Math.min(0.28, 0.06 + mag * 0.2);

    const offset = 18 + i * colStep;
    const leftX = cx - offset - colW * 0.5;
    const rightX = cx + offset - colW * 0.5;

    for (let b = 0; b < blocks; b++) {
      const fade = 1 - b / Math.max(1, blocks + 2);
      ctx.fillStyle = `rgba(${rCh}, ${gCh}, ${bCh}, ${(baseAlpha * fade).toFixed(3)})`;
      const y = wallBottom - 10 - (b + 1) * blockStep;
      if (leftX >= sideMargin - 4) {
        ctx.fillRect(Math.round(leftX), Math.round(y), Math.round(colW), blockH);
      }
      if (rightX + colW <= width - sideMargin + 4) {
        ctx.fillRect(Math.round(rightX), Math.round(y), Math.round(colW), blockH);
      }
    }
  }

  // 4. Faint expanding acoustic resonance rings across the back wall tiles
  for (let i = viz.rings.length - 1; i >= 0; i--) {
    const ring = viz.rings[i];
    ring.r += 1.65 * dtScale;
    ring.alpha *= Math.pow(0.955, dtScale);

    if (ring.alpha < 0.008 || ring.r >= ring.maxR) {
      viz.rings.splice(i, 1);
      continue;
    }

    ctx.strokeStyle =
      ring.kind === 'fart'
        ? `rgba(56, 138, 94, ${(ring.alpha * 1.45).toFixed(3)})`
        : `rgba(217, 97, 82, ${(ring.alpha * 1.45).toFixed(3)})`;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.arc(cx, height * 0.45, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// Upgraded Comic-Inked 3D Porcelain Toilet Bowl, Pedestal Base, Siphon Drain & Water
let prefersReducedMotion: boolean | null = null;
function reducedMotion(): boolean {
  prefersReducedMotion ??=
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return prefersReducedMotion;
}

function drawPorcelainBowl(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  waterY: number,
  ripples: Ripple[],
  flushAnimRef: React.MutableRefObject<number>,
  dtScale: number = 1,
  goldenToilet: boolean = false
) {
  const centerX = width / 2;
  const bowlCY = height - 62;

  // Floor contact shadow under toilet pedestal
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(centerX, height - 10, 128, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer Ceramic Pedestal Base & Bowl Taper (warm tungsten top light -> cool slate shadow)
  const pedestalGrad = ctx.createLinearGradient(centerX - 150, bowlCY, centerX + 150, bowlCY);
  pedestalGrad.addColorStop(0, goldenToilet ? '#92600a' : '#78716c');
  pedestalGrad.addColorStop(0.2, goldenToilet ? '#f6c453' : '#e7e5e4');
  pedestalGrad.addColorStop(0.5, goldenToilet ? '#fff3c4' : '#fefce8');
  pedestalGrad.addColorStop(0.8, goldenToilet ? '#e8a91c' : '#d6d3d1');
  pedestalGrad.addColorStop(1, goldenToilet ? '#92600a' : '#78716c');
  ctx.fillStyle = pedestalGrad;
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(centerX - 166, bowlCY);
  ctx.bezierCurveTo(centerX - 164, height - 14, centerX - 105, height - 12, centerX - 96, height - 12);
  ctx.lineTo(centerX + 96, height - 12);
  ctx.bezierCurveTo(centerX + 105, height - 12, centerX + 164, height - 14, centerX + 166, bowlCY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Outer Porcelain Bowl Rim Lip
  const outerRimGrad = ctx.createLinearGradient(centerX - 168, bowlCY - 82, centerX + 168, bowlCY + 82);
  outerRimGrad.addColorStop(0, goldenToilet ? '#e8a91c' : '#d6d3d1');
  outerRimGrad.addColorStop(0.32, goldenToilet ? '#fff7d6' : '#fffbeb');
  outerRimGrad.addColorStop(0.7, goldenToilet ? '#f6c453' : '#f5f5f4');
  outerRimGrad.addColorStop(1, goldenToilet ? '#92600a' : '#a8a29e');
  ctx.fillStyle = outerRimGrad;
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(centerX, bowlCY, 168, 84, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Porcelain Glossy Curved Interior Basin
  const bowlGrad = ctx.createRadialGradient(centerX, bowlCY - 14, 24, centerX, bowlCY, 162);
  bowlGrad.addColorStop(0, goldenToilet ? '#fffbe8' : '#ffffff');
  bowlGrad.addColorStop(0.55, goldenToilet ? '#f9dc7a' : '#f5f5f4');
  bowlGrad.addColorStop(0.82, goldenToilet ? '#e8a91c' : '#e7e5e4');
  bowlGrad.addColorStop(1, goldenToilet ? '#92600a' : '#a8a29e');

  ctx.fillStyle = bowlGrad;
  ctx.strokeStyle = '#57534e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(centerX, bowlCY, 152, 74, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bright porcelain inner rim catchlight
  ctx.strokeStyle = 'rgba(255, 251, 235, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(centerX, bowlCY + 1, 158, 78, 0, Math.PI * 0.1, Math.PI * 0.9);
  ctx.stroke();

  // Golden toilet: sweeping glint, warm halo and orbiting sparkles (still when reduced motion is on)
  if (goldenToilet) {
    const sweep = reducedMotion() ? 0 : ((Date.now() % 2600) / 2600) * 2 - 0.5;
    const glint = ctx.createLinearGradient(
      centerX - 170 + sweep * 340,
      bowlCY - 80,
      centerX - 90 + sweep * 340,
      bowlCY + 80
    );
    glint.addColorStop(0, 'rgba(255,255,255,0)');
    glint.addColorStop(0.5, reducedMotion() ? 'rgba(255,255,240,0)' : 'rgba(255,255,240,0.55)');
    glint.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glint;
    ctx.beginPath();
    ctx.ellipse(centerX, bowlCY, 166, 82, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 214, 90, 0.10)';
    ctx.beginPath();
    ctx.ellipse(centerX, bowlCY - 30, 210, 130, 0, 0, Math.PI * 2);
    ctx.fill();

    const sparkles = reducedMotion() ? 0 : 8;
    for (let i = 0; i < sparkles; i++) {
      const angle = (i / 8) * Math.PI * 2 + Date.now() * 0.0006;
      const sx = centerX + Math.cos(angle) * (120 + (i % 4) * 16);
      const sy = bowlCY + Math.sin(angle) * 58 - 18;
      const twinkle = 0.5 + 0.5 * Math.sin(Date.now() * 0.008 + i * 1.7);
      ctx.fillStyle = `rgba(255, 240, 180, ${0.35 + twinkle * 0.6})`;
      const r = 2 + twinkle * 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Water Surface Pool
  const isFlushingNow = flushAnimRef.current > 0;
  const flushProgress = Math.min(1.0, flushAnimRef.current);

  const waterGrad = ctx.createRadialGradient(
    centerX,
    waterY + 6,
    isFlushingNow ? 4 + flushProgress * 25 : 8,
    centerX,
    waterY + 6,
    126
  );

  if (isFlushingNow) {
    waterGrad.addColorStop(0, '#021827');
    waterGrad.addColorStop(0.28, '#0369a1');
    waterGrad.addColorStop(0.68, '#0284c7');
    waterGrad.addColorStop(1, '#075985');
  } else {
    waterGrad.addColorStop(0, '#7dd3fc');
    waterGrad.addColorStop(0.38, '#38bdf8');
    waterGrad.addColorStop(0.76, '#0284c7');
    waterGrad.addColorStop(1, '#0369a1');
  }

  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(centerX, waterY, 126, 48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Submerged ceramic drain throat shadow (adds real bowl depth)
  if (!isFlushingNow) {
    const siphonGrad = ctx.createRadialGradient(centerX, waterY + 12, 2, centerX, waterY + 12, 34);
    siphonGrad.addColorStop(0, 'rgba(7, 89, 133, 0.55)');
    siphonGrad.addColorStop(0.7, 'rgba(12, 74, 110, 0.2)');
    siphonGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
    ctx.fillStyle = siphonGrad;
    ctx.beginPath();
    ctx.ellipse(centerX, waterY + 12, 34, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // If flushing, render swirling whirlpool vortex arms and siphon funnel
  if (isFlushingNow) {
    ctx.save();
    const spinAngle = Date.now() * 0.015;
    const spiralArms = 6;

    for (let s = 0; s < spiralArms; s++) {
      const baseA = (s * Math.PI * 2) / spiralArms + spinAngle;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 + Math.sin(spinAngle + s) * 0.25})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let step = 0; step < 24; step++) {
        const radius = 115 * (1 - step / 24);
        const theta = baseA + (step / 24) * 4.2;
        const sx = centerX + Math.cos(theta) * radius;
        const sy = waterY + Math.sin(theta) * (radius * 0.38);
        if (step === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }

    const holeRadius = 16 + Math.sin(Date.now() * 0.03) * 3;
    const holeGrad = ctx.createRadialGradient(centerX, waterY + 4, 1, centerX, waterY + 4, holeRadius);
    holeGrad.addColorStop(0, '#000000');
    holeGrad.addColorStop(0.75, '#082f49');
    holeGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.ellipse(centerX, waterY + 4, holeRadius * 1.6, holeRadius * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let f = 0; f < 10; f++) {
      const foamA = spinAngle * 1.8 + (f * Math.PI) / 5;
      const foamR = 25 + ((f * 19 + Date.now() * 0.05) % 80);
      const fx = centerX + Math.cos(foamA) * foamR;
      const fy = waterY + Math.sin(foamA) * (foamR * 0.38);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.5 + (f % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Water Meniscus Highlight Rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(centerX, waterY, 126, 48, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Layered Caustic Light Glints
  if (!isFlushingNow) {
    const t = Date.now() * 0.0022;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 2;
    const caust1 = 38 + Math.sin(t) * 10;
    ctx.beginPath();
    ctx.ellipse(centerX - 28, waterY + 2, caust1, caust1 * 0.32, 0.06, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.42)';
    ctx.lineWidth = 1.6;
    const caust2 = 24 + Math.cos(t * 1.3) * 8;
    ctx.beginPath();
    ctx.ellipse(centerX + 34, waterY - 4, caust2, caust2 * 0.3, -0.08, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Water Ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rip = ripples[i];
    rip.r += 2.2 * dtScale;
    rip.alpha -= 0.02 * dtScale;
    if (rip.alpha <= 0 || rip.r >= rip.maxR) {
      ripples.splice(i, 1);
    } else {
      ctx.strokeStyle = `rgba(255, 255, 255, ${rip.alpha})`;
      ctx.lineWidth = rip.lineWidth;
      ctx.beginPath();
      ctx.ellipse(rip.x, rip.y, rip.r, rip.r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Water Hazard Depth Line
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.48)';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - 110, waterY);
  ctx.lineTo(centerX + 110, waterY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(220, 38, 38, 0.8)';
  ctx.font = '700 10px Outfit, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WATER SURFACE · THUNK SPLASH ZONE', centerX + 110, waterY - 8);
}

// Precision Sniper: Visual Judge Target Sightline in the Bowl Airspace
function drawPrecisionTargetLine(
  ctx: CanvasRenderingContext2D,
  _width: number,
  centerX: number,
  startY: number,
  waterY: number,
  maxWaterDepthCm: number,
  targetCm: number,
  currentLengthCm: number
) {
  const availableHeight = waterY - startY;
  const targetY = startY + Math.min(0.92, Math.max(0.1, targetCm / maxWaterDepthCm)) * availableHeight;
  const diff = Math.abs(currentLengthCm - targetCm);
  const isBullseyeZone = diff <= 0.8;
  const isNearZone = diff <= 2.5;

  ctx.save();
  ctx.strokeStyle = isBullseyeZone
    ? 'rgba(16, 185, 129, 0.95)'
    : isNearZone
    ? 'rgba(14, 165, 233, 0.9)'
    : 'rgba(2, 132, 199, 0.65)';
  ctx.lineWidth = isBullseyeZone ? 2.5 : 1.8;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(centerX - 135, targetY);
  ctx.lineTo(centerX + 135, targetY);
  ctx.stroke();
  ctx.setLineDash([]);

  // Left & Right Sight Brackets
  ctx.fillStyle = isBullseyeZone ? '#10b981' : '#0284c7';
  ctx.beginPath();
  ctx.moveTo(centerX - 138, targetY - 5);
  ctx.lineTo(centerX - 128, targetY);
  ctx.lineTo(centerX - 138, targetY + 5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(centerX + 138, targetY - 5);
  ctx.lineTo(centerX + 128, targetY);
  ctx.lineTo(centerX + 138, targetY + 5);
  ctx.closePath();
  ctx.fill();

  // Vector Crosshair Sight Glyph + Target Label (Zero Emojis)
  const gx = centerX - 126;
  const gy = targetY - 11;
  ctx.strokeStyle = isBullseyeZone ? '#1f6f4a' : '#1b5f7a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(gx, gy, 5, 0, Math.PI * 2);
  ctx.moveTo(gx - 7, gy);
  ctx.lineTo(gx + 7, gy);
  ctx.moveTo(gx, gy - 7);
  ctx.lineTo(gx, gy + 7);
  ctx.stroke();

  ctx.font = '800 11px JetBrains Mono, monospace';
  ctx.textAlign = 'left';
  const label = isBullseyeZone
    ? `SNIP/SLAP NOW! (${targetCm.toFixed(1)}cm)`
    : `TARGET ${targetCm.toFixed(1)} cm`;
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(250, 243, 230, 0.94)';
  ctx.strokeText(label, centerX - 115, targetY - 7);
  ctx.fillStyle = isBullseyeZone ? '#1d6b45' : '#1b5f7a';
  ctx.fillText(label, centerX - 115, targetY - 7);
  ctx.restore();
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

// Smooth Organic Poop Soft-Body Mesh with 3-Part Meal Composition & High-Contrast 3D Volume
function drawPoopSoftBody(
  ctx: CanvasRenderingContext2D,
  nodes: VerletNode[],
  tension: number,
  isPushing: boolean,
  isSnapped: boolean,
  isSevered: boolean,
  _dietId: string = 'balanced',
  mealMainId: string = 'oat_brioche',
  mealDrinkId: string = 'prune_fizz',
  mealSideId: string = 'corn_cup',
  specimenColors: [string, string, string] = ['#9a5b25', '#7c4316', '#431e07'],
  qualityScore: number = 50,
  isGoldenAscended: boolean = false
) {
  ctx.save();

  const leftPts: Array<{ x: number; y: number }> = [];
  const rightPts: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < nodes.length; i++) {
    const curr = nodes[i];
    let nx = 0;
    let ny = 1;

    if (i < nodes.length - 1) {
      const next = nodes[i + 1];
      const dx = next.x - curr.x;
      const dy = next.y - curr.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / len;
      ny = dx / len;
    } else if (i > 0) {
      const prev = nodes[i - 1];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      nx = -dy / len;
      ny = dx / len;
    }

    // Sculpted pinched bolus lobes so gameplay poo reads organically as poo rather than a smooth tube
    const bolusWave = Math.abs(Math.sin(i * 0.88 + 0.45));
    const pinch = 0.84 + bolusWave * 0.24;
    let leftMod = curr.radius * pinch * (0.97 + Math.sin(i * 1.55) * 0.11);
    let rightMod = curr.radius * pinch * (0.97 + Math.sin(i * 1.55 + 1.05) * 0.11);

    if (mealMainId === 'rye_braid') {
      leftMod = curr.radius * pinch * (1.02 + Math.sin(i * 2.05) * 0.16);
      rightMod = curr.radius * pinch * (1.02 + Math.sin(i * 2.05 + Math.PI) * 0.16);
    } else if (mealMainId === 'chili_mac') {
      leftMod = curr.radius * pinch * (1.06 + Math.sin(i * 1.65) * 0.14);
      rightMod = curr.radius * pinch * (1.06 + Math.cos(i * 1.5) * 0.13);
    } else if (mealMainId === 'ghost_burrito') {
      leftMod = curr.radius * pinch * (0.95 + (i % 2 === 0 ? 0.12 : -0.08));
      rightMod = curr.radius * pinch * (0.95 + (i % 2 === 1 ? 0.12 : -0.08));
    } else if (mealMainId === 'espresso_bun') {
      leftMod = curr.radius * pinch * (0.98 + Math.sin(i * 1.1) * 0.04);
      rightMod = curr.radius * pinch * (0.98 + Math.sin(i * 1.1) * 0.04);
    } else if (mealDrinkId === 'cheddar_malt') {
      leftMod = curr.radius * pinch * (1.02 + Math.sin(i * 1.5) * 0.09);
      rightMod = leftMod;
    }

    leftPts.push({ x: curr.x + nx * leftMod, y: curr.y + ny * leftMod });
    rightPts.push({ x: curr.x - nx * rightMod, y: curr.y - ny * rightMod });
  }

  const tip = nodes[nodes.length - 1];
  const head = nodes[0];
  const poopGrad = ctx.createLinearGradient(head.x - 24, head.y, head.x + 24, tip.y);

  if (isGoldenAscended) {
    // Elite Top 10% Score Threshold Golden Transformation
    poopGrad.addColorStop(0, '#92400e');
    poopGrad.addColorStop(0.26, '#f59e0b');
    poopGrad.addColorStop(0.52, '#fef08a');
    poopGrad.addColorStop(0.78, '#d97706');
    poopGrad.addColorStop(1, '#78350f');
  } else {
    // Base pigment defined deterministically by selected Main
    poopGrad.addColorStop(0, specimenColors[0]);
    poopGrad.addColorStop(0.42, specimenColors[1]);
    poopGrad.addColorStop(1, specimenColors[2]);
  }

  ctx.fillStyle = poopGrad;
  ctx.strokeStyle = isGoldenAscended ? '#78350f' : '#1b0d06';
  ctx.lineWidth = isGoldenAscended ? 4.4 : 4.2;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Once cut, the log can lie at any angle, so its ends are capped along its own direction
  const beforeTip = nodes[nodes.length - 2];
  const headAngle = isSevered ? Math.atan2(nodes[1].y - head.y, nodes[1].x - head.x) : Math.PI / 2;
  const tipAngle = isSevered ? Math.atan2(tip.y - beforeTip.y, tip.x - beforeTip.x) : Math.PI / 2;

  // Smooth quadratic midpoint spline path builder
  const buildBodyPath = () => {
    ctx.beginPath();
    if (isSevered) {
      if (isSnapped) {
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        for (const [across, along] of [
          [-head.radius * 0.35, -6],
          [0, 3],
          [head.radius * 0.35, -5]
        ]) {
          ctx.lineTo(
            head.x + Math.cos(headAngle) * along + Math.sin(headAngle) * across,
            head.y + Math.sin(headAngle) * along - Math.cos(headAngle) * across
          );
        }
        ctx.lineTo(rightPts[0].x, rightPts[0].y);
      } else {
        ctx.moveTo(leftPts[0].x, leftPts[0].y);
        ctx.quadraticCurveTo(
          head.x - Math.cos(headAngle) * head.radius * 1.15,
          head.y - Math.sin(headAngle) * head.radius * 1.15,
          rightPts[0].x,
          rightPts[0].y
        );
      }
    } else {
      ctx.moveTo(leftPts[0].x, leftPts[0].y);
      ctx.lineTo(rightPts[0].x, rightPts[0].y);
    }

    for (let i = 0; i < rightPts.length - 1; i++) {
      const midX = (rightPts[i].x + rightPts[i + 1].x) * 0.5;
      const midY = (rightPts[i].y + rightPts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(rightPts[i].x, rightPts[i].y, midX, midY);
    }
    const lastR = rightPts[rightPts.length - 1];
    ctx.lineTo(lastR.x, lastR.y);

    const rTip = tip.radius * 1.04;
    ctx.arc(tip.x, tip.y, rTip, tipAngle - Math.PI / 2, tipAngle + Math.PI / 2);

    for (let i = leftPts.length - 1; i > 0; i--) {
      const midX = (leftPts[i].x + leftPts[i - 1].x) * 0.5;
      const midY = (leftPts[i].y + leftPts[i - 1].y) * 0.5;
      ctx.quadraticCurveTo(leftPts[i].x, leftPts[i].y, midX, midY);
    }
    ctx.lineTo(leftPts[0].x, leftPts[0].y);
    ctx.closePath();
  };

  // Soft drop-shadow behind specimen for crisp foreground separation from porcelain & water
  ctx.save();
  ctx.translate(4, 5);
  buildBodyPath();
  ctx.fillStyle = 'rgba(20, 10, 4, 0.25)';
  ctx.fill();
  ctx.restore();

  // Subtle bright porcelain-separation halo + GPU-friendly outer vector aura based on Gold / Drink / Quality
  ctx.save();
  buildBodyPath();
  ctx.strokeStyle = isGoldenAscended
    ? 'rgba(250, 204, 21, 0.52)'
    : (mealDrinkId === 'chili_cooler' || mealMainId === 'ghost_burrito') && (isPushing || tension > 35)
    ? mealDrinkId === 'chili_cooler'
      ? 'rgba(239, 68, 68, 0.48)'
      : 'rgba(239, 68, 68, 0.34)'
    : qualityScore >= 75
    ? 'rgba(56, 189, 248, 0.34)'
    : 'rgba(255, 251, 242, 0.48)';
  ctx.lineWidth = isGoldenAscended ? 13 : 9;
  ctx.stroke();
  ctx.restore();

  buildBodyPath();
  ctx.fill();

  // Clip inner 3D shading, subsurface scattering, organic texture, 3-part meal inclusions & wet sheen
  ctx.save();
  buildBodyPath();
  ctx.clip();

  // Warm Subsurface Scattering Rim Glow along outer lobes
  const sssGrad = ctx.createRadialGradient(
    head.x - 10,
    (head.y + tip.y) * 0.5,
    8,
    head.x,
    (head.y + tip.y) * 0.5,
    Math.max(46, Math.abs(tip.y - head.y) * 0.65)
  );
  sssGrad.addColorStop(0, isGoldenAscended ? 'rgba(254, 249, 195, 0.32)' : 'rgba(255, 202, 136, 0.28)');
  sssGrad.addColorStop(0.65, isGoldenAscended ? 'rgba(250, 204, 21, 0.16)' : 'rgba(218, 118, 56, 0.15)');
  sssGrad.addColorStop(1, 'rgba(90, 34, 12, 0)');
  ctx.fillStyle = sssGrad;
  ctx.fillRect(head.x - 64, head.y - 24, 128, Math.abs(tip.y - head.y) + 64);

  // Left-side warm rim highlight band so specimen pops against porcelain & water
  ctx.strokeStyle = isGoldenAscended ? 'rgba(254, 249, 195, 0.46)' : 'rgba(255, 245, 220, 0.32)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < nodes.length; i++) {
    const pt = nodes[i];
    const lx = pt.x - pt.radius * 0.72;
    if (i === 0) ctx.moveTo(lx, pt.y);
    else ctx.lineTo(lx, pt.y);
  }
  ctx.stroke();

  // 3D Cylindrical Ambient Shadow Band along Right Side
  ctx.strokeStyle = 'rgba(20, 7, 2, 0.44)';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < nodes.length; i++) {
    const pt = nodes[i];
    const sx = pt.x + pt.radius * 0.62;
    if (i === 0) ctx.moveTo(sx, pt.y);
    else ctx.lineTo(sx, pt.y);
  }
  ctx.stroke();

  // Subtle bounce catchlight along far right edge for cylindrical depth
  ctx.strokeStyle = 'rgba(255, 224, 184, 0.18)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < nodes.length; i++) {
    const pt = nodes[i];
    const rx = pt.x + pt.radius * 0.86;
    if (i === 0) ctx.moveTo(rx, pt.y);
    else ctx.lineTo(rx, pt.y);
  }
  ctx.stroke();

  // Organic Micro-Bump Surface Texture & Pore Mottling
  for (let i = 0; i < nodes.length; i++) {
    const pt = nodes[i];
    for (let m = 0; m < 3; m++) {
      const rA = seededRand(i * 37 + m * 13 + 5);
      const rB = seededRand(i * 59 + m * 23 + 11);
      const mx = pt.x + (rA - 0.5) * pt.radius * 1.25;
      const my = pt.y + (rB - 0.5) * 8;
      const mr = 2.0 + rB * 2.1;
      ctx.fillStyle = m % 2 === 0 ? 'rgba(34, 15, 6, 0.17)' : 'rgba(255, 226, 182, 0.14)';
      ctx.beginPath();
      ctx.ellipse(mx, my, mr * 1.2, mr * 0.85, rA * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Layer 1 (Main), Layer 2 (Drink finish), Layer 3 (Side contents)
  drawCompositeMealPoopLayers(ctx, nodes, mealMainId, mealDrinkId, mealSideId);

  // Deep sculptural fecal pinch fissures + warm lower lobe catchlight
  for (let i = 1; i < nodes.length - 1; i += 2) {
    const pt = nodes[i];
    const tilt = (seededRand(i * 31 + 7) - 0.5) * 0.24;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(tilt);

    ctx.strokeStyle = 'rgba(22, 8, 2, 0.28)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, pt.radius * 0.88, 3.8, 0, 0.14, Math.PI - 0.14);
    ctx.stroke();

    ctx.strokeStyle =
      mealMainId === 'ghost_burrito' ? 'rgba(69, 10, 10, 0.52)' : 'rgba(20, 8, 2, 0.50)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0.4, pt.radius * 0.84, 3.4, 0, 0.18, Math.PI - 0.18);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 228, 192, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-1, 2.6, pt.radius * 0.66, 2.5, 0, 0.28, Math.PI - 0.36);
    ctx.stroke();
    ctx.restore();
  }

  // Organic Broken Damp Moisture Glints per bulge modulated by Drink Finish (no rigid plastic pipe stripe)
  const drinkToneLive = getDrinkToneMeta(mealDrinkId);
  const highlightAlpha = isGoldenAscended
    ? 0.82
    : Math.max(drinkToneLive.glossAlpha, qualityScore >= 75 ? 0.62 : 0.48);

  const highlightColor = isGoldenAscended
    ? `rgba(254, 240, 138, ${highlightAlpha})`
    : drinkToneLive.highlightTint;

  for (let i = 1; i < nodes.length - 1; i += 2) {
    const pt = nodes[i];
    const gx = pt.x - pt.radius * 0.4;
    const gy = pt.y + (seededRand(i * 19 + 3) - 0.5) * 3;
    ctx.fillStyle = highlightColor;
    ctx.globalAlpha = highlightAlpha * 0.52;
    ctx.beginPath();
    ctx.ellipse(gx, gy, Math.max(2.0, pt.radius * 0.14), 5.2, -0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 250, 240, 0.76)';
    ctx.globalAlpha = highlightAlpha * 0.68;
    ctx.beginPath();
    ctx.ellipse(gx - 0.8, gy - 1.1, Math.max(0.9, pt.radius * 0.055), 2.5, -0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // Crisp Outer Ink Stroke Drawn Over Inner Shading
  buildBodyPath();
  ctx.stroke();

  // Soft Viscous Drips on lower specimen when extruded past 3 nodes
  if (nodes.length >= 4 && !isSnapped) {
    const tDrip = Date.now() * 0.0018;
    const dripIndices = [Math.floor(nodes.length * 0.6), nodes.length - 1];
    for (let d = 0; d < dripIndices.length; d++) {
      const dn = nodes[dripIndices[d]];
      if (!dn) continue;
      const cycle = (tDrip + d * 0.48) % 1;
      const dripLen = 5.5 + cycle * 4.5;
      const dx = d === dripIndices.length - 1 ? dn.x + 1.5 : dn.x + dn.radius * 0.6;
      const dy = dn.y + (d === dripIndices.length - 1 ? dn.radius * 0.85 : 3);
      ctx.fillStyle = isGoldenAscended ? '#f59e0b' : specimenColors[1];
      ctx.strokeStyle = isGoldenAscended ? '#b45309' : specimenColors[2];
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(dx - 2.6, dy);
      ctx.quadraticCurveTo(dx - 3.0, dy + dripLen * 0.65, dx, dy + dripLen);
      ctx.quadraticCurveTo(dx + 3.0, dy + dripLen * 0.65, dx + 2.6, dy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.arc(dx - 0.7, dy + dripLen * 0.62, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Gentle Warm Steam Wisps (always subtly active on warm specimen, intensified for chili/ghost)
  if (!isSnapped && nodes.length >= 3) {
    const isSpicy = mealDrinkId === 'chili_cooler' || mealMainId === 'ghost_burrito';
    const t = Date.now() * 0.0055;
    ctx.save();
    ctx.strokeStyle = isSpicy
      ? mealDrinkId === 'chili_cooler'
        ? 'rgba(233, 98, 66, 0.76)'
        : 'rgba(225, 76, 76, 0.64)'
      : 'rgba(255, 250, 240, 0.62)';
    ctx.lineWidth = isSpicy ? 2.1 : 1.7;
    ctx.lineCap = 'round';
    const count = isSpicy ? 4 : 2;
    for (let w = 0; w < count; w++) {
      const idx = Math.min(nodes.length - 1, Math.max(0, Math.floor((w + 1) * (nodes.length / (count + 1)))));
      const n = nodes[idx];
      if (!n) continue;
      const side = w % 2 === 0 ? -1 : 1;
      const wx = n.x + side * (n.radius + 7);
      const wy = n.y - ((t * 14 + w * 8) % 16);
      ctx.beginPath();
      ctx.moveTo(wx, wy + 8);
      ctx.quadraticCurveTo(wx + side * 5, wy + 3, wx, wy - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Geometric 4-point Golden Sparkles ONLY when Top 10% Golden Ascension is active
  if (isGoldenAscended && !isSnapped) {
    const t = Date.now() * 0.0045;
    for (let s = 0; s < 4; s++) {
      const nodeIdx = Math.floor((s * 3 + Math.floor(t)) % Math.max(1, nodes.length - 1));
      const baseNode = nodes[nodeIdx];
      if (baseNode) {
        const sx = baseNode.x + Math.sin(t + s * 1.8) * (baseNode.radius + 12);
        const sy = baseNode.y + Math.cos(t * 1.3 + s) * 10;
        const starR = 5.5;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -starR);
        ctx.quadraticCurveTo(0, 0, starR, 0);
        ctx.quadraticCurveTo(0, 0, 0, starR);
        ctx.quadraticCurveTo(0, 0, -starR, 0);
        ctx.quadraticCurveTo(0, 0, 0, -starR);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

// Deterministic 3-Layer Meal Inclusions: Main (Core Texture) + Drink (Surface Finish) + Side (Rich 3D Toppings/Bits)
function drawCompositeMealPoopLayers(
  ctx: CanvasRenderingContext2D,
  nodes: VerletNode[],
  mealMainId: string,
  mealDrinkId: string,
  mealSideId: string
) {
  const maxContentIndex = Math.max(0, nodes.length - 2);

  for (let i = 0; i < maxContentIndex; i++) {
    const curr = nodes[i];
    const next = nodes[i + 1] || curr;
    const angle = Math.atan2(next.y - curr.y, next.x - curr.x) - Math.PI / 2;

    const r1 = seededRand(i * 19 + 1);
    const r2 = seededRand(i * 37 + 7);
    const r3 = seededRand(i * 53 + 13);

    const spreadX = (r1 - 0.5) * curr.radius * 1.15;
    const spreadY = (r2 - 0.5) * 9;
    const px = curr.x + spreadX;
    const py = curr.y + spreadY;

    // 1. MAIN CORE TEXTURE LAYER
    if (mealMainId === 'oat_brioche') {
      if (i % 2 === 0) {
        const bx = curr.x - spreadX * 0.6;
        const by = curr.y + (r3 - 0.5) * 5;
        ctx.fillStyle = r3 > 0.5 ? '#e11d48' : '#312e81';
        ctx.beginPath();
        ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(bx - 0.6, by - 0.6, 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mealMainId === 'ghost_burrito') {
      ctx.fillStyle = r2 > 0.5 ? '#450a0a' : '#fca5a5';
      ctx.beginPath();
      ctx.ellipse(curr.x - spreadX * 0.55, curr.y + (r3 - 0.5) * 6, 2.4, 1.4, r1 * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealMainId === 'rye_braid') {
      ctx.save();
      ctx.strokeStyle = 'rgba(132, 204, 22, 0.54)';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      const dir = i % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(curr.x - curr.radius * 0.72, curr.y - 4 * dir);
      ctx.quadraticCurveTo(curr.x, curr.y + 3 * dir, curr.x + curr.radius * 0.72, curr.y + 4 * dir);
      ctx.stroke();
      ctx.restore();
    } else if (mealMainId === 'chili_mac') {
      ctx.fillStyle = r3 > 0.4 ? '#7f1d1d' : 'rgba(253, 224, 71, 0.52)';
      ctx.beginPath();
      ctx.ellipse(curr.x - spreadX * 0.5, curr.y + (r1 - 0.5) * 6, 2.9, 2.1, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealMainId === 'espresso_bun') {
      ctx.fillStyle = '#090402';
      ctx.beginPath();
      ctx.arc(curr.x - spreadX * 0.6, curr.y + (r2 - 0.5) * 6, 1.9, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealMainId === 'double_burger') {
      ctx.fillStyle = r3 > 0.45 ? 'rgba(250, 204, 21, 0.72)' : '#5c2d0c';
      ctx.beginPath();
      ctx.ellipse(curr.x - spreadX * 0.5, curr.y + (r1 - 0.5) * 6, 3.2, 1.8, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealMainId === 'truffle_melt') {
      ctx.fillStyle = r2 > 0.4 ? '#f5ebe0' : '#292524';
      ctx.beginPath();
      ctx.ellipse(curr.x - spreadX * 0.55, curr.y + (r3 - 0.5) * 6, 2.6, 1.4, r1 * 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealMainId === 'squid_dog') {
      ctx.fillStyle = r3 > 0.35 ? '#a3e635' : '#e9d5ff';
      ctx.beginPath();
      ctx.arc(curr.x - spreadX * 0.6, curr.y + (r2 - 0.5) * 6, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. DRINK COLOUR TONE MOTTLING LAYER (no bubbles — drinks organically tint the poo tone!)
    const toneMeta = getDrinkToneMeta(mealDrinkId);
    ctx.fillStyle = toneMeta.mottleColor;
    ctx.beginPath();
    ctx.ellipse(
      curr.x + (r1 - 0.5) * curr.radius * 0.82,
      curr.y + (r2 - 0.5) * 6,
      curr.radius * 0.3,
      3.1,
      angle + (r3 - 0.5) * 1.1,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (mealDrinkId === 'triple_espresso') {
      ctx.fillStyle = 'rgba(18, 8, 2, 0.26)';
      ctx.beginPath();
      ctx.ellipse(curr.x + (r3 - 0.5) * curr.radius * 0.6, curr.y, curr.radius * 0.24, 2.4, angle, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealDrinkId === 'chili_cooler') {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
      ctx.beginPath();
      ctx.ellipse(curr.x + (r3 - 0.5) * curr.radius * 0.96, curr.y + (r1 - 0.5) * 7, 1.4, 1.0, r2 * 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (mealDrinkId === 'blue_slushie') {
      ctx.fillStyle = 'rgba(26, 78, 76, 0.26)';
      ctx.beginPath();
      ctx.ellipse(curr.x + (r2 - 0.5) * curr.radius * 0.8, curr.y + (r3 - 0.5) * 5, curr.radius * 0.32, 2.8, angle + (r1 - 0.5) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. SIDE EMBEDDED 3D-SHADED TOPPINGS / CONTENTS LAYER
    // Pocket dimple shadow beneath embedded bit
    ctx.fillStyle = 'rgba(24, 10, 4, 0.34)';
    ctx.beginPath();
    ctx.ellipse(px + 0.7, py + 1.1, 3.8, 2.5, angle + r1, 0, Math.PI * 2);
    ctx.fill();

    if (mealSideId === 'corn_cup') {
      if (i % 2 === 0 || r2 > 0.32) {
        const kernGrad = ctx.createRadialGradient(px - 1.1, py - 0.9, 0.3, px, py, 3.8);
        kernGrad.addColorStop(0, '#fef9c3');
        kernGrad.addColorStop(0.55, '#facc15');
        kernGrad.addColorStop(1, '#ca8a04');
        ctx.fillStyle = kernGrad;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(px, py, 3.5, 2.7, angle + r1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.arc(px - 0.9, py - 0.8, 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (mealSideId === 'chili_crisps') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + (r3 - 0.5) * 1.8);
      ctx.fillStyle = r1 > 0.45 ? '#ef4444' : '#dc2626';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(-5.2, -1.5);
      ctx.quadraticCurveTo(0, -4.8, 5.6, -1);
      ctx.quadraticCurveTo(1, 3.0, -5.2, -1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.75)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(-2.6, -1.3);
      ctx.quadraticCurveTo(0, -3.2, 3.1, -1.0);
      ctx.stroke();
      ctx.restore();
    } else if (mealSideId === 'mac_cup') {
      if (i % 2 === 0 || r1 > 0.3) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle + r3 * 2.5);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 3.9, 0.2, Math.PI * 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(0, 0, 3.9, 0.2, Math.PI * 0.95);
        ctx.stroke();
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(-0.3, -0.3, 3.9, 0.35, Math.PI * 0.78);
        ctx.stroke();
        ctx.restore();
      }
    } else if (mealSideId === 'oat_seeds') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + (r3 - 0.5) * 1.4);
      ctx.fillStyle = r1 > 0.35 ? '#fde68a' : '#bef264';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.8, 1.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-2.2, 0);
      ctx.lineTo(2.2, 0);
      ctx.stroke();
      ctx.restore();
    } else if (mealSideId === 'crumble_tots') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + r1 * 1.2);
      if (r2 > 0.42) {
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 0.9;
        ctx.fillRect(-2.8, -2.3, 5.6, 4.6);
        ctx.strokeRect(-2.8, -2.3, 5.6, 4.6);
      } else {
        ctx.fillStyle = '#7f1d1d';
        ctx.beginPath();
        ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (mealSideId === 'popcorn_bucket') {
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#fef9c3';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.arc(-1.4, 0, 2.1, 0, Math.PI * 2);
      ctx.arc(1.4, -0.4, 2.2, 0, Math.PI * 2);
      ctx.arc(0, 1.4, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (mealSideId === 'sesame_fries') {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(angle + (r3 - 0.5) * 1.2);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#854d0e';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-4.4, -1.3, 8.8, 2.6);
      ctx.strokeRect(-4.4, -1.3, 8.8, 2.6);
      ctx.restore();
    } else if (mealSideId === 'pickle_rings') {
      ctx.save();
      ctx.translate(px, py);
      if (r2 > 0.45) {
        ctx.fillStyle = '#84cc16';
        ctx.strokeStyle = '#365314';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(0, 0, 2.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.arc(0, 0, 2.9, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle baseline seeds accent for layered organic texture
    if (i % 3 === 0) {
      const sx = curr.x - spreadX * 0.85;
      const sy = curr.y + (r3 - 0.5) * 6;
      ctx.fillStyle = r2 > 0.5 ? '#fde68a' : '#292524';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 1.6, 0.9, r2 * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Upgraded Sculpted Butt Anatomy, Chrome Hinged Porcelain Seat & Viscoelastic Slap Effects
function drawAsscheeksAndPorcelainSeat(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  startY: number,
  isPushing: boolean,
  isFarting: boolean,
  tension: number,
  isSevered: boolean,
  isFlushing: boolean,
  flushAnimRef: React.MutableRefObject<number>,
  slapTriggeredAt: number,
  slapSide: 'left' | 'right',
  slapHandprintAlpha: number,
  playerSkinId: PlayerSkinId = 'big_pete',
  lengthCm: number = 0,
  severedAt: number = 0,
  mealDrinkId: string = 'prune_fizz',
  seatSplatters: SeatPoopSplatter[] = [],
  goldenToilet: boolean = false
) {
  ctx.save();
  const now = Date.now();
  const perfNow = performance.now();

  const assProfile = getAssProfile(playerSkinId);
  const { anatomy } = assProfile;
  const motion = evaluateAssPhysicsFrame(assProfile, {
    nowMs: now,
    perfNowMs: perfNow,
    slapTriggeredAt,
    slapSide,
    isPushing,
    isFarting,
    tension
  });

  const isMetalRobot = anatomy.surfaceMaterial === 'brushed_steel';
  const isBoneySkater = playerSkinId === 'jace';
  const isFlappingCyclist = playerSkinId === 'nigel';

  const slapElapsedSec = motion.slapElapsedSec;
  const leftSlapBounce = motion.leftSlapBounce;
  const rightSlapBounce = motion.rightSlapBounce;
  const leftCyclistFlap = motion.leftFlap;
  const rightCyclistFlap = motion.rightFlap;
  const fartFlutter = motion.fartFlutter;
  const totalSpread = motion.totalSpread;
  const buttCX = centerX + motion.trembleX;
  const buttCY = startY + motion.trembleY;

  // 1. Porcelain Toilet Tank with Beveled Lid & Chrome Seat Hinges (comic-inked for crisp depth)
  const tankGrad = ctx.createLinearGradient(centerX - 122, startY - 86, centerX + 122, startY - 40);
  tankGrad.addColorStop(0, goldenToilet ? '#92600a' : '#a8a29e');
  tankGrad.addColorStop(0.18, goldenToilet ? '#fff3c4' : '#fffbeb');
  tankGrad.addColorStop(0.5, goldenToilet ? '#f6c453' : '#f5f5f4');
  tankGrad.addColorStop(0.82, goldenToilet ? '#fff7d6' : '#fffbeb');
  tankGrad.addColorStop(1, goldenToilet ? '#92600a' : '#a8a29e');
  ctx.fillStyle = tankGrad;
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(centerX - 120, startY - 82, 240, 48, [16, 16, 8, 8]);
  ctx.fill();
  ctx.stroke();

  // Tank lid overhang lip
  ctx.fillStyle = goldenToilet ? '#f9dc7a' : '#fffbeb';
  ctx.strokeStyle = '#292524';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(centerX - 126, startY - 86, 252, 12, 6);
  ctx.fill();
  ctx.stroke();

  // Chrome Seat Hinges behind the contoured seat
  [-62, 62].forEach((hx) => {
    const hingeGrad = ctx.createLinearGradient(centerX + hx - 10, startY - 44, centerX + hx + 10, startY - 30);
    hingeGrad.addColorStop(0, '#94a3b8');
    hingeGrad.addColorStop(0.45, '#f8fafc');
    hingeGrad.addColorStop(1, '#475569');
    ctx.fillStyle = hingeGrad;
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(centerX + hx - 10, startY - 42, 20, 12, 3);
    ctx.fill();
    ctx.stroke();
  });

  // Contoured Toilet Seat Ring (3D beveled porcelain)
  const seatGrad = ctx.createLinearGradient(centerX - 122, startY - 46, centerX + 122, startY + 12);
  seatGrad.addColorStop(0, goldenToilet ? '#e8a91c' : '#d6d3d1');
  seatGrad.addColorStop(0.16, goldenToilet ? '#fff7d6' : '#fffbeb');
  seatGrad.addColorStop(0.5, goldenToilet ? '#f6c453' : '#fafaf9');
  seatGrad.addColorStop(0.84, goldenToilet ? '#fff3c4' : '#fffbeb');
  seatGrad.addColorStop(1, goldenToilet ? '#92600a' : '#a8a29e');

  ctx.fillStyle = seatGrad;
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(centerX, startY - 14, 126, 36, 0, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(centerX + 118, startY + 14, centerX + 78, startY + 16);
  ctx.quadraticCurveTo(centerX, startY + 5, centerX - 78, startY + 16);
  ctx.quadraticCurveTo(centerX - 118, startY + 14, centerX - 126, startY - 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Seat Rim Inner Specular Highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(centerX, startY - 18, 112, 25, 0, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  // Persistent Shart Poop Splatters on top of the porcelain toilet seat
  drawSeatPoopSplatters(ctx, centerX, startY, seatSplatters, 'seat');

  // Chrome Flush Handle on Left Tank Corner
  const isLeverDepressed = isFlushing || flushAnimRef.current > 0;
  const leverAngle = isLeverDepressed ? 0.52 : 0;

  ctx.save();
  ctx.translate(centerX - 125, startY - 56);
  ctx.rotate(leverAngle);

  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-9, -7, 18, 12, 4);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = isLeverDepressed ? '#38bdf8' : '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.stroke();

  const knobGrad = ctx.createRadialGradient(-1.5, 16, 1, 0, 18, 6);
  knobGrad.addColorStop(0, '#ffffff');
  knobGrad.addColorStop(0.5, isLeverDepressed ? '#38bdf8' : '#cbd5e1');
  knobGrad.addColorStop(1, isLeverDepressed ? '#0284c7' : '#64748b');
  ctx.fillStyle = knobGrad;
  ctx.beginPath();
  ctx.arc(0, 18, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  if (isSevered && !isFlushing) {
    const pulse = 0.78 + Math.sin(now * 0.009) * 0.22;
    ctx.fillStyle = `rgba(136, 203, 226, ${pulse * 0.96})`;
    ctx.strokeStyle = '#2b556b';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(centerX - 196, startY - 70, 66, 22, 8);
    ctx.fill();
    ctx.stroke();

    // Crisp vector water drop inside badge
    const dx = centerX - 183;
    const dy = startY - 64;
    ctx.fillStyle = '#142733';
    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.quadraticCurveTo(dx + 4.2, dy + 6, dx, dy + 10.5);
    ctx.quadraticCurveTo(dx - 4.2, dy + 6, dx, dy);
    ctx.fill();

    ctx.fillStyle = '#142733';
    ctx.font = '800 10px Outfit, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FLUSH', centerX - 175, startY - 55);
  }

  // 2. Sphincter Tension Heat Aura + Visual Rupture Throb Warning
  if (tension > 25) {
    const tensionRatio = (tension - 25) / 75;
    const throb = tension > 72 ? 0.8 + Math.sin(now * 0.024) * 0.25 : 1;
    const glowGrad = ctx.createRadialGradient(buttCX, buttCY, 12, buttCX, buttCY, 84);
    glowGrad.addColorStop(0, `rgba(239, 68, 68, ${Math.min(0.75, tensionRatio * 0.6 * throb)})`);
    glowGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(buttCX, buttCY, 84, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rising Hot Steam Wisps off Overheated Cheeks (> 72% tension)
  if (tension > 72 && !isSevered) {
    ctx.save();
    ctx.strokeStyle = `rgba(225, 29, 72, ${0.25 + ((tension - 72) / 28) * 0.45})`;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let s = 0; s < 4; s++) {
      const side = s % 2 === 0 ? -1 : 1;
      const sx = buttCX + side * (46 + (s < 2 ? 0 : 24));
      const sy = buttCY - 44 - ((now * 0.04 + s * 9) % 24);
      ctx.beginPath();
      ctx.moveTo(sx, sy + 10);
      ctx.quadraticCurveTo(sx + side * 5, sy + 4, sx, sy - 4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Soft Cast Ambient Occlusion Shadow from Butt onto Porcelain Seat
  ctx.fillStyle = 'rgba(72, 48, 38, 0.14)';
  ctx.beginPath();
  if (playerSkinId === 'jen_and_jan') {
    ctx.ellipse(buttCX - 46 - totalSpread * 0.45, buttCY + 13, 42, 12, -0.06, 0, Math.PI * 2);
    ctx.ellipse(buttCX + 26 + totalSpread * 0.35, buttCY + 13, 32, 11, 0.02, 0, Math.PI * 2);
    ctx.ellipse(buttCX + 78 + totalSpread * 0.55, buttCY + 12, 36, 11, 0.08, 0, Math.PI * 2);
  } else {
    ctx.ellipse(
      buttCX - 36 - totalSpread * 0.55 + motion.breezeSwayX * 0.45,
      buttCY + 13 + motion.breezeSwayY * 0.35,
      46,
      13,
      -0.06,
      0,
      Math.PI * 2
    );
    ctx.ellipse(
      buttCX + 36 + totalSpread * 0.55 + motion.breezeSwayX * 0.45,
      buttCY + 13 + motion.breezeSwayY * 0.35,
      46,
      13,
      0.06,
      0,
      Math.PI * 2
    );
  }
  ctx.fill();

  // 4. Unified Cohesive Waist, Hips & Soft Pastel Grimy Cartoon Butt Anatomy
  const isFlushedBySlap = slapHandprintAlpha > 0.25;
  const mixHex = (a: string, b: string, t: number) => {
    const cl = Math.max(0, Math.min(1, t));
    const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
    const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
    const r = Math.round(pa[0] + (pb[0] - pa[0]) * cl);
    const g = Math.round(pa[1] + (pb[1] - pa[1]) * cl);
    const bl = Math.round(pa[2] + (pb[2] - pa[2]) * cl);
    return `rgb(${r}, ${g}, ${bl})`;
  };
  const normT = Math.max(0, Math.min(1, tension / 100));
  const isBrownSkin = playerSkinId === 'bubba_joe';
  const isSeniorWhite = playerSkinId === 'ol_nancy';
  const hasWrinkles = playerSkinId === 'ol_nancy' || playerSkinId === 'bubba_joe';
  const hasCheekHair = playerSkinId === 'big_pete';
  const hasCheekFlab = playerSkinId === 'tina_mae';
  const hasRainbowUndies = playerSkinId === 'pride_percy';
  const hasWartsAndStain = playerSkinId === 'norman_nomad';
  const hasConjoinedTwin = playerSkinId === 'jen_and_jan';
  const isMassiveMuffin = playerSkinId === 'fat_jackson';
  const isGreenAlien = playerSkinId === 'guy_manson';

  const skinTop = isMetalRobot
    ? '#f1f5f9'
    : isGreenAlien
    ? normT < 0.5
      ? mixHex('#d6f0a8', '#dff49e', normT * 2)
      : mixHex('#dff49e', '#eaf78e', (normT - 0.5) * 2)
    : isBrownSkin
    ? normT < 0.5
      ? mixHex('#d69d7b', '#d99375', normT * 2)
      : mixHex('#d99375', '#da8879', (normT - 0.5) * 2)
    : isSeniorWhite
    ? normT < 0.5
      ? mixHex('#fdf5ec', '#fae5d8', normT * 2)
      : mixHex('#fae5d8', '#fad2d6', (normT - 0.5) * 2)
    : hasWartsAndStain
    ? normT < 0.5
      ? mixHex('#f5e0ce', '#f2cfba', normT * 2)
      : mixHex('#f2cfba', '#efc0c2', (normT - 0.5) * 2)
    : isMassiveMuffin
    ? normT < 0.5
      ? mixHex('#f7dec9', '#f5ccb8', normT * 2)
      : mixHex('#f5ccb8', '#f3babc', (normT - 0.5) * 2)
    : isBoneySkater
    ? normT < 0.5
      ? mixHex('#faeadd', '#f7dcc8', normT * 2)
      : mixHex('#f7dcc8', '#f4c8c8', (normT - 0.5) * 2)
    : isFlappingCyclist
    ? normT < 0.5
      ? mixHex('#fae1cc', '#f6cdb4', normT * 2)
      : mixHex('#f6cdb4', '#f2b8b6', (normT - 0.5) * 2)
    : normT < 0.5
    ? mixHex('#fff1e5', '#fce3d4', normT * 2)
    : mixHex('#fce3d4', '#fad0d4', (normT - 0.5) * 2);

  const skinMid = isMetalRobot
    ? '#94a3b8'
    : isGreenAlien
    ? normT < 0.45
      ? mixHex('#8bc462', '#82be58', normT / 0.45)
      : normT < 0.78
      ? mixHex('#82be58', '#78b44c', (normT - 0.45) / 0.33)
      : mixHex('#78b44c', '#69a240', (normT - 0.78) / 0.22)
    : isBrownSkin
    ? normT < 0.45
      ? mixHex('#b07452', '#b36b50', normT / 0.45)
      : normT < 0.78
      ? mixHex('#b36b50', '#b45a54', (normT - 0.45) / 0.33)
      : mixHex('#b45a54', '#a6454b', (normT - 0.78) / 0.22)
    : hasWartsAndStain
    ? normT < 0.45
      ? mixHex('#e2b89a', '#dfab8e', normT / 0.45)
      : normT < 0.78
      ? mixHex('#dfab8e', '#e19c9d', (normT - 0.45) / 0.33)
      : mixHex('#e19c9d', '#d97e89', (normT - 0.78) / 0.22)
    : isMassiveMuffin
    ? normT < 0.45
      ? mixHex('#e6b696', '#e3a688', normT / 0.45)
      : normT < 0.78
      ? mixHex('#e3a688', '#e29698', (normT - 0.45) / 0.33)
      : mixHex('#e29698', '#d77884', (normT - 0.78) / 0.22)
    : isBoneySkater
    ? normT < 0.45
      ? mixHex('#ecc8ad', '#e8b89b', normT / 0.45)
      : normT < 0.78
      ? mixHex('#e8b89b', '#e7a8ae', (normT - 0.45) / 0.33)
      : mixHex('#e7a8ae', '#de8a98', (normT - 0.78) / 0.22)
    : isFlappingCyclist
    ? normT < 0.45
      ? mixHex('#e6b394', '#e3a386', normT / 0.45)
      : normT < 0.78
      ? mixHex('#e3a386', '#e39396', (normT - 0.45) / 0.33)
      : mixHex('#e39396', '#d87684', (normT - 0.78) / 0.22)
    : isSeniorWhite
    ? normT < 0.45
      ? mixHex('#f1d4be', '#ecc4b0', normT / 0.45)
      : normT < 0.78
      ? mixHex('#ecc4b0', '#f5b0b6', (normT - 0.45) / 0.33)
      : mixHex('#f5b0b6', '#ef8f9d', (normT - 0.78) / 0.22)
    : normT < 0.45
    ? mixHex('#f7c8ad', '#f4b89c', normT / 0.45)
    : normT < 0.78
    ? mixHex('#f4b89c', '#f5a8b0', (normT - 0.45) / 0.33)
    : mixHex('#f5a8b0', '#ee8a98', (normT - 0.78) / 0.22);

  const skinShadow = isMetalRobot
    ? '#475569'
    : isGreenAlien
    ? normT < 0.45
      ? mixHex('#568d39', '#4d8232', normT / 0.45)
      : mixHex('#4d8232', '#3d6b26', (normT - 0.45) / 0.55)
    : isBrownSkin
    ? normT < 0.45
      ? mixHex('#854e32', '#8a4434', normT / 0.45)
      : mixHex('#8a4434', '#7b3135', (normT - 0.45) / 0.55)
    : isSeniorWhite
    ? normT < 0.45
      ? mixHex('#d8ab90', '#da9688', normT / 0.45)
      : mixHex('#da9688', '#cd6878', (normT - 0.45) / 0.55)
    : isMassiveMuffin
    ? normT < 0.45
      ? mixHex('#cc8f70', '#ce7d76', normT / 0.45)
      : mixHex('#ce7d76', '#bd5868', (normT - 0.45) / 0.55)
    : isBoneySkater
    ? normT < 0.45
      ? mixHex('#cfa386', '#cf8d84', normT / 0.45)
      : mixHex('#cf8d84', '#bf6878', (normT - 0.45) / 0.55)
    : isFlappingCyclist
    ? normT < 0.45
      ? mixHex('#c48666', '#c67470', normT / 0.45)
      : mixHex('#c67470', '#b45364', (normT - 0.45) / 0.55)
    : normT < 0.45
    ? mixHex('#e2a384', '#e48d84', normT / 0.45)
    : mixHex('#e48d84', '#d16578', (normT - 0.45) / 0.55);

  // Soft, muted contour lines (or cold steel edge for Br0d1e)
  const skinOutline = isMetalRobot
    ? 'rgba(30, 41, 59, 0.92)'
    : isGreenAlien
    ? normT > 0.72
      ? 'rgba(34, 72, 22, 0.76)'
      : 'rgba(42, 82, 28, 0.68)'
    : isBrownSkin
    ? normT > 0.72
      ? 'rgba(78, 28, 30, 0.72)'
      : 'rgba(66, 34, 20, 0.64)'
    : normT > 0.72
    ? 'rgba(148, 56, 72, 0.68)'
    : 'rgba(138, 88, 66, 0.58)';

  const cleftGap = motion.cleftGap;
  const cheekSpreadShift = motion.cheekSpreadShift;

  // Seamless upper waist / lower back torso taper driven by Adaptable Ass Engine anatomy
  const waistSpread = anatomy.waistSpread;
  if (isMetalRobot) {
    ctx.save();
    const chassisGrad = ctx.createLinearGradient(buttCX - 70, buttCY - 86, buttCX + 70, buttCY - 40);
    chassisGrad.addColorStop(0, '#64748b');
    chassisGrad.addColorStop(0.25, '#e2e8f0');
    chassisGrad.addColorStop(0.5, '#cbd5e1');
    chassisGrad.addColorStop(0.75, '#f1f5f9');
    chassisGrad.addColorStop(1, '#475569');
    ctx.fillStyle = chassisGrad;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(buttCX - 66, buttCY - 86, 132, 44, [10, 10, 4, 4]);
    ctx.fill();
    ctx.stroke();

    // Retro-futuristic cooling louvers & glowing tension LED bar on lower robot backplate
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    [-44, -36, -28, 28, 36, 44].forEach((vx) => {
      ctx.beginPath();
      ctx.moveTo(buttCX + vx, buttCY - 78);
      ctx.lineTo(buttCX + vx, buttCY - 58);
      ctx.stroke();
    });

    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(buttCX - 18, buttCY - 77, 36, 13, 3);
    ctx.fill();
    ctx.stroke();

    const ledCol = tension > 75 ? '#f43f5e' : tension > 42 ? '#fbbf24' : '#38bdf8';
    ctx.fillStyle = ledCol;
    for (let b = 0; b < 4; b++) {
      ctx.globalAlpha = b / 4 <= normT + 0.2 ? 0.95 : 0.22;
      ctx.fillRect(buttCX - 14 + b * 7.5, buttCY - 73.5, 5.5, 6);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  } else {
    const rightTripleExtra = hasConjoinedTwin ? 26 : 0;
    const waistGrad = ctx.createLinearGradient(buttCX, buttCY - 88, buttCX, buttCY - 32);
    waistGrad.addColorStop(0, skinMid);
    waistGrad.addColorStop(0.5, skinTop);
    waistGrad.addColorStop(1, skinMid);
    ctx.fillStyle = waistGrad;
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(buttCX - (54 + waistSpread) - cheekSpreadShift * 0.25, buttCY - 86);
    ctx.quadraticCurveTo(
      buttCX - (58 + waistSpread) - cheekSpreadShift * 0.35,
      buttCY - 62,
      buttCX - (68 + waistSpread) - cheekSpreadShift * 0.45,
      buttCY - 44
    );
    ctx.lineTo(buttCX + (68 + waistSpread + rightTripleExtra) + cheekSpreadShift * 0.45, buttCY - 44);
    ctx.quadraticCurveTo(
      buttCX + (58 + waistSpread + rightTripleExtra * 0.85) + cheekSpreadShift * 0.35,
      buttCY - 62,
      buttCX + (54 + waistSpread + rightTripleExtra * 0.65) + cheekSpreadShift * 0.25,
      buttCY - 86
    );
    ctx.stroke();
    ctx.closePath();
    ctx.fill();
  }

  // Fat Jackson: Seat-moulded semi-muffin hip swells cupping around the curved porcelain rim (not blotting it out)
  if (isMassiveMuffin) {
    ctx.fillStyle = 'rgba(72, 42, 28, 0.26)';
    ctx.beginPath();
    ctx.ellipse(buttCX, buttCY + 14, 136 + cheekSpreadShift * 0.55, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle semi-muffin side cushions hugging just around the outer rim contour
    ([-1, 1] as const).forEach((mSide) => {
      const mBounce = mSide === -1 ? leftSlapBounce : rightSlapBounce;
      const rimEdgeX = buttCX + mSide * (124 + cheekSpreadShift * 0.45 + mBounce * 0.4);
      const lobeGrad = ctx.createRadialGradient(
        rimEdgeX - mSide * 10,
        buttCY - 8,
        6,
        rimEdgeX,
        buttCY - 2,
        34
      );
      lobeGrad.addColorStop(0, skinTop);
      lobeGrad.addColorStop(0.65, skinMid);
      lobeGrad.addColorStop(1, skinShadow);
      ctx.fillStyle = lobeGrad;
      ctx.strokeStyle = skinOutline;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(buttCX + mSide * 86, buttCY - 26);
      ctx.bezierCurveTo(
        buttCX + mSide * 134,
        buttCY - 26,
        buttCX + mSide * 144,
        buttCY - 6,
        buttCX + mSide * 132,
        buttCY + 10
      );
      ctx.bezierCurveTo(
        buttCX + mSide * 124,
        buttCY + 18,
        buttCX + mSide * 102,
        buttCY + 15,
        buttCX + mSide * 84,
        buttCY + 8
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Seat-rim contact indentation shadow where flesh moulds against porcelain edge
      ctx.strokeStyle = 'rgba(116, 62, 46, 0.36)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(buttCX + mSide * 98, buttCY + 8);
      ctx.quadraticCurveTo(buttCX + mSide * 119, buttCY + 13, buttCX + mSide * 131, buttCY + 5);
      ctx.stroke();
    });
  }

  const drawSculptedCheek = (side: -1 | 1) => {
    const bounce = isMetalRobot ? 0 : side === -1 ? leftSlapBounce : rightSlapBounce;
    const flapOffset = side === -1 ? leftCyclistFlap : rightCyclistFlap;
    const isSlappedCheek = (side === -1 && slapSide === 'left') || (side === 1 && slapSide === 'right');

    // BR0D1E: Squarish, solid retro-futuristic brushed-steel cheek plates (ZERO BUDGE on slaps!)
    if (isMetalRobot) {
      const boxLeft = side === -1 ? buttCX - 90 : buttCX + 6;
      const boxTop = buttCY - 58;
      const boxW = 84;
      const boxH = 74;

      ctx.save();

      // Brushed metal steel plate gradient
      const metalGrad = ctx.createLinearGradient(boxLeft, boxTop, boxLeft + boxW, boxTop + boxH);
      metalGrad.addColorStop(0, isSlappedCheek && isFlushedBySlap ? '#e0f2fe' : '#e2e8f0');
      metalGrad.addColorStop(0.28, '#cbd5e1');
      metalGrad.addColorStop(0.55, isSlappedCheek && isFlushedBySlap ? '#bae6fd' : '#94a3b8');
      metalGrad.addColorStop(1, '#475569');

      ctx.fillStyle = metalGrad;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.roundRect(boxLeft, boxTop, boxW, boxH, side === -1 ? [14, 7, 7, 14] : [7, 14, 14, 7]);
      ctx.fill();
      ctx.stroke();

      // Inner recessed retro panel bevel frame
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(boxLeft + 6, boxTop + 6, boxW - 12, boxH - 12, 6);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(boxLeft + 7.5, boxTop + 7.5, boxW - 15, boxH - 15, 5);
      ctx.stroke();

      // Diagonal brushed-chrome specular bar
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(boxLeft + 2, boxTop + 2, boxW - 4, boxH - 4, 8);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.moveTo(boxLeft + 14, boxTop);
      ctx.lineTo(boxLeft + 34, boxTop);
      ctx.lineTo(boxLeft + 18, boxTop + boxH);
      ctx.lineTo(boxLeft - 2, boxTop + boxH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Retro-futuristic horizontal seam & corner hex rivets
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(boxLeft + 8, boxTop + 34);
      ctx.lineTo(boxLeft + boxW - 8, boxTop + 34);
      ctx.stroke();

      [
        [boxLeft + 11, boxTop + 11],
        [boxLeft + boxW - 11, boxTop + 11],
        [boxLeft + 11, boxTop + boxH - 11],
        [boxLeft + boxW - 11, boxTop + boxH - 11]
      ].forEach(([rx, ry]) => {
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(rx, ry, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      // Small glowing retro diagnostic LED dot on outer corner
      ctx.fillStyle = tension > 74 ? '#f43f5e' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(side === -1 ? boxLeft + 20 : boxLeft + boxW - 20, boxTop + 22, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Cold icy-blue handprint frost smudge & metallic spark rays when slapped (cheek NEVER moves!)
      if (isSlappedCheek && slapHandprintAlpha > 0.03) {
        const slapCX = boxLeft + boxW * 0.5;
        const slapCY = boxTop + boxH * 0.45;
        ctx.save();
        ctx.translate(slapCX, slapCY);
        ctx.rotate(side * -0.22);
        ctx.globalAlpha = slapHandprintAlpha * 0.72;
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.ellipse(0, 4, 10, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        [-9, -3.5, 2, 7.5].forEach((fx, idx) => {
          ctx.beginPath();
          ctx.ellipse(fx, -9 - (idx === 1 || idx === 2 ? 2 : 0), 2.4, 6, fx * 0.03, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.beginPath();
        ctx.ellipse(-12 * side, 2, 5.5, 2.5, side * -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (slapElapsedSec < 0.28) {
          const rayAlpha = 1 - slapElapsedSec / 0.28;
          ctx.save();
          ctx.translate(slapCX, slapCY);
          ctx.strokeStyle = `rgba(56, 189, 248, ${rayAlpha})`;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          for (let r = 0; r < 6; r++) {
            const ang = (r * Math.PI) / 3 + 0.3;
            const r1 = 18 + slapElapsedSec * 35;
            const r2 = 30 + slapElapsedSec * 55;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
            ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      ctx.restore();
      return;
    }

    // Parametric cheek geometry driven by Adaptable Ass Engine anatomy + live motion deformation
    const flabWidthExtra = anatomy.widthOffset;
    const flabDropExtra = anatomy.dropOffset;
    const cheekIndent = side === -1 ? motion.leftSlapIndent : motion.rightSlapIndent;
    const breezeX = motion.breezeSwayX;
    const breezeY = motion.breezeSwayY;

    const cx =
      buttCX +
      side *
        (32 +
          anatomy.centerSpreadOffset +
          cheekSpreadShift +
          bounce * 0.85) +
      breezeX * 0.35;
    const hipTopX =
      buttCX +
      side * (58 + anatomy.hipTopOffset + cheekSpreadShift * 0.45 - motion.clenchIn * 0.25);
    const outerMidX =
      buttCX +
      side *
        (89 +
          flabWidthExtra +
          motion.strainBulge -
          cheekIndent * 0.65 +
          cheekSpreadShift * 0.9 +
          bounce +
          flapOffset * 0.72 +
          (isFarting ? fartFlutter * 0.6 : 0)) +
      breezeX * 0.62;
    const lowerApexX = cx + side * anatomy.lowerApexOffset + breezeX * 1.18;
    const innerCleftX = buttCX + side * (cleftGap + bounce * 0.15);
    const innerCleftBottomX = innerCleftX + side * 8 + breezeX * 0.88;

    const topY = buttCY - 70;
    const hipY = buttCY - (55 + (anatomy.upperFullness - 1) * 14);
    const midY =
      buttCY -
      16 +
      Math.max(0, flabDropExtra * 0.22) +
      Math.abs(bounce) * 0.35 +
      flapOffset * 0.25 +
      breezeY * 0.42;
    const bottomY =
      buttCY +
      16 +
      flabDropExtra +
      bounce * 0.45 +
      Math.abs(flapOffset) * 0.55 +
      breezeY * 1.05;
    const cleftMidY = buttCY - 16;

    // Tina-Mae: One thick overhanging sub-fold flap under each cheek that flaps like a bird's wing
    if (hasCheekFlab) {
      const hingeX = innerCleftBottomX + side * 8;
      const hingeY = bottomY - 12;
      const wingSpan = 78 + flabWidthExtra * 0.34;
      const wingDepth = 26;
      const wingRot = -side * motion.wingFlapAngle;
      const wingLiftY = -motion.wingFlapLift * 0.32;

      ctx.save();
      ctx.translate(hingeX, hingeY);
      ctx.rotate(wingRot);

      // Soft cast shadow beneath the flapping wing onto the porcelain seat
      ctx.fillStyle = 'rgba(72, 42, 28, 0.2)';
      ctx.beginPath();
      ctx.ellipse(side * (wingSpan * 0.48), wingDepth * 0.56 + 4, wingSpan * 0.5, 9, side * 0.08, 0, Math.PI * 2);
      ctx.fill();

      const wingGrad = ctx.createRadialGradient(
        side * (wingSpan * 0.38),
        6 + wingLiftY * 0.3,
        6,
        side * (wingSpan * 0.48),
        10,
        wingSpan * 0.85
      );
      wingGrad.addColorStop(0, skinTop);
      wingGrad.addColorStop(0.55, skinMid);
      wingGrad.addColorStop(1, skinShadow);

      ctx.fillStyle = wingGrad;
      ctx.strokeStyle = skinOutline;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.bezierCurveTo(
        side * (wingSpan * 0.35),
        -7,
        side * (wingSpan * 0.84),
        -5 + wingLiftY * 0.55,
        side * wingSpan,
        4 + wingLiftY
      );
      ctx.bezierCurveTo(
        side * (wingSpan * 1.05),
        wingDepth * 0.72 + wingLiftY,
        side * (wingSpan * 0.64),
        wingDepth + 6 + wingLiftY * 0.45,
        side * (wingSpan * 0.26),
        wingDepth - 2
      );
      ctx.bezierCurveTo(
        side * (wingSpan * 0.1),
        wingDepth - 5,
        side * 2,
        10,
        0,
        -4
      );
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Warm underside bounce light + heavy sub-fold crease tuck shadow
      ctx.strokeStyle = 'rgba(255, 242, 224, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(side * (wingSpan * 0.24), wingDepth - 5);
      ctx.quadraticCurveTo(
        side * (wingSpan * 0.62),
        wingDepth + 2 + wingLiftY * 0.4,
        side * (wingSpan * 0.9),
        10 + wingLiftY * 0.85
      );
      ctx.stroke();

      ctx.strokeStyle = 'rgba(132, 72, 56, 0.48)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(side * 4, 2);
      ctx.quadraticCurveTo(
        side * (wingSpan * 0.44),
        12 + wingLiftY * 0.25,
        side * (wingSpan * 0.78),
        6 + wingLiftY * 0.65
      );
      ctx.stroke();

      ctx.restore();
    }

    const traceCheekOutline = (closeBackToTop: boolean) => {
      ctx.beginPath();
      if (closeBackToTop) {
        ctx.moveTo(buttCX, topY + 12);
        ctx.quadraticCurveTo(buttCX + side * 26, topY - 2, hipTopX, hipY);
      } else {
        ctx.moveTo(hipTopX - side * 3, hipY - 5);
      }
      ctx.bezierCurveTo(
        hipTopX + side * (isBoneySkater ? 10 : Math.round(28 * anatomy.upperFullness)),
        hipY + 12,
        outerMidX + side * (isBoneySkater ? 2 : Math.round(6 * anatomy.upperFullness)),
        midY - (isMassiveMuffin ? 18 : 12),
        outerMidX,
        midY
      );
      if (isMassiveMuffin) {
        // Seat-moulded flatter lower profile: compresses squarely onto porcelain contour & bulges into space around rim
        ctx.bezierCurveTo(
          outerMidX + side * 4,
          bottomY - 12,
          lowerApexX + side * 26,
          bottomY - 3,
          innerCleftBottomX,
          bottomY - 8
        );
      } else {
        ctx.bezierCurveTo(
          outerMidX - side * 2 + breezeX * 0.3,
          bottomY + Math.round(5 * anatomy.lowerRoundness),
          lowerApexX + side * (isBoneySkater ? 12 : Math.round(23 * anatomy.lowerRoundness)),
          bottomY + Math.round(9 * anatomy.lowerRoundness),
          innerCleftBottomX,
          bottomY - 4
        );
      }
      ctx.bezierCurveTo(
        innerCleftX + side * 2 + breezeX * 0.45,
        bottomY - 10,
        innerCleftX + breezeX * 0.12,
        cleftMidY + 8,
        innerCleftX,
        closeBackToTop ? cleftMidY : cleftMidY - 8
      );
      if (closeBackToTop) {
        ctx.closePath();
      }
    };

    const grad = ctx.createRadialGradient(
      cx - side * 4,
      buttCY - 30,
      9,
      cx,
      buttCY - 12,
      isMassiveMuffin || hasCheekFlab ? 96 : isBoneySkater ? 44 : 66
    );
    grad.addColorStop(0, skinTop);
    grad.addColorStop(
      0.58,
      isSlappedCheek && isFlushedBySlap
        ? isGreenAlien
          ? '#a6dc68'
          : isBrownSkin
          ? '#be6b64'
          : '#f7b9c2'
        : skinMid
    );
    grad.addColorStop(
      1,
      isSlappedCheek && isFlushedBySlap
        ? isGreenAlien
          ? '#659e3c'
          : isBrownSkin
          ? '#923d42'
          : '#e58697'
        : skinShadow
    );

    ctx.fillStyle = grad;
    ctx.strokeStyle = skinOutline;
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Fill cheek mass + internal volumetric layers (subsurface bounce light, cleft depth, traveling slap ripples)
    traceCheekOutline(true);
    ctx.fill();

    ctx.save();
    traceCheekOutline(true);
    ctx.clip();

    // Warm porcelain bounce rim light along the underside of the cheek
    if (anatomy.subsurfaceStrength > 0.1) {
      const bounceAlpha = 0.24 * anatomy.subsurfaceStrength;
      const bounceGrad = ctx.createLinearGradient(cx, bottomY - 18, cx, bottomY + 10);
      bounceGrad.addColorStop(0, 'rgba(255, 248, 238, 0)');
      bounceGrad.addColorStop(
        1,
        isGreenAlien
          ? `rgba(218, 248, 175, ${bounceAlpha})`
          : `rgba(255, 242, 224, ${bounceAlpha})`
      );
      ctx.fillStyle = bounceGrad;
      ctx.fillRect(buttCX - 180, bottomY - 22, 360, 42);
    }

    // Traveling Surface Compression Ripple Waves (prominent on Big Pete's firmer cheeks when slapped!)
    const slapOriginX = cx + side * 4 + bounce * 0.25;
    const slapOriginY = buttCY - 20 + bounce * 0.25;
    if (isSlappedCheek && motion.rippleActive && motion.rippleStrength > 0.04) {
      const maxWaveR = 82;
      const ringCount = Math.max(1, motion.rippleRingCount);
      for (let rIdx = 0; rIdx < ringCount; rIdx++) {
        const ringDelay = rIdx * 0.17;
        const localT = motion.rippleProgress * motion.rippleSpeed - ringDelay;
        if (localT <= 0.02 || localT >= 1.15) continue;

        const normR = Math.min(1, localT / 1.15);
        const radius = 10 + normR * maxWaveR;
        const ringFade = Math.sin(normR * Math.PI) * Math.min(1, motion.rippleStrength);
        if (ringFade <= 0.03) continue;

        // Inner compression shadow trough
        ctx.strokeStyle = isBrownSkin
          ? `rgba(56, 24, 14, ${0.34 * ringFade})`
          : isGreenAlien
          ? `rgba(42, 78, 22, ${0.32 * ringFade})`
          : `rgba(148, 66, 58, ${0.36 * ringFade})`;
        ctx.lineWidth = Math.max(1.4, (4.2 - rIdx * 0.8) * Math.min(1.2, motion.rippleStrength));
        ctx.beginPath();
        for (let aStep = 0; aStep <= 24; aStep++) {
          const ang = (aStep / 24) * Math.PI * 2;
          const wobbleR = radius + Math.sin(ang * 4 + localT * 10) * 1.4 * ringFade;
          const px = slapOriginX + Math.cos(ang) * wobbleR * 1.08;
          const py = slapOriginY + Math.sin(ang) * wobbleR * 0.86;
          if (aStep === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        // Trailing sunlit skin crest shimmer
        ctx.strokeStyle = `rgba(255, 248, 238, ${0.42 * ringFade})`;
        ctx.lineWidth = Math.max(1.0, 2.4 - rIdx * 0.5);
        ctx.beginPath();
        ctx.ellipse(
          slapOriginX,
          slapOriginY,
          Math.max(4, (radius - 3.2) * 1.08),
          Math.max(4, (radius - 3.2) * 0.86),
          side * 0.14,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
    }
    ctx.restore();

    // Soft outer cheek contour stroke (no harsh heavy border)
    traceCheekOutline(false);
    ctx.stroke();

    // Soft Ambient Occlusion Under Lower Cheek Curve
    ctx.strokeStyle = isBrownSkin ? 'rgba(66, 34, 20, 0.24)' : 'rgba(138, 86, 66, 0.22)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(outerMidX - side * 14, bottomY - 2);
    ctx.quadraticCurveTo(lowerApexX + side * 8, bottomY + 7, innerCleftX + side * 10, bottomY - 5);
    ctx.stroke();

    // Inner Cleft Y-Crease Shadow
    ctx.strokeStyle = isBrownSkin
      ? 'rgba(58, 28, 16, 0.48)'
      : tension > 78
      ? 'rgba(156, 56, 72, 0.46)'
      : 'rgba(142, 86, 66, 0.38)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(buttCX, buttCY - 46);
    ctx.quadraticCurveTo(
      buttCX + side * (2 + totalSpread * 0.2),
      buttCY - 30,
      innerCleftX,
      cleftMidY - 4
    );
    ctx.stroke();

    // Wet Sheen Specular Crescent on Cheek Crest (crisper on firm cheeks like Big Pete, softer on crepey/boney)
    const sheenAlphaBase = isBrownSkin ? 0.24 : isSeniorWhite ? 0.3 : 0.34 + anatomy.specularCrispness * 0.2;
    ctx.fillStyle = `rgba(255, 250, 244, ${sheenAlphaBase.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(
      cx - side * 2,
      buttCY - 28 + bounce * 0.2,
      hasCheekFlab ? 28 : isMassiveMuffin ? 25 : isBoneySkater ? 12 : 19 + anatomy.specularCrispness * 2,
      hasCheekFlab ? 14 : isBoneySkater ? 7 : 10.5 + (1 - anatomy.specularCrispness) * 2.5,
      side * 0.25,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Soft Secondary Rim Sheen on Lower Curve
    ctx.strokeStyle = isBrownSkin ? 'rgba(255, 228, 204, 0.2)' : 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx + side * 12, buttCY - 8, isBoneySkater ? 14 : 22, side === -1 ? Math.PI * 0.55 : Math.PI * 0.1, side === -1 ? Math.PI * 0.9 : Math.PI * 0.45);
    ctx.stroke();

    // SKIN VARIANT 1: Big Pete — Dense, Fine, Pube-Like Groomed Sasquatch Coat (hairs shiver on ripple wave!)
    if (hasCheekHair) {
      ctx.save();
      traceCheekOutline(true);
      ctx.clip();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const cols = 12;
      const rows = 12;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const n1 = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
          const r1 = n1 - Math.floor(n1);
          const n2 = Math.sin(idx * 93.9898 + 19.173) * 28411.192;
          const r2 = n2 - Math.floor(n2);
          const n3 = Math.sin(idx * 41.7321 + 61.509) * 19283.731;
          const r3 = n3 - Math.floor(n3);

          const u = (c + 0.2 + r1 * 0.65) / cols; // 0 (inner) -> 1 (outer)
          const v = (r + 0.2 + r2 * 0.65) / rows; // 0 (top) -> 1 (bottom)

          // Well-groomed Sasquatch boundary: dense inside the rounded cheek cushion, cleanly trimmed near edges
          const normU = (u - 0.46) / 0.46;
          const normV = (v - 0.5) / 0.48;
          if (normU * normU + normV * normV > 1.06) continue;

          let hx = buttCX + side * (11 + u * 72 + bounce * (0.35 + u * 0.45));
          let hy = buttCY - 55 + v * 68 + bounce * 0.25;

          if (isSlappedCheek && motion.rippleActive) {
            const distFromImpact = Math.hypot(hx - slapOriginX, hy - slapOriginY);
            const waveFront = motion.rippleProgress * motion.rippleSpeed * 82;
            const prox = Math.exp(-Math.pow((distFromImpact - waveFront) / 16, 2));
            const rippleKick =
              Math.sin(distFromImpact * 0.24 - motion.rippleProgress * 16) *
              2.2 *
              prox *
              motion.rippleStrength;
            hx += rippleKick * side;
            hy += rippleKick * 0.55;
          }

          // Fine, wiry, curly pube-like S-loops flowing gently with groomed Sasquatch contour
          const len = 5.4 + r3 * 4.2;
          const flowAngle =
            side === -1
              ? Math.PI - (0.38 - v * 0.72 + (r1 - 0.5) * 0.45)
              : 0.38 - v * 0.72 + (r1 - 0.5) * 0.45;
          const dx = Math.cos(flowAngle) * len;
          const dy = Math.sin(flowAngle) * len;
          const curlDir = (idx % 2 === 0 ? 1 : -1) * (2.6 + r2 * 2.1);

          ctx.strokeStyle =
            idx % 5 === 0
              ? 'rgba(34, 17, 8, 0.74)'
              : idx % 3 === 0
              ? 'rgba(52, 27, 13, 0.64)'
              : idx % 7 === 0
              ? 'rgba(92, 54, 28, 0.46)'
              : 'rgba(66, 36, 17, 0.56)';
          ctx.lineWidth = 0.62 + r3 * 0.34;

          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.bezierCurveTo(
            hx + dx * 0.3 - dy * 0.38 * (curlDir * 0.45),
            hy + dy * 0.3 + dx * 0.38 * (curlDir * 0.45),
            hx + dx * 0.72 + dy * 0.42 * (curlDir * 0.45),
            hy + dy * 0.72 - dx * 0.42 * (curlDir * 0.45),
            hx + dx,
            hy + dy
          );
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // SKIN VARIANT 2 & 3: Ol' Nancy (Deep Sagging Folds & Crepey Wrinkles swaying in summer's breeze) & Bubba Joe (Wrinkles)
    if (hasWrinkles) {
      ctx.save();
      ctx.lineCap = 'round';
      const wrinkleShadow = isBrownSkin ? 'rgba(58, 28, 16, 0.46)' : 'rgba(130, 82, 62, 0.5)';
      const wrinkleSheen = isBrownSkin ? 'rgba(232, 180, 140, 0.22)' : 'rgba(255, 252, 246, 0.56)';
      const arcs = isSeniorWhite
        ? [
            { rx: -6, ry: -44, w: 22, curve: 5, sw: 0.15 },
            { rx: 14, ry: -35, w: 26, curve: 7, sw: 0.24 },
            { rx: -4, ry: -24, w: 32, curve: 9, sw: 0.36 },
            { rx: 4, ry: -11, w: 38, curve: 12, sw: 0.52 },
            { rx: -2, ry: 3, w: 40, curve: 14, sw: 0.68 },
            { rx: 6, ry: 16, w: 36, curve: 15, sw: 0.85 },
            { rx: 10, ry: 27, w: 30, curve: 13, sw: 1.0 },
            { rx: 24, ry: -18, w: 20, curve: 8, sw: 0.45 },
            { rx: -10, ry: 9, w: 18, curve: 9, sw: 0.78 }
          ]
        : [
            { rx: 0, ry: -24, w: 24, curve: 6, sw: 0 },
            { rx: 6, ry: -12, w: 30, curve: 8, sw: 0 },
            { rx: 10, ry: 2, w: 28, curve: 9, sw: 0 },
            { rx: -4, ry: -38, w: 18, curve: 4, sw: 0 },
            { rx: 20, ry: -28, w: 16, curve: 5, sw: 0 }
          ];
      for (let w = 0; w < arcs.length; w++) {
        const a = arcs[w];
        const x1 = cx + side * (a.rx - 14) + breezeX * a.sw;
        const x2 = cx + side * (a.rx + a.w - 14) + breezeX * a.sw;
        const y0 = buttCY + a.ry + bounce * 0.3 + breezeY * a.sw;
        const cpx = (x1 + x2) / 2 + breezeX * (a.sw * 0.16);
        const cpy = y0 + a.curve;

        ctx.strokeStyle = wrinkleShadow;
        ctx.lineWidth = isSeniorWhite ? 1.75 : 1.45;
        ctx.beginPath();
        ctx.moveTo(x1, y0);
        ctx.quadraticCurveTo(cpx, cpy, x2, y0 + (isSeniorWhite ? 3.5 : 2));
        ctx.stroke();

        ctx.strokeStyle = wrinkleSheen;
        ctx.lineWidth = isSeniorWhite ? 1.15 : 0.95;
        ctx.beginPath();
        ctx.moveTo(x1, y0 + 1.6);
        ctx.quadraticCurveTo(cpx, cpy + 1.6, x2, y0 + (isSeniorWhite ? 5.0 : 3.4));
        ctx.stroke();
      }

      // Extra vertical papery sag drapes + pendulous swaying lower skin pouch on Ol' Nancy
      if (isSeniorWhite) {
        ctx.strokeStyle = 'rgba(130, 82, 62, 0.38)';
        ctx.lineWidth = 1.4;
        [
          [cx - side * 8, buttCY - 28, cx - side * 12 + breezeX * 0.72, buttCY + 2 + breezeY * 0.65],
          [cx + side * 6, buttCY - 20, cx + side * 2 + breezeX * 0.85, buttCY + 14 + breezeY * 0.8],
          [cx + side * 20, buttCY - 16, cx + side * 18 + breezeX * 0.9, buttCY + 18 + breezeY * 0.85],
          [outerMidX - side * 20, midY - 4, outerMidX - side * 26 + breezeX * 0.45, bottomY - 12]
        ].forEach(([vx1, vy1, vx2, vy2]) => {
          ctx.beginPath();
          ctx.moveTo(vx1, vy1 + bounce * 0.25);
          ctx.quadraticCurveTo((vx1 + vx2) / 2 + side * 4 + breezeX * 0.2, (vy1 + vy2) / 2, vx2, vy2 + bounce * 0.3);
          ctx.stroke();
        });

        // Pendulous sagging lower skin pouch line near bottom rim (sways like fabric in a light summer breeze)
        ctx.strokeStyle = 'rgba(122, 74, 54, 0.52)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(innerCleftBottomX, bottomY - 9);
        ctx.quadraticCurveTo(cx + side * 4 + breezeX * 0.9, bottomY + 7, outerMidX - side * 12, bottomY - 7);
        ctx.stroke();
      }
      ctx.restore();
    }

    // SKIN VARIANT 4: Tina-Mae — Extra-Wide Flabby Saddlebags, Deep Horizontal Rolls & Dimples
    if (hasCheekFlab) {
      ctx.save();
      ctx.lineCap = 'round';
      const flabStartX = cx - side * 16;
      const flabEndX = outerMidX - side * 10;
      const flabY = bottomY - 9;
      ctx.strokeStyle = 'rgba(142, 84, 66, 0.48)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(flabStartX, flabY - 2);
      ctx.quadraticCurveTo((flabStartX + flabEndX) / 2, flabY + 11, flabEndX, flabY - 4);
      ctx.stroke();

      // Secondary upper roll overhang crease for extra flabbiness
      const hipRollStartX = outerMidX - side * 42;
      const hipRollEndX = outerMidX - side * 4;
      const hipRollY = midY + 4;
      ctx.strokeStyle = 'rgba(142, 84, 66, 0.4)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(hipRollStartX, hipRollY - 8);
      ctx.quadraticCurveTo(outerMidX - side * 18, hipRollY + 7, hipRollEndX, hipRollY - 2);
      ctx.stroke();

      const midFlabStartX = cx - side * 4;
      const midFlabEndX = outerMidX - side * 16;
      ctx.strokeStyle = 'rgba(142, 84, 66, 0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(midFlabStartX, buttCY - 2 + bounce * 0.25);
      ctx.quadraticCurveTo((midFlabStartX + midFlabEndX) / 2, buttCY + 8 + bounce * 0.28, midFlabEndX, buttCY - 1 + bounce * 0.25);
      ctx.stroke();

      // Upper outer saddlebag dimples & soft stretch dimples
      ctx.strokeStyle = 'rgba(148, 86, 66, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx + side * 32, buttCY - 12 + bounce * 0.25, 4.8, 0.25 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + side * 12, buttCY + 4 + bounce * 0.3, 3.8, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + side * 52, buttCY - 20 + bounce * 0.25, 4.2, 0.2 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + side * 26, buttCY + 14 + bounce * 0.3, 3.6, 0.22 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // SKIN VARIANT 5: Norman the Nomad — Shit Stain Smears + Raised Warts on Cheeks
    if (hasWartsAndStain) {
      ctx.save();

      // Dried fecal smear on lower-inner cheek (prominent main smear on right cheek, smudge on left)
      const stainX = cx + side * 6;
      const stainY = buttCY + 1 + bounce * 0.3;

      if (side === 1) {
        // Soft brownish-umber stain halo
        ctx.fillStyle = 'rgba(116, 72, 38, 0.42)';
        ctx.beginPath();
        ctx.ellipse(stainX + 4, stainY - 2, 23, 13, 0.22, 0, Math.PI * 2);
        ctx.fill();

        // Main crusty dried shit stain smear
        ctx.fillStyle = 'rgba(92, 52, 22, 0.76)';
        ctx.beginPath();
        ctx.moveTo(stainX - 14, stainY - 8);
        ctx.bezierCurveTo(stainX - 2, stainY - 17, stainX + 18, stainY - 12, stainX + 22, stainY - 1);
        ctx.bezierCurveTo(stainX + 24, stainY + 9, stainX + 10, stainY + 14, stainX - 4, stainY + 10);
        ctx.bezierCurveTo(stainX - 14, stainY + 7, stainX - 18, stainY - 2, stainX - 14, stainY - 8);
        ctx.closePath();
        ctx.fill();

        // Darker crusted smudge streaks + dried splatter flecks
        ctx.strokeStyle = 'rgba(72, 39, 16, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(stainX - 8, stainY - 3);
        ctx.quadraticCurveTo(stainX + 4, stainY - 7, stainX + 15, stainY + 1);
        ctx.moveTo(stainX - 3, stainY + 5);
        ctx.quadraticCurveTo(stainX + 7, stainY + 7, stainX + 16, stainY + 3);
        ctx.stroke();

        ctx.fillStyle = 'rgba(92, 52, 22, 0.78)';
        [
          [stainX + 25, stainY - 7, 2.3],
          [stainX + 29, stainY + 1, 1.5],
          [stainX + 9, stainY - 17, 1.8]
        ].forEach(([fx, fy, fr]) => {
          ctx.beginPath();
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        // Complementary lower-inner smudge & flecks on left cheek
        ctx.fillStyle = 'rgba(104, 60, 28, 0.62)';
        ctx.beginPath();
        ctx.ellipse(stainX + 4, stainY + 4, 13, 7.5, -0.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(72, 39, 16, 0.64)';
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(stainX + 11, stainY + 2);
        ctx.quadraticCurveTo(stainX + 2, stainY + 7, stainX - 6, stainY + 4);
        ctx.stroke();

        ctx.fillStyle = 'rgba(96, 55, 24, 0.72)';
        ctx.beginPath();
        ctx.arc(stainX - 12, stainY + 2, 1.9, 0, Math.PI * 2);
        ctx.arc(stainX - 8, stainY - 6, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pronounced raised cauliflower warts scattered asymmetrically across both cheeks
      const wartSpecs: Array<[number, number, number, boolean]> =
        side === -1
          ? [
              [-15, -31, 6.8, true],
              [-4, -22, 4.4, false],
              [-30, -8, 6.2, false],
              [7, -12, 4.8, false],
              [-13, 9, 5.4, true]
            ]
          : [
              [16, -32, 6.6, true],
              [6, -24, 4.2, false],
              [30, -14, 5.9, false],
              [-8, -36, 4.6, false],
              [24, 9, 5.2, false]
            ];

      wartSpecs.forEach(([ox, oy, wr, hasHair]) => {
        const wx = cx + ox + bounce * 0.35;
        const wy = buttCY + oy + bounce * 0.25;

        // Thick elevated cast shadow under wart
        ctx.fillStyle = 'rgba(62, 32, 16, 0.42)';
        ctx.beginPath();
        ctx.ellipse(wx + 1.4, wy + 2.4, wr * 1.18, wr * 0.96, 0, 0, Math.PI * 2);
        ctx.fill();

        // Craggy bumpy cauliflower wart silhouette
        const wartGrad = ctx.createRadialGradient(wx - wr * 0.25, wy - wr * 0.25, wr * 0.15, wx, wy, wr * 1.1);
        wartGrad.addColorStop(0, '#c89b72');
        wartGrad.addColorStop(0.55, '#9d6a49');
        wartGrad.addColorStop(1, '#684029');
        ctx.fillStyle = wartGrad;
        ctx.strokeStyle = '#472a19';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const lobes = 7;
        for (let i = 0; i <= 28; i++) {
          const ang = (i / 28) * Math.PI * 2;
          const bump = 1 + Math.sin(ang * lobes + ox) * 0.14;
          const px = wx + Math.cos(ang) * wr * bump;
          const py = wy + Math.sin(ang) * wr * 0.9 * bump;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Rough raised keratin cap + cluster nodules & dark central pit
        ctx.fillStyle = 'rgba(244, 219, 186, 0.72)';
        ctx.beginPath();
        ctx.arc(wx - wr * 0.26, wy - wr * 0.26, wr * 0.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(72, 42, 24, 0.78)';
        ctx.beginPath();
        ctx.arc(wx + wr * 0.2, wy + wr * 0.14, wr * 0.2, 0, Math.PI * 2);
        ctx.arc(wx - wr * 0.18, wy + wr * 0.28, wr * 0.14, 0, Math.PI * 2);
        ctx.fill();

        if (hasHair) {
          ctx.strokeStyle = 'rgba(42, 24, 12, 0.78)';
          ctx.lineWidth = 1.0;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(wx + wr * 0.1, wy - wr * 0.1);
          ctx.quadraticCurveTo(wx + side * (wr + 3), wy - wr * 0.8, wx + side * (wr + 6), wy - wr * 0.4);
          ctx.stroke();
        }
      });

      ctx.restore();
    }

    // SKIN VARIANT 6: Fat Jackson — Seat-Moulded Flattened Compression Shelves & Semi-Muffin Rim Folds
    if (isMassiveMuffin) {
      ctx.save();
      ctx.lineCap = 'round';
      // Upper hip semi-muffin roll gently cradling the outer seat rim
      ctx.strokeStyle = 'rgba(138, 78, 58, 0.46)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(outerMidX - side * 26, midY - 22);
      ctx.quadraticCurveTo(outerMidX - side * 8, midY - 4, outerMidX - side * 2, midY - 11);
      ctx.stroke();

      // Flat seat-moulded compression crease along bottom porcelain contact line
      ctx.strokeStyle = 'rgba(116, 62, 46, 0.5)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx - side * 10, bottomY - 14);
      ctx.quadraticCurveTo(lowerApexX + side * 6, bottomY - 6, outerMidX - side * 8, bottomY - 13);
      ctx.stroke();

      // Porcelain-contact underside flat highlight where flesh presses against white seat
      ctx.strokeStyle = 'rgba(255, 246, 232, 0.34)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - side * 6, bottomY - 11);
      ctx.quadraticCurveTo(lowerApexX + side * 6, bottomY - 4, outerMidX - side * 10, bottomY - 10);
      ctx.stroke();

      // Secondary lower dimple & squishy crease
      ctx.strokeStyle = 'rgba(138, 80, 62, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx + side * 20, buttCY - 14 + bounce * 0.25, 5.2, 0.2 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - side * 2, buttCY + 2 + bounce * 0.3, 4.2, 0.2 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // SKIN VARIANT 7: Guy Manson — Sculpted Extraterrestrial Green Bum with Bioluminescent Pores & Deep 3D Craters
    if (isGreenAlien) {
      ctx.save();

      // Subtle subsurface chartreuse-aqua alien contour sheen on outer flank
      const sheenGrad = ctx.createRadialGradient(
        cx + side * 14 + bounce * 0.3,
        buttCY - 18 + bounce * 0.2,
        4,
        cx + side * 8,
        buttCY - 12,
        48
      );
      sheenGrad.addColorStop(0, 'rgba(217, 249, 157, 0.32)');
      sheenGrad.addColorStop(0.55, 'rgba(103, 232, 249, 0.11)');
      sheenGrad.addColorStop(1, 'rgba(74, 124, 48, 0)');
      ctx.fillStyle = sheenGrad;
      ctx.beginPath();
      ctx.ellipse(cx + side * 8, buttCY - 12, 42, 34, side * -0.18, 0, Math.PI * 2);
      ctx.fill();

      // Subtle curved extraterrestrial rib/ridge striations hugging cheek contour
      ctx.strokeStyle = 'rgba(54, 96, 30, 0.26)';
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + side * 2, buttCY - 38);
      ctx.quadraticCurveTo(cx + side * 28, buttCY - 28, cx + side * 38, buttCY - 2);
      ctx.moveTo(cx - side * 8, buttCY - 34);
      ctx.quadraticCurveTo(cx + side * 10, buttCY - 18, cx + side * 22, buttCY + 8);
      ctx.stroke();

      // Bioluminescent aqua-lime micro-pore constellations
      const pores: Array<[number, number, number]> = [
        [side * 16, -28, 1.4],
        [side * 30, -16, 1.15],
        [side * 22, -4, 1.55],
        [side * 4, -12, 1.1],
        [side * 34, 2, 1.25],
        [side * 12, 10, 1.05],
        [side * 40, -28, 1.2]
      ];
      pores.forEach(([px, py, pr]) => {
        const dotX = cx + px + bounce * 0.3;
        const dotY = buttCY + py + bounce * 0.2;
        ctx.fillStyle = 'rgba(103, 232, 249, 0.42)';
        ctx.beginPath();
        ctx.arc(dotX, dotY, pr * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(236, 252, 203, 0.85)';
        ctx.beginPath();
        ctx.arc(dotX, dotY, pr * 0.65, 0, Math.PI * 2);
        ctx.fill();
      });

      const craters: Array<[number, number, number]> =
        side === -1
          ? [
              [-22, -32, 8.2],
              [-5, -20, 5.6],
              [-35, -8, 8.8],
              [-14, 4, 6.7],
              [10, -34, 5.0],
              [-24, 12, 5.3],
              [-44, -22, 4.6]
            ]
          : [
              [22, -30, 8.4],
              [6, -18, 5.5],
              [35, -6, 8.6],
              [14, 5, 6.8],
              [-9, -35, 4.9],
              [24, 12, 5.2],
              [44, -20, 4.7]
            ];

      craters.forEach(([ox, oy, cr]) => {
        const craterX = cx + ox + bounce * 0.35;
        const craterY = buttCY + oy + bounce * 0.25;

        // Soft cast ambient halo around raised crater lip
        ctx.fillStyle = 'rgba(42, 78, 22, 0.22)';
        ctx.beginPath();
        ctx.ellipse(craterX, craterY + 0.5, cr * 1.18, cr * 0.94, side * -0.15, 0, Math.PI * 2);
        ctx.fill();

        // Outer concave chartreuse-lime bounce rim
        ctx.strokeStyle = 'rgba(229, 250, 180, 0.82)';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.ellipse(craterX, craterY + 1.15, cr * 1.08, cr * 0.85, side * -0.15, 0.08 * Math.PI, 0.92 * Math.PI);
        ctx.stroke();

        // Sunken alien crater basin with deep jade core
        const cGrad = ctx.createRadialGradient(
          craterX + side * 1.1,
          craterY + 1.5,
          cr * 0.12,
          craterX,
          craterY,
          cr
        );
        cGrad.addColorStop(0, '#2a4f16');
        cGrad.addColorStop(0.5, '#3e6f24');
        cGrad.addColorStop(0.82, '#5a9439');
        cGrad.addColorStop(1, '#79b850');
        ctx.fillStyle = cGrad;
        ctx.strokeStyle = 'rgba(30, 58, 16, 0.72)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(craterX, craterY, cr, cr * 0.78, side * -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Deep upper inner lip overhang shadow
        ctx.strokeStyle = 'rgba(20, 42, 10, 0.86)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(craterX, craterY - 0.7, cr * 0.82, cr * 0.56, side * -0.15, Math.PI * 1.06, Math.PI * 1.94);
        ctx.stroke();

        // Tiny glossy inner pit speck
        ctx.fillStyle = 'rgba(190, 242, 100, 0.35)';
        ctx.beginPath();
        ctx.arc(craterX - side * cr * 0.25, craterY + cr * 0.22, Math.max(0.9, cr * 0.14), 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    }

    // SKIN VARIANT 8: Jace — Spiny Boney Pelvis/Cheek Knobs + Upgraded Terrible Walnut-Face Ex-Girlfriend Tattoo
    if (isBoneySkater) {
      ctx.save();
      // Sharp jutting hip bone (iliac crest) highlights & recessed bony sit-bone shadows
      ctx.strokeStyle = 'rgba(136, 82, 60, 0.52)';
      ctx.lineWidth = 1.75;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(hipTopX - side * 9, hipY + 8, 7.2, side === -1 ? -0.35 : 1.85, side === -1 ? 1.25 : 3.45);
      ctx.stroke();

      // Pale bone-peak sheen over iliac knob
      ctx.strokeStyle = 'rgba(255, 246, 238, 0.55)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(hipTopX - side * 11, hipY + 6, 4.4, side === -1 ? -0.45 : 1.9, side === -1 ? 1.0 : 3.3);
      ctx.stroke();

      // Protruding central sacral tailbone bump shadow on upper cleft side
      ctx.strokeStyle = 'rgba(128, 76, 56, 0.38)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(buttCX + side * 2.5, buttCY - 46);
      ctx.quadraticCurveTo(buttCX + side * 4.5, buttCY - 35, buttCX + side * 1.5, buttCY - 24);
      ctx.stroke();

      // Concave hollow flat-cheek shading lines
      ctx.strokeStyle = 'rgba(138, 82, 64, 0.34)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - side * 5, buttCY - 34);
      ctx.quadraticCurveTo(cx + side * 11, buttCY - 12, cx - side * 3, buttCY + 5);
      ctx.stroke();

      // Awful, painfully recognizable scratcher tattoo on right cheek: his ex-girlfriend looking dead-on like a walnut
      if (side === 1) {
        const tx = cx + 8 + bounce * 0.28;
        const ty = buttCY - 22 + bounce * 0.24;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(-0.12);
        ctx.scale(1.24, 1.24);

        // Blown-out faded teal-black prison ink skin stain halo
        const halo = ctx.createRadialGradient(0, -1, 4, 0, -1, 18);
        halo.addColorStop(0, 'rgba(34, 62, 68, 0.16)');
        halo.addColorStop(1, 'rgba(34, 62, 68, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, -1, 18, 0, Math.PI * 2);
        ctx.fill();

        // Warm nutty sepia-olive blown-out shading inside the walnut face
        const nutGrad = ctx.createRadialGradient(-3, -4, 1, 0, 0, 15);
        nutGrad.addColorStop(0, 'rgba(168, 120, 74, 0.38)');
        nutGrad.addColorStop(0.7, 'rgba(110, 74, 44, 0.28)');
        nutGrad.addColorStop(1, 'rgba(42, 58, 66, 0.22)');
        ctx.fillStyle = nutGrad;
        ctx.strokeStyle = 'rgba(26, 42, 54, 0.9)';
        ctx.lineWidth = 1.4;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        // Unmistakable bumpy, lumpy asymmetric walnut-shell head silhouette
        ctx.beginPath();
        ctx.moveTo(0, -14.5);
        ctx.bezierCurveTo(6.5, -15.5, 13.5, -10.5, 11.2, -3.5);
        ctx.bezierCurveTo(13.8, 1.2, 12.2, 8.8, 6.8, 11.8);
        ctx.bezierCurveTo(3.2, 14.5, 1.4, 15.6, 0, 14.2);
        ctx.bezierCurveTo(-1.8, 15.5, -3.6, 14.2, -6.8, 11.6);
        ctx.bezierCurveTo(-12.6, 8.4, -13.6, 1.6, -11.0, -3.8);
        ctx.bezierCurveTo(-13.4, -10.8, -6.2, -15.2, 0, -14.5);
        ctx.fill();
        ctx.stroke();

        // Deep crinkly walnut-shell valleys & central vertical split fissure
        ctx.strokeStyle = 'rgba(30, 46, 58, 0.8)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        // Central walnut seam straight down her forehead
        ctx.moveTo(0, -14.2);
        ctx.lineTo(-1.0, -8.5);
        ctx.lineTo(0.8, -3.2);
        ctx.lineTo(-0.3, -0.5);
        // Left bumpy nut wrinkles
        ctx.moveTo(-7.2, -10.5);
        ctx.quadraticCurveTo(-4.0, -7.2, -8.2, -3.6);
        ctx.moveTo(-10.2, 1.5);
        ctx.quadraticCurveTo(-6.2, 2.8, -8.8, 6.8);
        ctx.moveTo(-6.4, 7.2);
        ctx.quadraticCurveTo(-3.2, 10.2, -2.6, 13.2);
        // Right bumpy nut wrinkles
        ctx.moveTo(7.0, -10.2);
        ctx.quadraticCurveTo(3.8, -6.5, 8.4, -3.0);
        ctx.moveTo(10.0, 1.8);
        ctx.quadraticCurveTo(5.8, 3.2, 8.4, 7.0);
        ctx.moveTo(6.2, 7.4);
        ctx.quadraticCurveTo(3.0, 10.4, 2.4, 13.2);
        ctx.stroke();

        // Awkward frizzy uneven hair tufts sticking out of walnut crown
        ctx.strokeStyle = 'rgba(26, 40, 50, 0.88)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(-8.8, -11.4);
        ctx.quadraticCurveTo(-13.5, -13.5, -15.5, -17);
        ctx.moveTo(-5.2, -13.6);
        ctx.quadraticCurveTo(-7.4, -17.5, -5.8, -19.5);
        ctx.moveTo(-1.2, -14.4);
        ctx.lineTo(0.8, -18.5);
        ctx.moveTo(4.8, -13.8);
        ctx.quadraticCurveTo(8.5, -17.5, 10.8, -18.2);
        ctx.moveTo(9.0, -10.6);
        ctx.quadraticCurveTo(14.0, -12.6, 15.8, -15.2);
        ctx.stroke();

        // Terrible mismatched cross-eyed eyes (one too high, one too big & drooping)
        ctx.fillStyle = 'rgba(240, 232, 224, 0.65)';
        ctx.strokeStyle = 'rgba(22, 36, 48, 0.9)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.ellipse(-4.6, -3.6, 2.3, 1.7, -0.2, 0, Math.PI * 2);
        ctx.ellipse(4.8, -1.5, 2.7, 2.1, 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Cross-eyed scratcher pupils
        ctx.fillStyle = 'rgba(20, 32, 42, 0.95)';
        ctx.beginPath();
        ctx.arc(-3.6, -3.5, 1.0, 0, Math.PI * 2);
        ctx.arc(3.8, -1.6, 1.25, 0, Math.PI * 2);
        ctx.fill();

        // Spider-leg uneven eyelashes & weird bumpy walnut nose
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(-6.6, -6.4);
        ctx.lineTo(-2.1, -5.4);
        ctx.moveTo(2.4, -4.6);
        ctx.lineTo(7.4, -3.5);
        // Lashes
        ctx.moveTo(-6.6, -4.2);
        ctx.lineTo(-8.2, -5.8);
        ctx.moveTo(7.1, -2.5);
        ctx.lineTo(9.0, -4.1);
        // Lopsided nose
        ctx.moveTo(0.2, -0.8);
        ctx.quadraticCurveTo(2.2, 1.4, -1.2, 3.2);
        ctx.quadraticCurveTo(0.6, 4.1, 2.0, 3.3);
        ctx.stroke();

        // Crooked regretful smirk with one sketchy front tooth
        ctx.beginPath();
        ctx.moveTo(-4.8, 6.4);
        ctx.quadraticCurveTo(-0.4, 9.6, 4.8, 5.2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
        ctx.fillRect(-1.0, 7.1, 1.8, 1.5);

        // Sketchy broken heart scratched next to her walnut cheek
        ctx.strokeStyle = 'rgba(130, 36, 46, 0.65)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(13.5, 8.5);
        ctx.bezierCurveTo(13.5, 6.2, 16.5, 6.0, 16.5, 8.5);
        ctx.bezierCurveTo(16.5, 10.6, 13.5, 12.2, 13.5, 13.2);
        ctx.bezierCurveTo(13.5, 12.2, 10.5, 10.6, 10.5, 8.5);
        ctx.bezierCurveTo(10.5, 6.0, 13.5, 6.2, 13.5, 8.5);
        ctx.stroke();
        // Jagged crack down the heart
        ctx.beginPath();
        ctx.moveTo(13.5, 8.2);
        ctx.lineTo(12.8, 9.8);
        ctx.lineTo(14.1, 11.0);
        ctx.stroke();

        // Bad scratcher misspelled banner "BRITTNY" clumsily crossed out
        ctx.fillStyle = 'rgba(26, 42, 54, 0.9)';
        ctx.font = '800 5.3px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BRITTNY', 0, 20.6);
        ctx.strokeStyle = 'rgba(26, 42, 54, 0.9)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(-12.5, 19.2);
        ctx.lineTo(12.5, 17.8);
        ctx.moveTo(-11.5, 20.4);
        ctx.lineTo(11.0, 19.3);
        ctx.stroke();

        ctx.restore();
      }
      ctx.restore();
    }

    // SKIN VARIANT 9: Nigel — Ex-160kg Draped Loose Weight-Loss Flapping Skin Folds + Glossy Latex Aero Fins
    if (isFlappingCyclist) {
      ctx.save();
      ctx.lineCap = 'round';

      // Layered draped weight-loss skin folds with soft shadow crevice + pale crepe top highlight
      [
        { y: -33, w: 28, sag: 7.5 },
        { y: -17, w: 34, sag: 10.5 },
        { y: -1, w: 36, sag: 12.5 },
        { y: 12, w: 29, sag: 11.5 }
      ].forEach((fold, idx) => {
        const fx1 = cx - side * (15 - idx * 2) + flapOffset * 0.25;
        const fx2 = cx + side * (fold.w - 9) + flapOffset * 0.48;
        const fy = buttCY + fold.y + bounce * 0.3 + flapOffset * (0.2 + idx * 0.13);
        const midX = (fx1 + fx2) / 2;
        const sagY = fy + fold.sag + Math.abs(flapOffset) * 0.38;

        // Under-fold warm shadow band
        ctx.strokeStyle = 'rgba(136, 78, 56, 0.26)';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.moveTo(fx1, fy + 1.5);
        ctx.quadraticCurveTo(midX, sagY + 1.8, fx2, fy + 4.2);
        ctx.stroke();

        // Crisp drape crease line
        ctx.strokeStyle = 'rgba(128, 72, 52, 0.54)';
        ctx.lineWidth = 1.65;
        ctx.beginPath();
        ctx.moveTo(fx1, fy);
        ctx.quadraticCurveTo(midX, sagY, fx2, fy + 3);
        ctx.stroke();

        // Soft crepe skin ridge highlight right beneath crease
        ctx.strokeStyle = 'rgba(255, 240, 224, 0.58)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(fx1 + side * 2, fy + 3.2);
        ctx.quadraticCurveTo(midX, sagY + 3.5, fx2 - side * 2, fy + 5.8);
        ctx.stroke();
      });

      // Vertical silvery weight-loss stretch marks flexing with skin
      ctx.strokeStyle = 'rgba(255, 248, 242, 0.56)';
      ctx.lineWidth = 1.15;
      [-11, 2, 14, 24].forEach((ox) => {
        ctx.beginPath();
        ctx.moveTo(cx + side * ox, buttCY - 31);
        ctx.quadraticCurveTo(cx + side * (ox + 3.5) + flapOffset * 0.16, buttCY - 12, cx + side * ox + flapOffset * 0.24, buttCY + 7);
        ctx.stroke();
      });

      // Stick-on Aerodynamic Latex Fin (one mounted on each cheek with beveled thickness & slipstream lines!)
      const finX = cx + side * 14 + bounce * 0.45 + flapOffset * 0.4;
      const finY = buttCY - 18 + bounce * 0.25 + flapOffset * 0.24;
      ctx.save();
      ctx.translate(finX, finY);
      ctx.rotate(side * (0.14 + flapOffset * 0.028));

      // Dynamic wind-tunnel airflow streaks sweeping past fin while flapping
      if (Math.abs(flapOffset) > 0.6 || isPushing) {
        const windAlpha = Math.min(0.68, 0.22 + Math.abs(flapOffset) * 0.18);
        ctx.strokeStyle = `rgba(224, 242, 254, ${windAlpha})`;
        ctx.lineWidth = 1.35;
        [-10, -18].forEach((wy, wi) => {
          ctx.beginPath();
          ctx.moveTo(-14 - wi * 2, wy);
          ctx.quadraticCurveTo(0, wy - 4, side * 14 + 4, wy + 2);
          ctx.stroke();
        });
      }

      // Soft contact shadow of suction pad on loose skin
      ctx.fillStyle = 'rgba(15, 62, 82, 0.36)';
      ctx.beginPath();
      ctx.ellipse(side * 1.2, 2.8, 13.8, 6.0, 0, 0, Math.PI * 2);
      ctx.fill();

      // Molded suction-cup rim mounting pad
      const padGrad = ctx.createLinearGradient(-12, -3, 12, 4);
      padGrad.addColorStop(0, '#22d3ee');
      padGrad.addColorStop(0.55, '#0891b2');
      padGrad.addColorStop(1, '#155e75');
      ctx.fillStyle = padGrad;
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 1.55;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.6, 5.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner suction collar ring
      ctx.strokeStyle = 'rgba(165, 243, 252, 0.65)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(0, -0.4, 8.2, 2.8, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Sleek swept-back translucent glossy latex shark fin with darker beveled back edge
      ctx.fillStyle = '#0e7490';
      ctx.strokeStyle = '#082f49';
      ctx.lineWidth = 1.7;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-7.5, 0);
      ctx.bezierCurveTo(-5.5, -15, 2.5, -26, 11.5 * side + (side === -1 ? 4.5 : 0), -27);
      ctx.bezierCurveTo(side * 6 + 3.5, -16, 8, -6.5, 9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Main luminous front bevel facet
      const finGrad = ctx.createLinearGradient(-6, -24, 9, 2);
      finGrad.addColorStop(0, '#a5f3fc');
      finGrad.addColorStop(0.38, '#22d3ee');
      finGrad.addColorStop(0.82, '#06b6d4');
      finGrad.addColorStop(1, '#0e7490');
      ctx.fillStyle = finGrad;
      ctx.beginPath();
      ctx.moveTo(-6.5, -0.6);
      ctx.bezierCurveTo(-4.8, -14.5, 2.2, -24.5, 10.5 * side + (side === -1 ? 4 : 0), -25.5);
      ctx.quadraticCurveTo(side * 2.5, -13.5, 3.2, -0.6);
      ctx.closePath();
      ctx.fill();

      // Dual glossy wet-latex specular highlight ribbons
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4, -3);
      ctx.quadraticCurveTo(-0.5, -15, side * 5.8 + 1.5, -21.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(207, 250, 254, 0.6)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0.2, -2.5);
      ctx.quadraticCurveTo(2.4, -10.5, side * 4.5 + 1.5, -15);
      ctx.stroke();

      ctx.restore();
      ctx.restore();
    }

    // Lower-Back Dimple of Venus
    ctx.strokeStyle = isBrownSkin
      ? 'rgba(58, 28, 16, 0.36)'
      : tension > 78
      ? 'rgba(156, 56, 72, 0.36)'
      : 'rgba(142, 86, 66, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(buttCX + side * 22, buttCY - 55, 4.5, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();

    // Soft Effort Arcs when Straining
    if (isPushing) {
      ctx.strokeStyle = isBrownSkin
        ? 'rgba(66, 28, 22, 0.38)'
        : tension > 70
        ? 'rgba(156, 56, 72, 0.38)'
        : 'rgba(148, 82, 64, 0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx + side * 10, buttCY - 22, 16, side === -1 ? 1.8 : 0.7, side === -1 ? 2.5 : 1.4);
      ctx.stroke();
    }

    // Fading Cartoon Handprint Slap Mark & Radial Shock Rays on the Slapped Cheek
    if (isSlappedCheek && slapHandprintAlpha > 0.03) {
      ctx.save();
      ctx.translate(cx + side * 4, buttCY - 20 + bounce * 0.25);
      ctx.rotate(side * -0.25);
      ctx.globalAlpha = slapHandprintAlpha * 0.65;
      ctx.fillStyle = '#e06472';

      ctx.beginPath();
      ctx.ellipse(0, 4, 10, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      [-9, -3.5, 2, 7.5].forEach((fx, idx) => {
        ctx.beginPath();
        ctx.ellipse(fx, -9 - (idx === 1 || idx === 2 ? 2 : 0), 2.4, 6, fx * 0.03, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.beginPath();
      ctx.ellipse(-12 * side, 2, 5.5, 2.5, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (slapElapsedSec < 0.28) {
        const rayAlpha = 1 - slapElapsedSec / 0.28;
        ctx.save();
        ctx.translate(cx + side * 8, buttCY - 20);
        ctx.strokeStyle = `rgba(233, 119, 103, ${rayAlpha})`;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        for (let r = 0; r < 6; r++) {
          const ang = (r * Math.PI) / 3 + 0.3;
          const r1 = 18 + slapElapsedSec * 35;
          const r2 = 30 + slapElapsedSec * 55;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
          ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  };

  // Jen & Jan: One single cohesive triple-cheeked ass with non-symmetrical centered hole in Cleft 1
  if (hasConjoinedTwin) {
    // 1. Left Cheek (left of the centered hole)
    drawSculptedCheek(-1);

    // 2. Helper to sculpt Middle & Right cheeks seamlessly on the right side
    const drawTripleExtraCheek = (
      xLeft: number,
      xRight: number,
      cheekTopY: number,
      cheekBotY: number,
      bounceAmt: number,
      isOuterRight: boolean,
      slapHitOnRight: boolean
    ) => {
      const midX = (xLeft + xRight) * 0.5;
      const midY = (cheekTopY + cheekBotY) * 0.5;

      const traceCheek = () => {
        ctx.beginPath();
        ctx.moveTo(xLeft, cheekTopY + 14);
        ctx.quadraticCurveTo(midX, cheekTopY - 6, xRight - (isOuterRight ? 16 : 6), cheekTopY + 12);
        if (isOuterRight) {
          ctx.bezierCurveTo(
            xRight + 10,
            cheekTopY + 24,
            xRight + 10,
            midY + 6,
            xRight + 2,
            cheekBotY - 12
          );
          ctx.bezierCurveTo(
            xRight - 6,
            cheekBotY + 8,
            midX + 6,
            cheekBotY + 12,
            xLeft + 4,
            cheekBotY - 5
          );
        } else {
          ctx.bezierCurveTo(
            xRight + 6,
            cheekTopY + 28,
            xRight + 4,
            cheekBotY - 12,
            xRight - 4,
            cheekBotY - 4
          );
          ctx.bezierCurveTo(
            midX + 4,
            cheekBotY + 10,
            xLeft + 10,
            cheekBotY + 8,
            xLeft,
            cheekBotY - 5
          );
        }
        ctx.bezierCurveTo(xLeft - 2, cheekBotY - 14, xLeft, midY + 4, xLeft, cheekTopY + 14);
        ctx.closePath();
      };

      const tGrad = ctx.createRadialGradient(
        midX - 4,
        buttCY - 28 + bounceAmt * 0.25,
        8,
        midX,
        buttCY - 10,
        isOuterRight ? 62 : 52
      );
      tGrad.addColorStop(0, skinTop);
      tGrad.addColorStop(
        0.58,
        slapHitOnRight && isFlushedBySlap ? '#f7b9c2' : skinMid
      );
      tGrad.addColorStop(
        1,
        slapHitOnRight && isFlushedBySlap ? '#e58697' : skinShadow
      );

      ctx.fillStyle = tGrad;
      ctx.strokeStyle = skinOutline;
      ctx.lineWidth = 2.3;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      traceCheek();
      ctx.fill();
      ctx.stroke();

      // Warm underside porcelain bounce light + wet sheen crest
      ctx.save();
      traceCheek();
      ctx.clip();
      const bGrad = ctx.createLinearGradient(midX, cheekBotY - 18, midX, cheekBotY + 10);
      bGrad.addColorStop(0, 'rgba(255, 248, 238, 0)');
      bGrad.addColorStop(1, 'rgba(255, 242, 224, 0.2)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(xLeft - 10, cheekBotY - 22, xRight - xLeft + 30, 42);
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 250, 244, 0.42)';
      ctx.beginPath();
      ctx.ellipse(midX - 2, buttCY - 27 + bounceAmt * 0.2, isOuterRight ? 17 : 14, 9.5, 0.22, 0, Math.PI * 2);
      ctx.fill();
    };

    const middleBounce = leftSlapBounce * 0.38 + rightSlapBounce * 0.62;
    const outerBounce = rightSlapBounce;
    const cleft1RightX = buttCX + cleftGap + middleBounce * 0.15;
    const cleft2X = buttCX + 56 + cheekSpreadShift * 0.45 + rightSlapBounce * 0.38;
    const farRightX =
      buttCX +
      112 +
      motion.strainBulge +
      cheekSpreadShift * 0.85 +
      outerBounce +
      (isFarting ? fartFlutter * 0.5 : 0);

    // Draw Far-Right Cheek first, then Middle Cheek overlapping seamlessly into Cleft 2
    drawTripleExtraCheek(
      cleft2X - 4,
      farRightX,
      buttCY - 64,
      buttCY + 14 + outerBounce * 0.38,
      outerBounce,
      true,
      slapSide === 'right'
    );
    drawTripleExtraCheek(
      cleft1RightX,
      cleft2X + 4,
      buttCY - 67,
      buttCY + 17 + middleBounce * 0.4,
      middleBounce,
      false,
      slapSide === 'right'
    );

    // Sealed Cleft 2 Y-crease shadow between Middle Cheek & Far-Right Cheek (strictly no second hole!)
    ctx.strokeStyle = tension > 78 ? 'rgba(156, 56, 72, 0.48)' : 'rgba(142, 86, 66, 0.42)';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cleft2X - 1, buttCY - 52);
    ctx.quadraticCurveTo(cleft2X + 2, buttCY - 22, cleft2X - 2, buttCY + 10);
    ctx.stroke();

    // Right slap handprint & rays centered over the outer-right twin cheek mass
    if (slapSide === 'right' && slapHandprintAlpha > 0.03) {
      ctx.save();
      ctx.translate(buttCX + 78 + outerBounce * 0.3, buttCY - 20 + outerBounce * 0.2);
      ctx.rotate(-0.22);
      ctx.globalAlpha = slapHandprintAlpha * 0.65;
      ctx.fillStyle = '#e06472';
      ctx.beginPath();
      ctx.ellipse(0, 4, 9.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      [-8.5, -3.2, 2, 7].forEach((fx, idx) => {
        ctx.beginPath();
        ctx.ellipse(fx, -8.5 - (idx === 1 || idx === 2 ? 2 : 0), 2.3, 5.8, fx * 0.03, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }
  } else {
    drawSculptedCheek(-1);
    drawSculptedCheek(1);
  }

  // Subtle Lower-Back Vertical Spine Groove (or Jace protruding bony tailbone/spine bumps)
  if (isBoneySkater) {
    ctx.strokeStyle = 'rgba(138, 86, 66, 0.44)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(buttCX, buttCY - 82);
    ctx.lineTo(buttCX, buttCY - 44);
    ctx.stroke();

    // Knobby bony vertebrae + sharp sacrum ridge pushing through pale skin
    [-78, -68, -58, -48].forEach((vy) => {
      ctx.fillStyle = 'rgba(255, 245, 236, 0.65)';
      ctx.strokeStyle = 'rgba(138, 86, 66, 0.38)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(buttCX, buttCY + vy, 3.6, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  } else if (!isMetalRobot) {
    ctx.strokeStyle = isGreenAlien
      ? 'rgba(42, 78, 26, 0.34)'
      : isBrownSkin
      ? 'rgba(58, 28, 16, 0.25)'
      : tension > 78
      ? 'rgba(156, 56, 72, 0.24)'
      : 'rgba(142, 86, 66, 0.2)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(buttCX, buttCY - 74);
    ctx.lineTo(buttCX, buttCY - 46);
    ctx.stroke();
  }

  // Bubba Joe: Plush Striped Athletic Sweatband Moulded Precisely Around Twin Cheek Curves & Cleft
  if (isBrownSkin) {
    const sbLeftHip = buttCX - (77 + cheekSpreadShift * 0.65 + leftSlapBounce * 0.65);
    const sbRightHip = buttCX + (77 + cheekSpreadShift * 0.65 + rightSlapBounce * 0.65);
    const sbTopY = buttCY - 48;
    const sbBotY = buttCY - 24;
    const segs = 20;

    // 3D cheek-contour function: rises cleanly over twin glute crests, wraps outer hips, and dips deep into center cleft
    const evalSweatbandPoint = (u: number, baseY: number, isBottomEdge: boolean): [number, number] => {
      const halfSpan = (sbRightHip - sbLeftHip) * 0.5;
      const centerMid = (sbLeftHip + sbRightHip) * 0.5;
      const x = centerMid + u * halfSpan;
      const absU = Math.abs(u);
      const cleftDip = Math.exp(-Math.pow(u / 0.19, 2)) * (isBottomEdge ? 9.5 : 8.5);
      const cheekDome = Math.exp(-Math.pow((absU - 0.5) / 0.32, 2)) * (isBottomEdge ? -5.8 : -7.2);
      const outerWrap = Math.pow(absU, 3.2) * (isBottomEdge ? 7.5 : 5.5);
      const slapLift =
        (u < 0 ? leftSlapBounce : rightSlapBounce) *
        0.22 *
        Math.exp(-Math.pow((absU - 0.5) / 0.35, 2));
      return [x, baseY + cleftDip + cheekDome + outerWrap + slapLift];
    };

    ctx.save();

    // Soft elastic skin-squeeze shadows hugging top & bottom contours around both cheeks & cleft
    ctx.strokeStyle = 'rgba(46, 20, 10, 0.44)';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      const u = -1 + (s / segs) * 2;
      const [px, py] = evalSweatbandPoint(u, sbTopY - 1.2, false);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let s = 0; s <= segs; s++) {
      const u = -1 + (s / segs) * 2;
      const [px, py] = evalSweatbandPoint(u, sbBotY + 1.8, true);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    const traceSweatband = () => {
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalSweatbandPoint(u, sbTopY, false);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      const [rTopX, rTopY] = evalSweatbandPoint(1, sbTopY, false);
      const [rBotX, rBotY] = evalSweatbandPoint(1, sbBotY, true);
      ctx.bezierCurveTo(rTopX + 8, rTopY + 6, rBotX + 8, rBotY - 5, rBotX, rBotY);
      for (let s = segs; s >= 0; s--) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalSweatbandPoint(u, sbBotY, true);
        ctx.lineTo(px, py);
      }
      const [lBotX, lBotY] = evalSweatbandPoint(-1, sbBotY, true);
      const [lTopX, lTopY] = evalSweatbandPoint(-1, sbTopY, false);
      ctx.bezierCurveTo(lBotX - 8, lBotY - 5, lTopX - 8, lTopY + 6, lTopX, lTopY);
      ctx.closePath();
    };

    ctx.save();
    traceSweatband();
    ctx.clip();

    // Plush cream terrycloth base with twin-dome shading & central cleft depth shadow
    const terryGrad = ctx.createLinearGradient(sbLeftHip - 8, sbTopY, sbRightHip + 8, sbTopY);
    terryGrad.addColorStop(0, '#bfa98d');
    terryGrad.addColorStop(0.24, '#fbf7ee');
    terryGrad.addColorStop(0.5, '#cdbc9f');
    terryGrad.addColorStop(0.76, '#fbf7ee');
    terryGrad.addColorStop(1, '#bfa98d');
    ctx.fillStyle = terryGrad;
    ctx.fillRect(sbLeftHip - 16, sbTopY - 22, sbRightHip - sbLeftHip + 32, sbBotY - sbTopY + 46);

    // Classic crimson + butter-gold + crimson stripes moulding seamlessly over every cheek curve
    const drawBandStripe = (yOffset: number, height: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalSweatbandPoint(u, sbTopY + yOffset, false);
        if (s === 0) ctx.moveTo(px - (s === 0 ? 10 : 0), py);
        else ctx.lineTo(px + (s === segs ? 10 : 0), py);
      }
      for (let s = segs; s >= 0; s--) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalSweatbandPoint(u, sbTopY + yOffset + height, false);
        ctx.lineTo(px + (s === segs ? 10 : s === 0 ? -10 : 0), py);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawBandStripe(5.2, 4.1, '#d9483b');
    drawBandStripe(10.1, 3.8, '#f5c242');
    drawBandStripe(14.7, 4.1, '#d9483b');

    // Subtle knitted vertical terrycloth ribs following cheek curvature
    ctx.strokeStyle = 'rgba(84, 62, 46, 0.16)';
    ctx.lineWidth = 1.05;
    for (let u = -0.96; u <= 0.96; u += 0.065) {
      const [tx, ty] = evalSweatbandPoint(u, sbTopY - 2, false);
      const [bx, by] = evalSweatbandPoint(u, sbBotY + 2, true);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }

    // Deep cleft contour crease shadow tucked right inside the band's center dip
    const [cTopX, cTopY] = evalSweatbandPoint(0, sbTopY - 2, false);
    const [cBotX, cBotY] = evalSweatbandPoint(0, sbBotY + 2, true);
    const cleftGrad = ctx.createLinearGradient(buttCX - 14, cTopY, buttCX + 14, cTopY);
    cleftGrad.addColorStop(0, 'rgba(58, 34, 20, 0)');
    cleftGrad.addColorStop(0.5, 'rgba(58, 34, 20, 0.34)');
    cleftGrad.addColorStop(1, 'rgba(58, 34, 20, 0)');
    ctx.fillStyle = cleftGrad;
    ctx.fillRect(buttCX - 14, cTopY - 4, 28, cBotY - cTopY + 8);

    ctx.strokeStyle = 'rgba(46, 22, 12, 0.42)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cTopX, cTopY);
    ctx.lineTo(cBotX, cBotY);
    ctx.stroke();

    ctx.restore();

    // Crisp outer sweatband border
    ctx.strokeStyle = '#3b2419';
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    traceSweatband();
    ctx.stroke();

    // Sweat droplets glistening just below the moulded band
    [
      [buttCX - 54, sbBotY + 6],
      [buttCX + 48, sbBotY + 8]
    ].forEach(([dx, dy]) => {
      ctx.fillStyle = '#bae6fd';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 4);
      ctx.quadraticCurveTo(dx + 3.2, dy + 1, dx, dy + 4);
      ctx.quadraticCurveTo(dx - 3.2, dy + 1, dx, dy - 4);
      ctx.fill();
      ctx.stroke();
    });

    ctx.restore();
  }

  // Guy Manson: Upgraded Fitted White Cotton T-Shirt (draped folds, collar, cuffed sleeves, stitched seams & attached grey alien arms!)
  if (isGreenAlien) {
    const hemShift = cheekSpreadShift * 0.32;
    const hemLeftX = buttCX - 59 - hemShift;
    const hemRightX = buttCX + 59 + hemShift;
    const hemTopY = buttCY - 94;
    const hemBotY = buttCY - 52;

    ctx.save();

    // Attached tapered grey alien arms emerging cleanly from inside the short sleeve openings
    ([-1, 1] as const).forEach((aSide) => {
      const shoulderX = buttCX + aSide * 58;
      const sleeveCuffX = buttCX + aSide * 78;
      const elbowX = buttCX + aSide * 92;
      const armGrad = ctx.createLinearGradient(shoulderX, hemTopY + 12, elbowX, hemTopY + 34);
      armGrad.addColorStop(0, '#6b7280');
      armGrad.addColorStop(0.55, '#a8b0bc');
      armGrad.addColorStop(1, '#7c8594');

      ctx.fillStyle = armGrad;
      ctx.strokeStyle = '#2c2521';
      ctx.lineWidth = 1.9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(shoulderX + aSide * 6, hemTopY + 12);
      ctx.quadraticCurveTo(elbowX - aSide * 2, hemTopY + 18, elbowX + aSide * 6, hemTopY + 33);
      ctx.quadraticCurveTo(elbowX + aSide * 1, hemTopY + 39, elbowX - aSide * 7, hemTopY + 35);
      ctx.quadraticCurveTo(sleeveCuffX - aSide * 6, hemTopY + 24, shoulderX - aSide * 2, hemTopY + 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle pale metallic-grey alien arm ridge highlight & sleeve-opening cast shadow
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sleeveCuffX + aSide * 1, hemTopY + 19);
      ctx.quadraticCurveTo(elbowX, hemTopY + 24, elbowX + aSide * 2, hemTopY + 31);
      ctx.stroke();

      ctx.fillStyle = 'rgba(17, 24, 39, 0.34)';
      ctx.beginPath();
      ctx.ellipse(sleeveCuffX - aSide * 1, hemTopY + 20, 7.5, 4.2, aSide * 0.52, 0, Math.PI * 2);
      ctx.fill();
    });

    // Soft cast cloth shadow onto upper green alien waist
    ctx.fillStyle = 'rgba(28, 60, 16, 0.32)';
    ctx.beginPath();
    ctx.moveTo(hemLeftX - 3, hemBotY + 3.5);
    ctx.quadraticCurveTo(buttCX, hemBotY + 14, hemRightX + 3, hemBotY + 3.5);
    ctx.lineTo(hemRightX, hemBotY - 2);
    ctx.quadraticCurveTo(buttCX, hemBotY + 8, hemLeftX, hemBotY - 2);
    ctx.closePath();
    ctx.fill();

    // Sculpted cotton T-shirt body with curved flared short sleeves & natural waist drape
    const teeGrad = ctx.createLinearGradient(hemLeftX - 28, hemTopY, hemRightX + 28, hemTopY + 12);
    teeGrad.addColorStop(0, '#c9c4b7');
    teeGrad.addColorStop(0.14, '#e9e4d7');
    teeGrad.addColorStop(0.35, '#fbf9f2');
    teeGrad.addColorStop(0.55, '#fffdf7');
    teeGrad.addColorStop(0.84, '#e8e3d6');
    teeGrad.addColorStop(1, '#c5c0b3');
    ctx.fillStyle = teeGrad;
    ctx.strokeStyle = '#2e2520';
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(hemLeftX - 2, hemTopY + 2);
    // Upper shoulder curve & subtle back-neck dip
    ctx.quadraticCurveTo(buttCX - 28, hemTopY - 2, buttCX, hemTopY + 2.5);
    ctx.quadraticCurveTo(buttCX + 28, hemTopY - 2, hemRightX + 2, hemTopY + 2);
    // Right flared short sleeve opening curving down over alien shoulder
    ctx.quadraticCurveTo(hemRightX + 18, hemTopY + 6, hemRightX + 26, hemTopY + 16);
    ctx.quadraticCurveTo(hemRightX + 22, hemTopY + 25, hemRightX + 13, hemTopY + 28);
    ctx.quadraticCurveTo(hemRightX + 5, hemTopY + 23, hemRightX + 1, hemTopY + 20);
    // Natural tapered side waist hugging right flank down to curved bottom hem
    ctx.bezierCurveTo(hemRightX + 3, hemTopY + 28, hemRightX + 5, hemBotY - 10, hemRightX + 1, hemBotY);
    ctx.bezierCurveTo(buttCX + 26, hemBotY + 9.5, buttCX - 26, hemBotY + 9.5, hemLeftX - 1, hemBotY);
    ctx.bezierCurveTo(hemLeftX - 5, hemBotY - 10, hemLeftX - 3, hemTopY + 28, hemLeftX - 1, hemTopY + 20);
    // Left flared short sleeve opening
    ctx.quadraticCurveTo(hemLeftX - 5, hemTopY + 23, hemLeftX - 13, hemTopY + 28);
    ctx.quadraticCurveTo(hemLeftX - 22, hemTopY + 25, hemLeftX - 26, hemTopY + 16);
    ctx.quadraticCurveTo(hemLeftX - 18, hemTopY + 6, hemLeftX - 2, hemTopY + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ribbed crew collar shadow band peeking along top center edge
    ctx.strokeStyle = 'rgba(130, 122, 110, 0.52)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(buttCX - 22, hemTopY + 1);
    ctx.quadraticCurveTo(buttCX, hemTopY + 5.5, buttCX + 22, hemTopY + 1);
    ctx.stroke();
    ctx.strokeStyle = '#3c332d';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(buttCX - 23, hemTopY + 2.8);
    ctx.quadraticCurveTo(buttCX, hemTopY + 7.2, buttCX + 23, hemTopY + 2.8);
    ctx.stroke();

    // Soft vertical cotton drape fold shadows & highlights curving over waist/back
    ctx.strokeStyle = 'rgba(120, 112, 100, 0.28)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    [
      [-36, -30, 8],
      [-18, -14, 14],
      [19, 14, 13],
      [38, 31, 9]
    ].forEach(([topOx, botOx, depth]) => {
      ctx.beginPath();
      ctx.moveTo(buttCX + topOx, hemTopY + 8);
      ctx.quadraticCurveTo(buttCX + (topOx + botOx) * 0.5, hemTopY + 18 + depth * 0.4, buttCX + botOx, hemBotY - 6);
      ctx.stroke();
    });

    // Subtle armpit sleeve seams
    ctx.strokeStyle = 'rgba(92, 84, 74, 0.48)';
    ctx.lineWidth = 1.3;
    ([-1, 1] as const).forEach((sSide) => {
      const seamX = sSide === -1 ? hemLeftX - 1 : hemRightX + 1;
      ctx.beginPath();
      ctx.moveTo(seamX, hemTopY + 20);
      ctx.quadraticCurveTo(seamX + sSide * 4, hemTopY + 11, seamX + sSide * 2, hemTopY + 2.5);
      ctx.stroke();

      // Sleeve cuff hem stitch
      ctx.setLineDash([3, 2.5]);
      ctx.beginPath();
      ctx.moveTo(seamX + sSide * 20, hemTopY + 15);
      ctx.quadraticCurveTo(seamX + sSide * 17, hemTopY + 21, seamX + sSide * 10, hemTopY + 24.5);
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Double-stitched rolled bottom hem
    ctx.strokeStyle = 'rgba(90, 82, 72, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(hemLeftX + 2, hemBotY - 5);
    ctx.quadraticCurveTo(buttCX, hemBotY + 4.2, hemRightX - 2, hemBotY - 5);
    ctx.moveTo(hemLeftX + 3, hemBotY - 2.6);
    ctx.quadraticCurveTo(buttCX, hemBotY + 6.4, hemRightX - 3, hemBotY - 2.6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Slightly worn vintage alien graphic badge + "TOTALLY HUMAN" back print
    ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
    ctx.strokeStyle = 'rgba(34, 84, 52, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(buttCX - 40, hemTopY + 11, 80, 18, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2d2622';
    ctx.font = '800 8.5px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('TOTALLY HUMAN', buttCX, hemTopY + 21.5);
    ctx.fillStyle = 'rgba(46, 118, 64, 0.72)';
    ctx.font = '700 5.5px JetBrains Mono, monospace';
    ctx.fillText('EST. AREA 51 · NO PROBING', buttCX, hemTopY + 27.2);
    ctx.restore();
  }

  // Pride Month Percy: 3D Cheek-Moulded Rainbow Briefs + Heavy Filled Jiggling Condom
  if (hasRainbowUndies) {
    const bandShift = cheekSpreadShift * 0.35;
    const leftWaistX = buttCX - 55 - bandShift;
    const rightWaistX = buttCX + 55 + bandShift;
    const leftOuterX = buttCX - 89 - cheekSpreadShift * 0.88 - leftSlapBounce * 0.85;
    const rightOuterX = buttCX + 89 + cheekSpreadShift * 0.88 + rightSlapBounce * 0.85;
    const centerWindowX = cleftGap + 18;
    const rainbowStripes = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#818cf8', '#d946ef'];
    const bandTopY = buttCY - 82;
    const briefsBotY = buttCY + 8;
    const segs = 20;

    // 3D cheek-contour function for waistband & stripes: rises cleanly over twin cheek domes and dips into center cleft
    const evalWaistCurvePoint = (u: number, baseY: number): [number, number] => {
      const halfSpan = (rightWaistX - leftWaistX) * 0.5;
      const mid = (leftWaistX + rightWaistX) * 0.5;
      const x = mid + u * halfSpan;
      const absU = Math.abs(u);
      const cleftDip = Math.exp(-Math.pow(u / 0.2, 2)) * 8.5;
      const cheekCrest = Math.exp(-Math.pow((absU - 0.52) / 0.32, 2)) * -4.8;
      const hipWrap = Math.pow(absU, 2.8) * 5.2;
      const slapBump =
        (u < 0 ? leftSlapBounce : rightSlapBounce) *
        0.18 *
        Math.exp(-Math.pow((absU - 0.52) / 0.35, 2));
      return [x, baseY + cleftDip + cheekCrest + hipWrap + slapBump];
    };

    const evalBodyStripePoint = (u: number, baseY: number): [number, number] => {
      const halfSpan = (rightOuterX - leftOuterX) * 0.5;
      const mid = (leftOuterX + rightOuterX) * 0.5;
      const x = mid + u * halfSpan;
      const absU = Math.abs(u);
      const cleftDip = Math.exp(-Math.pow(u / 0.19, 2)) * 10.5;
      const cheekDome = Math.exp(-Math.pow((absU - 0.48) / 0.32, 2)) * -6.5;
      const outerWrap = Math.pow(absU, 3.0) * 7.5;
      return [x, baseY + cleftDip + cheekDome + outerWrap];
    };

    const tracePartedBriefsPath = () => {
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalWaistCurvePoint(u, bandTopY);
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      const [rWaistX, rWaistY] = evalWaistCurvePoint(1, bandTopY);
      const [lWaistX, lWaistY] = evalWaistCurvePoint(-1, bandTopY);
      // Right outer hip hugging rounded cheek curve cleanly
      ctx.bezierCurveTo(
        rWaistX + 20,
        rWaistY + 20,
        rightOuterX + 4,
        buttCY - 30,
        rightOuterX - 4,
        buttCY - 4
      );
      // Right cheek lower leg-opening moulded tightly under cheek curve up to parted window
      ctx.bezierCurveTo(
        rightOuterX - 20,
        briefsBotY + 5,
        buttCX + centerWindowX + 22,
        briefsBotY + 1,
        buttCX + centerWindowX,
        buttCY - 22
      );
      // Smooth parted U-arch cleanly clearing the emergence center
      ctx.quadraticCurveTo(buttCX, buttCY - 37, buttCX - centerWindowX, buttCY - 22);
      // Left cheek lower leg-opening moulded tightly under cheek curve out to left hip
      ctx.bezierCurveTo(
        buttCX - centerWindowX - 22,
        briefsBotY + 1,
        leftOuterX + 20,
        briefsBotY + 5,
        leftOuterX + 4,
        buttCY - 4
      );
      // Left outer cheek hugging back up to waist
      ctx.bezierCurveTo(
        leftOuterX - 4,
        buttCY - 30,
        lWaistX - 20,
        lWaistY + 20,
        lWaistX,
        lWaistY
      );
      ctx.closePath();
    };

    ctx.save();

    // Skin compression shadow directly above waistband & beneath lower leg openings
    ctx.strokeStyle = 'rgba(138, 76, 58, 0.34)';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      const u = -1 + (s / segs) * 2;
      const [px, py] = evalWaistCurvePoint(u, bandTopY - 1.2);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.moveTo(leftOuterX + 5, buttCY - 1);
    ctx.bezierCurveTo(
      leftOuterX + 20,
      briefsBotY + 7,
      buttCX - centerWindowX - 20,
      briefsBotY + 3,
      buttCX - centerWindowX,
      buttCY - 20
    );
    ctx.moveTo(rightOuterX - 5, buttCY - 1);
    ctx.bezierCurveTo(
      rightOuterX - 20,
      briefsBotY + 7,
      buttCX + centerWindowX + 20,
      briefsBotY + 3,
      buttCX + centerWindowX,
      buttCY - 20
    );
    ctx.stroke();

    // Clip to cheek-hugging briefs and paint curved 7-band rainbow stripes + elastic waistband
    ctx.save();
    tracePartedBriefsPath();
    ctx.clip();

    const stripeSpan = (briefsBotY - bandTopY + 18) / rainbowStripes.length;
    rainbowStripes.forEach((col, i) => {
      const y0 = bandTopY + i * stripeSpan;
      const y1 = y0 + stripeSpan + 1.8;
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let s = 0; s <= segs; s++) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalBodyStripePoint(u, y0);
        if (s === 0) ctx.moveTo(px - 10, py);
        else ctx.lineTo(px + (s === segs ? 10 : 0), py);
      }
      for (let s = segs; s >= 0; s--) {
        const u = -1 + (s / segs) * 2;
        const [px, py] = evalBodyStripePoint(u, y1);
        ctx.lineTo(px + (s === segs ? 10 : s === 0 ? -10 : 0), py);
      }
      ctx.closePath();
      ctx.fill();
    });

    // Dark athletic waistband moulded tightly across twin cheeks & center cleft
    ctx.fillStyle = 'rgba(43, 33, 28, 0.9)';
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      const u = -1 + (s / segs) * 2;
      const [px, py] = evalWaistCurvePoint(u, bandTopY - 2);
      if (s === 0) ctx.moveTo(px - 10, py);
      else ctx.lineTo(px + (s === segs ? 10 : 0), py);
    }
    for (let s = segs; s >= 0; s--) {
      const u = -1 + (s / segs) * 2;
      const [px, py] = evalWaistCurvePoint(u, bandTopY + 12);
      ctx.lineTo(px + (s === segs ? 10 : s === 0 ? -10 : 0), py);
    }
    ctx.closePath();
    ctx.fill();

    // Soft 3D cylindrical cheek shading & center cleft shadow across the stretched fabric
    const fabricShade = ctx.createLinearGradient(leftOuterX, buttCY - 40, rightOuterX, buttCY - 40);
    fabricShade.addColorStop(0, 'rgba(48, 22, 30, 0.32)');
    fabricShade.addColorStop(0.22, 'rgba(255, 255, 255, 0.16)');
    fabricShade.addColorStop(0.5, 'rgba(48, 22, 30, 0.28)');
    fabricShade.addColorStop(0.78, 'rgba(255, 255, 255, 0.16)');
    fabricShade.addColorStop(1, 'rgba(48, 22, 30, 0.32)');
    ctx.fillStyle = fabricShade;
    ctx.fillRect(leftOuterX - 16, bandTopY - 10, rightOuterX - leftOuterX + 32, briefsBotY - bandTopY + 34);

    ctx.restore();

    // Crisp outer garment contour + stitched waistband trim
    ctx.strokeStyle = '#3b231d';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    tracePartedBriefsPath();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 1.15;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let s = 0; s <= segs; s++) {
      const u = -1 + (s / segs) * 2;
      const [px, py] = evalWaistCurvePoint(u, bandTopY + 5);
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Weighted, Filled & Physics-Jiggling Condom tucked into right waistband
    const [condomAnchorX, condomAnchorY] = evalWaistCurvePoint(0.92, bandTopY + 8);
    const stretch = motion.condomStretch;
    const sloshX = motion.condomSloshX;
    ctx.translate(condomAnchorX + 4, condomAnchorY);
    ctx.rotate(motion.condomSwingAngle);
    ctx.scale(1 / Math.sqrt(stretch), stretch);

    // Tucked gold-foil wrapper corner peeking above waistband
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#5a463a';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-6.5, -10.5);
    ctx.lineTo(5.5, -12);
    ctx.lineTo(7, -1.5);
    ctx.lineTo(-5.5, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Thick rolled latex cuff tucked at waistband
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#452923';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 2, 8.8, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Heavy gravity-bulged translucent latex sheath (narrow taut upper neck -> plump weighted fluid pouch)
    const traceWeightedCondom = () => {
      ctx.beginPath();
      ctx.moveTo(-5.8, 3.2);
      ctx.bezierCurveTo(-5.2, 16, -4.6, 28, -6.2 + sloshX * 0.25, 39);
      ctx.bezierCurveTo(-11.4 + sloshX * 0.55, 49, -12.6 + sloshX * 0.75, 62, -4.2 + sloshX * 0.5, 69.5);
      ctx.bezierCurveTo(-2.5 + sloshX * 0.4, 72.8, -1.0 + sloshX * 0.35, 74.2, sloshX * 0.35, 74.4);
      ctx.bezierCurveTo(1.0 + sloshX * 0.35, 74.2, 2.5 + sloshX * 0.4, 72.8, 4.2 + sloshX * 0.5, 69.5);
      ctx.bezierCurveTo(12.6 + sloshX * 0.75, 62, 11.4 + sloshX * 0.55, 49, 6.2 + sloshX * 0.25, 39);
      ctx.bezierCurveTo(4.6, 28, 5.2, 16, 5.8, 3.2);
      ctx.closePath();
    };

    ctx.fillStyle = 'rgba(255, 250, 236, 0.72)';
    ctx.strokeStyle = '#452923';
    ctx.lineWidth = 1.5;
    traceWeightedCondom();
    ctx.fill();

    // Heavy cloudy milky-amber pooled fluid filling the bottom half + sloshing liquid meniscus
    ctx.save();
    traceWeightedCondom();
    ctx.clip();
    const fillGrad = ctx.createRadialGradient(
      sloshX * 0.5 - 2,
      54,
      2,
      sloshX * 0.5,
      57,
      14
    );
    fillGrad.addColorStop(0, 'rgba(254, 249, 224, 0.96)');
    fillGrad.addColorStop(0.55, 'rgba(244, 232, 178, 0.94)');
    fillGrad.addColorStop(1, 'rgba(217, 194, 128, 0.95)');
    ctx.fillStyle = fillGrad;
    ctx.beginPath();
    ctx.moveTo(-14, 41 + sloshX * 0.45);
    ctx.quadraticCurveTo(sloshX * 0.35, 44 - sloshX * 0.25, 14, 41 - sloshX * 0.45);
    ctx.lineTo(15, 76);
    ctx.lineTo(-15, 76);
    ctx.closePath();
    ctx.fill();

    // Meniscus shimmer rim at top of fluid level
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-9, 41.5 + sloshX * 0.4);
    ctx.quadraticCurveTo(sloshX * 0.35, 44 - sloshX * 0.25, 9, 41.5 - sloshX * 0.4);
    ctx.stroke();
    ctx.restore();

    traceWeightedCondom();
    ctx.stroke();

    // Subtle taut latex rings on upper neck
    ctx.strokeStyle = 'rgba(120, 92, 74, 0.34)';
    ctx.lineWidth = 1.1;
    [16, 29].forEach((ry) => {
      ctx.beginPath();
      ctx.moveTo(-4.8, ry);
      ctx.quadraticCurveTo(0, ry + 2.2, 4.8, ry);
      ctx.stroke();
    });

    // Bright glossy specular streak down the heavy bulging pouch
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.6, 10);
    ctx.bezierCurveTo(-3.2, 26, -6.2 + sloshX * 0.35, 44, -4.6 + sloshX * 0.45, 62);
    ctx.stroke();
    ctx.restore();
  }

  // Norman the Nomad: Subtle drifting yeasty stink wisps near outer hips
  if (hasWartsAndStain) {
    const wispPhase = perfNow * 0.0022;
    ctx.save();
    ctx.strokeStyle = 'rgba(154, 163, 72, 0.44)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    [-1, 1].forEach((side, idx) => {
      const baseX = buttCX + side * (94 + cheekSpreadShift * 0.85);
      const baseY = buttCY - 12 - idx * 8;
      const swayA = Math.sin(wispPhase + idx * 2.1) * 5;
      const swayB = Math.cos(wispPhase * 1.3 + idx) * 6;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.bezierCurveTo(
        baseX + side * (6 + swayA),
        baseY - 16,
        baseX + side * (-4 + swayB),
        baseY - 30,
        baseX + side * (5 + swayA * 0.6),
        baseY - 46
      );
      ctx.stroke();
    });
    ctx.restore();
  }

  // Jace: Skinny chicken-leg thighs + Upgraded Baggy Skate Jeans (denim folds, yoke, shoelace belt, stitched pockets & skater boxers)
  if (isBoneySkater) {
    ctx.save();

    // Thin sinewy chicken-leg thighs descending into the wide sagging skate denim
    ([-1, 1] as const).forEach((lSide) => {
      const legGrad = ctx.createLinearGradient(buttCX + lSide * 14, buttCY + 6, buttCX + lSide * 44, buttCY + 6);
      legGrad.addColorStop(0, skinShadow);
      legGrad.addColorStop(0.45, skinMid);
      legGrad.addColorStop(0.72, skinTop);
      legGrad.addColorStop(1, skinShadow);
      ctx.fillStyle = legGrad;
      ctx.strokeStyle = skinOutline;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(buttCX + lSide * 14, buttCY + 5);
      ctx.quadraticCurveTo(buttCX + lSide * 30, buttCY + 4, buttCX + lSide * 43, buttCY + 6);
      ctx.quadraticCurveTo(buttCX + lSide * 39, buttCY + 16, buttCX + lSide * 36, buttCY + 26);
      ctx.lineTo(buttCX + lSide * 19, buttCY + 26);
      ctx.quadraticCurveTo(buttCX + lSide * 16, buttCY + 16, buttCX + lSide * 14, buttCY + 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle bony hamstring tendon line
      ctx.strokeStyle = 'rgba(138, 84, 62, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(buttCX + lSide * 27, buttCY + 9);
      ctx.lineTo(buttCX + lSide * 27, buttCY + 23);
      ctx.stroke();
    });

    // Dark interior hollow gap inside sagging boxer/jeans waistband
    ctx.fillStyle = 'rgba(30, 41, 59, 0.42)';
    ctx.beginPath();
    ctx.moveTo(buttCX - 76, buttCY + 15);
    ctx.quadraticCurveTo(buttCX, buttCY + 22, buttCX + 76, buttCY + 15);
    ctx.lineTo(buttCX + 74, buttCY + 21);
    ctx.quadraticCurveTo(buttCX, buttCY + 26, buttCX - 74, buttCY + 21);
    ctx.closePath();
    ctx.fill();

    // Striped skate boxer-brief waistband peeking above the sagged jeans
    const boxerGrad = ctx.createLinearGradient(buttCX - 82, buttCY + 13, buttCX + 82, buttCY + 13);
    boxerGrad.addColorStop(0, '#cbd5e1');
    boxerGrad.addColorStop(0.5, '#f1f5f9');
    boxerGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = boxerGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(buttCX - 77, buttCY + 13);
    ctx.quadraticCurveTo(buttCX, buttCY + 18.5, buttCX + 77, buttCY + 13);
    ctx.lineTo(buttCX + 83, buttCY + 23);
    ctx.quadraticCurveTo(buttCX, buttCY + 28.5, buttCX - 83, buttCY + 23);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Boxer crimson/slate elastic stripes
    ctx.strokeStyle = '#be123c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(buttCX - 76, buttCY + 16.5);
    ctx.quadraticCurveTo(buttCX, buttCY + 22, buttCX + 76, buttCY + 16.5);
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(buttCX - 78, buttCY + 19.5);
    ctx.quadraticCurveTo(buttCX, buttCY + 25, buttCX + 78, buttCY + 19.5);
    ctx.stroke();

    // Massive bunched baggy washed-indigo skate jeans barely clearing the poo firing line
    const jeansGrad = ctx.createLinearGradient(buttCX - 114, buttCY + 16, buttCX + 114, buttCY + 62);
    jeansGrad.addColorStop(0, '#273d5c');
    jeansGrad.addColorStop(0.18, '#486891');
    jeansGrad.addColorStop(0.36, '#365277');
    jeansGrad.addColorStop(0.54, '#5a7dab');
    jeansGrad.addColorStop(0.76, '#385478');
    jeansGrad.addColorStop(1, '#23354f');
    ctx.fillStyle = jeansGrad;
    ctx.strokeStyle = '#172030';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(buttCX - 86, buttCY + 15);
    ctx.quadraticCurveTo(buttCX, buttCY + 23.5, buttCX + 86, buttCY + 15);
    // Right chunky bunched hip drape
    ctx.bezierCurveTo(buttCX + 111, buttCY + 22, buttCX + 118, buttCY + 41, buttCX + 110, buttCY + 60);
    ctx.quadraticCurveTo(buttCX + 62, buttCY + 64, buttCX + 9, buttCY + 55.5);
    ctx.lineTo(buttCX, buttCY + 42.5);
    ctx.lineTo(buttCX - 9, buttCY + 55.5);
    ctx.quadraticCurveTo(buttCX - 62, buttCY + 64, buttCX - 110, buttCY + 60);
    // Left chunky bunched hip drape
    ctx.bezierCurveTo(buttCX - 118, buttCY + 41, buttCX - 111, buttCY + 22, buttCX - 86, buttCY + 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle washed-denim crease shadows & thigh-stack folds
    ctx.strokeStyle = 'rgba(20, 34, 54, 0.45)';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ([-1, 1] as const).forEach((dSide) => {
      ctx.beginPath();
      ctx.moveTo(buttCX + dSide * 92, buttCY + 28);
      ctx.quadraticCurveTo(buttCX + dSide * 86, buttCY + 42, buttCX + dSide * 100, buttCY + 54);
      ctx.moveTo(buttCX + dSide * 22, buttCY + 30);
      ctx.quadraticCurveTo(buttCX + dSide * 14, buttCY + 43, buttCX + dSide * 26, buttCY + 54);
      ctx.stroke();
    });

    // Classic angled denim back yoke seam & gold double-topstitching
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(buttCX - 83, buttCY + 20.5);
    ctx.quadraticCurveTo(buttCX, buttCY + 28.5, buttCX + 83, buttCY + 20.5);
    ctx.moveTo(buttCX - 96, buttCY + 27);
    ctx.quadraticCurveTo(buttCX, buttCY + 36, buttCX + 96, buttCY + 27);
    ctx.stroke();
    ctx.setLineDash([]);

    // Braided skater shoelace belt threaded loosely & knotted on left hip
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(buttCX - 80, buttCY + 20);
    ctx.quadraticCurveTo(buttCX, buttCY + 28, buttCX + 79, buttCY + 20);
    ctx.stroke();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(buttCX - 80, buttCY + 20);
    ctx.quadraticCurveTo(buttCX, buttCY + 28, buttCX + 79, buttCY + 20);
    ctx.stroke();
    ctx.setLineDash([]);
    // Dangling shoelace aglet ends
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(buttCX - 56, buttCY + 22);
    ctx.quadraticCurveTo(buttCX - 64, buttCY + 34, buttCX - 58, buttCY + 44);
    ctx.moveTo(buttCX - 56, buttCY + 22);
    ctx.quadraticCurveTo(buttCX - 48, buttCY + 33, buttCX - 51, buttCY + 42);
    ctx.stroke();

    // Belt loops with tiny brass bar-tack rivets
    [-58, -17, 17, 58].forEach((lx) => {
      ctx.fillStyle = '#476891';
      ctx.strokeStyle = '#172030';
      ctx.lineWidth = 1.3;
      ctx.fillRect(buttCX + lx - 3.2, buttCY + 16, 6.4, 9.5);
      ctx.strokeRect(buttCX + lx - 3.2, buttCY + 16, 6.4, 9.5);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(buttCX + lx - 1.5, buttCY + 17.5, 3, 1.4);
    });

    // Oversized sagging skater back pockets with stitched wave motif & copper rivets
    ([-1, 1] as const).forEach((pSide) => {
      const px = buttCX + pSide * 58;
      const py = buttCY + 31;
      ctx.fillStyle = 'rgba(38, 60, 92, 0.78)';
      ctx.strokeStyle = '#172030';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px - 18, py);
      ctx.lineTo(px + 18, py);
      ctx.lineTo(px + 16, py + 17.5);
      ctx.lineTo(px, py + 23);
      ctx.lineTo(px - 16, py + 17.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Gold pocket wave stitch
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(px - 14, py + 8);
      ctx.quadraticCurveTo(px, py + 13, px + 14, py + 8);
      ctx.stroke();

      // Copper pocket corner rivets
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.arc(px - 15.5, py + 2.2, 1.35, 0, Math.PI * 2);
      ctx.arc(px + 15.5, py + 2.2, 1.35, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  // Nigel: Upgraded Tactical Cycling Harness Strap (woven webbing, stitched edges, beveled anodized buckle) + Animated Bidon Bottle
  if (isFlappingCyclist) {
    ctx.save();
    const strapLeftX = buttCX - 87 - leftSlapBounce * 0.65 - leftCyclistFlap * 0.45;
    const strapRightX = buttCX + 87 + rightSlapBounce * 0.65 + rightCyclistFlap * 0.45;
    const strapY = buttCY - 44;

    // Deep compression shadow indent beneath strap across loose skin
    ctx.strokeStyle = 'rgba(68, 30, 14, 0.46)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(strapLeftX - 1, strapY + 11.8);
    ctx.quadraticCurveTo(buttCX, strapY + 3.2, strapRightX + 1, strapY + 11.8);
    ctx.stroke();

    // Heavy ballistic nylon tactical webbing strap
    const strapGrad = ctx.createLinearGradient(buttCX, strapY - 8, buttCX, strapY + 12);
    strapGrad.addColorStop(0, '#334155');
    strapGrad.addColorStop(0.5, '#1e293b');
    strapGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = strapGrad;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(strapLeftX, strapY);
    ctx.quadraticCurveTo(buttCX, strapY - 9, strapRightX, strapY);
    ctx.lineTo(strapRightX + 3, strapY + 10.5);
    ctx.quadraticCurveTo(buttCX, strapY + 1.5, strapLeftX - 3, strapY + 10.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dual edge nylon box-stitches
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = 0.85;
    ctx.setLineDash([2.5, 2.5]);
    ctx.beginPath();
    ctx.moveTo(strapLeftX + 2, strapY + 1.8);
    ctx.quadraticCurveTo(buttCX, strapY - 7.1, strapRightX - 2, strapY + 1.8);
    ctx.moveTo(strapLeftX + 1, strapY + 8.6);
    ctx.quadraticCurveTo(buttCX, strapY - 0.3, strapRightX - 1, strapY + 8.6);
    ctx.stroke();
    ctx.setLineDash([]);

    // Reflective neon-cyan safety stripe with central bright core
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(strapLeftX + 4, strapY + 5.2);
    ctx.quadraticCurveTo(buttCX, strapY - 3.8, strapRightX - 4, strapY + 5.2);
    ctx.stroke();
    ctx.strokeStyle = '#a5f3fc';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(strapLeftX + 6, strapY + 5.2);
    ctx.quadraticCurveTo(buttCX, strapY - 3.8, strapRightX - 6, strapY + 5.2);
    ctx.stroke();

    // Beveled anodized aluminum quick-release tactical buckle centered over cleft
    const bkGrad = ctx.createLinearGradient(buttCX - 12, strapY - 11, buttCX + 12, strapY + 5);
    bkGrad.addColorStop(0, '#64748b');
    bkGrad.addColorStop(0.5, '#334155');
    bkGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bkGrad;
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(buttCX - 12, strapY - 11, 24, 15.5, 3.5);
    ctx.fill();
    ctx.stroke();

    // Side release prongs + cyan pull tab
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(buttCX - 14.5, strapY - 7.5, 3.2, 8.5);
    ctx.fillRect(buttCX + 11.3, strapY - 7.5, 3.2, 8.5);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.roundRect(buttCX - 6.5, strapY - 5.5, 13, 4.5, 1.5);
    ctx.fill();

    // Mounted Contoured Cycling Bidon Bottle & Alloy Cage Strapped to Right Outer Cheek/Hip
    const bX = strapRightX - 10;
    const bY = strapY + 14;
    ctx.save();
    ctx.translate(bX, bY);
    ctx.rotate(0.28 + rightCyclistFlap * 0.018);

    // Bottle shadow onto cheek/hip
    ctx.fillStyle = 'rgba(15, 42, 56, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-2.5, 3, 12.2, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ergonomic pinched-waist translucent squeeze bidon bottle
    const botGrad = ctx.createLinearGradient(-11.5, -16, 11.5, 20);
    botGrad.addColorStop(0, '#f0fdfa');
    botGrad.addColorStop(0.35, '#a5f3fc');
    botGrad.addColorStop(0.75, '#22d3ee');
    botGrad.addColorStop(1, '#0891b2');
    ctx.fillStyle = botGrad;
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = 1.85;
    ctx.beginPath();
    ctx.moveTo(-9.5, -14);
    ctx.lineTo(9.5, -14);
    ctx.quadraticCurveTo(11.5, -6, 9.2, -1);
    ctx.quadraticCurveTo(11.8, 7, 10.5, 16);
    ctx.quadraticCurveTo(10, 20.5, 6, 20.5);
    ctx.lineTo(-6, 20.5);
    ctx.quadraticCurveTo(-10, 20.5, -10.5, 16);
    ctx.quadraticCurveTo(-11.8, 7, -9.2, -1);
    ctx.quadraticCurveTo(-11.5, -6, -9.5, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated sloshing electrolyte liquid level inside bottle
    const sloshTilt = Math.sin(now * 0.008) * 1.4 + rightCyclistFlap * 0.65;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-8.2, -12);
    ctx.lineTo(8.2, -12);
    ctx.quadraticCurveTo(10.0, -6, 8.0, -1);
    ctx.quadraticCurveTo(10.2, 7, 9.2, 15.5);
    ctx.quadraticCurveTo(8.8, 19.2, 5.5, 19.2);
    ctx.lineTo(-5.5, 19.2);
    ctx.quadraticCurveTo(-8.8, 19.2, -9.2, 15.5);
    ctx.quadraticCurveTo(-10.2, 7, -8.0, -1);
    ctx.quadraticCurveTo(-10.0, -6, -8.2, -12);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = 'rgba(2, 132, 199, 0.52)';
    ctx.beginPath();
    ctx.moveTo(-12, -2 + sloshTilt);
    ctx.quadraticCurveTo(0, -4.5 - sloshTilt * 0.5, 12, -2 - sloshTilt);
    ctx.lineTo(12, 22);
    ctx.lineTo(-12, 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-11, -2 + sloshTilt);
    ctx.quadraticCurveTo(0, -4.5 - sloshTilt * 0.5, 11, -2 - sloshTilt);
    ctx.stroke();
    ctx.restore();

    // Graduation ml tick marks & curved glossy highlight
    ctx.strokeStyle = 'rgba(8, 51, 68, 0.45)';
    ctx.lineWidth = 1.0;
    [-6, 0, 6, 12].forEach((ty) => {
      ctx.beginPath();
      ctx.moveTo(-8.5, ty);
      ctx.lineTo(-5.2, ty);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5.6, -10);
    ctx.lineTo(6.2, 14);
    ctx.stroke();

    // Knurled sport screw cap + bite valve nozzle
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10.8, -21.5, 21.6, 8.2, 3);
    ctx.fill();
    ctx.stroke();
    // Cap knurl ridges
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 0.9;
    [-6, -2, 2, 6].forEach((rx) => {
      ctx.beginPath();
      ctx.moveTo(rx, -20.5);
      ctx.lineTo(rx, -14.5);
      ctx.stroke();
    });
    ctx.fillStyle = '#22d3ee';
    ctx.strokeStyle = '#083344';
    ctx.beginPath();
    ctx.roundRect(-3.6, -27.5, 7.2, 6.5, 2);
    ctx.fill();
    ctx.stroke();

    // Brushed alloy bottle cage retention arms + hex bolts
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-11.5, -5.5);
    ctx.quadraticCurveTo(0, -3.5, 11.5, -5.5);
    ctx.moveTo(-11.5, 9.5);
    ctx.quadraticCurveTo(0, 11.5, 11.5, 9.5);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, -4.6, 1.8, 0, Math.PI * 2);
    ctx.arc(0, 10.4, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  // 5. Pulsing Effort Vein Marks
  if (tension > 52 && !isSevered) {
    const pulseScale = 0.8 + ((tension - 52) / 48) * 0.35 + Math.sin(now * (0.015 + tension * 0.0002)) * 0.22;
    const drawStrainVein = (vx: number, vy: number) => {
      ctx.save();
      ctx.translate(vx, vy);
      ctx.scale(pulseScale, pulseScale);
      ctx.strokeStyle = tension > 80 ? '#9f2a3e' : '#c44b57';
      ctx.lineWidth = tension > 80 ? 2.4 : 1.9;
      ctx.lineCap = 'round';
      for (let q = 0; q < 4; q++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(2, 2);
        ctx.quadraticCurveTo(4, 5, 7, 3);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawStrainVein(buttCX - 56 - cheekSpreadShift * 0.5, buttCY - 46);
    if (tension > 66) {
      drawStrainVein(buttCX + 56 + cheekSpreadShift * 0.5, buttCY - 46);
    }
    if (tension > 84) {
      ctx.save();
      ctx.font = '900 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(159, 42, 62, ${0.7 + Math.sin(now * 0.02) * 0.3})`;
      ctx.fillText('RELEASE OR [F] VENT!', buttCX, buttCY - 88);
      ctx.restore();
    }
  }

  // 6. Central Entrance Area in Mild Gap (Driven by Adaptable Ass Engine apertureScale)
  const isEmerging = !isSevered && lengthCm > 0.15;
  const emergeRatio = isEmerging ? Math.min(1, lengthCm / 12) : 0;
  const afterglowElapsedSec =
    isSevered && severedAt > 0 ? Math.max(0, (perfNow - severedAt) / 1000) : 2;
  const afterglowRecovery = isSevered ? Math.max(0, 1 - afterglowElapsedSec / 1.4) : 0;

  const ringWidth =
    (isSevered
      ? 21 + afterglowRecovery * 9
      : (isPushing ? 33 : 26) + emergeRatio * 6 + totalSpread * 0.35) * anatomy.apertureScale;
  const ringHeight =
    (isSevered
      ? 8.5 + afterglowRecovery * 5.5
      : (isPushing ? 15.5 : 11.5) + emergeRatio * 3.2) *
    (0.6 + anatomy.apertureScale * 0.4);

  // Warm subsurface scattering outer peach-rose (or chartreuse-olive for Guy Manson) halo
  const haloGrad = ctx.createRadialGradient(buttCX, buttCY, ringWidth * 0.4, buttCX, buttCY, ringWidth * 1.45);
  haloGrad.addColorStop(
    0,
    isGreenAlien
      ? 'rgba(138, 188, 92, 0.36)'
      : isBrownSkin
      ? 'rgba(189, 124, 109, 0.36)'
      : 'rgba(241, 179, 166, 0.44)'
  );
  haloGrad.addColorStop(1, isGreenAlien ? 'rgba(138, 188, 92, 0)' : 'rgba(241, 179, 166, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.ellipse(buttCX, buttCY, ringWidth * 1.45, ringHeight * 1.45, 0, 0, Math.PI * 2);
  ctx.fill();

  const rimGrad = ctx.createRadialGradient(buttCX, buttCY, 3, buttCX, buttCY, ringWidth);
  if (tension > 75) {
    rimGrad.addColorStop(0, isGreenAlien ? '#c2de78' : '#e39e98');
    rimGrad.addColorStop(0.55, isGreenAlien ? '#8ab04e' : '#c4716d');
    rimGrad.addColorStop(1, isGreenAlien ? '#55752a' : '#8c4443');
  } else {
    rimGrad.addColorStop(0, isGreenAlien ? '#9fd16b' : isBrownSkin ? '#b37a69' : '#eab6ab');
    rimGrad.addColorStop(0.55, isGreenAlien ? '#6ea145' : isBrownSkin ? '#8c554a' : '#c07a74');
    rimGrad.addColorStop(1, isGreenAlien ? '#456b26' : isBrownSkin ? '#5e342d' : '#854e48');
  }

  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.ellipse(buttCX, buttCY, ringWidth, ringHeight, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isGreenAlien
    ? 'rgba(32, 58, 16, 0.48)'
    : isBrownSkin
    ? 'rgba(64, 30, 24, 0.42)'
    : 'rgba(116, 66, 58, 0.36)';
  ctx.lineWidth = 1.25;
  const foldCount = 10;
  for (let f = 0; f < foldCount; f++) {
    const a = (f * Math.PI * 2) / foldCount;
    ctx.beginPath();
    ctx.moveTo(buttCX + Math.cos(a) * (ringWidth * 0.38), buttCY + Math.sin(a) * (ringHeight * 0.38));
    ctx.lineTo(buttCX + Math.cos(a) * (ringWidth * 0.92), buttCY + Math.sin(a) * (ringHeight * 0.92));
    ctx.stroke();
  }

  const innerRx = ringWidth * (isEmerging ? 0.66 : isSevered ? 0.36 + afterglowRecovery * 0.24 : 0.56);
  const innerRy = ringHeight * (isEmerging ? 0.62 : isSevered ? 0.34 + afterglowRecovery * 0.24 : 0.5);
  ctx.fillStyle = isGreenAlien ? '#243d14' : isBrownSkin ? '#42211b' : '#5e312c';
  ctx.beginPath();
  ctx.ellipse(buttCX, buttCY, innerRx, innerRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Translucent pastel moisture bead & drip trail around collar during mid/full pass or afterglow
  if (isEmerging || afterglowRecovery > 0.05) {
    const juiceRgba =
      mealDrinkId === 'chili_milk'
        ? 'rgba(247, 178, 164, 0.55)'
        : mealDrinkId === 'matcha_soy'
        ? 'rgba(182, 224, 198, 0.55)'
        : 'rgba(247, 224, 174, 0.58)';
    ctx.fillStyle = juiceRgba;
    ctx.beginPath();
    ctx.ellipse(buttCX, buttCY + innerRy * 0.85, innerRx * 0.82, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    if (emergeRatio > 0.45 && !isSevered) {
      const dripY = buttCY + innerRy + ((now * 0.03) % 14);
      ctx.beginPath();
      ctx.arc(buttCX - innerRx * 0.48, dripY, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle moist specular catchlight near entrance rim (boosted during afterglow wetness)
  ctx.fillStyle = `rgba(255, 248, 242, ${isSevered ? 0.52 : 0.36})`;
  ctx.beginPath();
  ctx.ellipse(buttCX - ringWidth * 0.28, buttCY - ringHeight * 0.36, 5.2, 1.8, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Norman the Nomad: Long swollen drooping purplish-crimson hemorrhoid hanging from anal collar
  if (hasWartsAndStain) {
    const hSway =
      Math.sin(perfNow * 0.0042) * 2.1 +
      (leftSlapBounce + rightSlapBounce) * 0.28 +
      (isFarting ? fartFlutter * 0.75 : 0);
    const hPushSwell = isPushing ? 1.16 : 1.0;
    const hOriginX = buttCX + 6;
    const hOriginY = buttCY + ringHeight * 0.45;
    const hDrop = 27 * hPushSwell;

    ctx.save();
    ctx.translate(hOriginX, hOriginY);
    ctx.rotate(hSway * 0.032);

    // Subtle shadow behind drooping hemorrhoid sac
    ctx.fillStyle = 'rgba(54, 16, 26, 0.3)';
    ctx.beginPath();
    ctx.ellipse(1.5, hDrop * 0.56, 6.2 * hPushSwell, hDrop * 0.48, 0.06, 0, Math.PI * 2);
    ctx.fill();

    // Swollen plum-crimson drooping sac attached by narrow stalk to anal rim
    const hemGrad = ctx.createRadialGradient(-1.5, hDrop * 0.62, 1.5, 0, hDrop * 0.58, 12);
    hemGrad.addColorStop(0, '#dc5a6c');
    hemGrad.addColorStop(0.55, '#9f2848');
    hemGrad.addColorStop(1, '#58122b');
    ctx.fillStyle = hemGrad;
    ctx.strokeStyle = '#3f0c1e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2.4, -1);
    ctx.bezierCurveTo(-2.8, 6, -6.8 * hPushSwell, hDrop * 0.58, -5.2 * hPushSwell, hDrop * 0.88);
    ctx.bezierCurveTo(-3.2 * hPushSwell, hDrop + 3.5, 3.8 * hPushSwell, hDrop + 3.5, 5.6 * hPushSwell, hDrop * 0.86);
    ctx.bezierCurveTo(7.0 * hPushSwell, hDrop * 0.55, 2.8, 6, 2.4, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Engorged purple vein line + shiny wet catchlight on bulbous tip
    ctx.strokeStyle = 'rgba(59, 7, 100, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.5, 5);
    ctx.quadraticCurveTo(2.4, hDrop * 0.52, -0.8, hDrop * 0.82);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 228, 232, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-2.0, hDrop * 0.65, 1.7, 4.2, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Gentle soft steam wisps rising during full pass or afterglow
  if ((emergeRatio > 0.65 || (isSevered && afterglowElapsedSec < 3.5)) && !isFlushing) {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 250, 242, ${isSevered ? 0.42 : 0.32})`;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let st = 0; st < 3; st++) {
      const sx = buttCX + (st - 1) * 14;
      const sy = buttCY - 12 - ((now * 0.025 + st * 11) % 20);
      ctx.beginPath();
      ctx.moveTo(sx, sy + 8);
      ctx.quadraticCurveTo(sx + (st % 2 === 0 ? 4 : -4), sy + 2, sx, sy - 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7. Fart Shockwave Crescents when Farting
  if (isFarting) {
    const waveOffset = ((now % 240) / 240) * 20;
    ctx.strokeStyle = `rgba(132, 204, 22, ${1 - waveOffset / 22})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(buttCX, buttCY + 8 + waveOffset, 28 + waveOffset, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // 8. Nurse Brenda: blue scrubs waistband and a gloved hand on the cheek
  if (playerSkinId === 'midwife') {
    const handX = buttCX + 58 + cheekSpreadShift * 0.45 + rightSlapBounce * 0.35;
    const handY = buttCY - 6 + rightSlapBounce * 0.55 + fartFlutter * 2;
    ctx.save();
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(buttCX - 118, buttCY - 118);
    ctx.quadraticCurveTo(buttCX, buttCY - 78, buttCX + 118, buttCY - 118);
    ctx.lineTo(buttCX + 104, buttCY - 66);
    ctx.quadraticCurveTo(buttCX, buttCY - 96, buttCX - 104, buttCY - 66);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(30,58,138,0.55)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(buttCX - 102, buttCY - 62);
    ctx.quadraticCurveTo(buttCX, buttCY - 92, buttCX + 102, buttCY - 62);
    ctx.stroke();

    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(buttCX - 104, buttCY - 68);
    ctx.quadraticCurveTo(buttCX, buttCY - 98, buttCX + 104, buttCY - 68);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(191,219,254,0.7)';
    ctx.lineWidth = 2;
    for (const fold of [-56, 44]) {
      ctx.beginPath();
      ctx.moveTo(buttCX + fold, buttCY - 92);
      ctx.quadraticCurveTo(buttCX + fold + 6, buttCY - 80, buttCX + fold + 2, buttCY - 68);
      ctx.stroke();
    }

    const strokeGlove = (color: string, extraWidth: number) => {
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineWidth = 7 + extraWidth;
      ctx.beginPath();
      ctx.ellipse(handX, handY, 50, 40, 0.35, Math.PI * 0.15, Math.PI * 1.25);
      ctx.stroke();
      ctx.lineWidth = 5 + extraWidth;
      for (let f = 0; f < 4; f++) {
        ctx.beginPath();
        ctx.moveTo(handX + 34 + f * 6, handY + 26);
        ctx.quadraticCurveTo(handX + 37 + f * 6, handY + 42, handX + 32 + f * 6, handY + 52 - f * 3);
        ctx.stroke();
      }
    };
    strokeGlove('#075985', 3);
    strokeGlove('#e0f2fe', 0);
    ctx.restore();
  }

  ctx.restore();
}

function drawInspectionCaliperOverlay(
  ctx: CanvasRenderingContext2D,
  nodes: VerletNode[],
  measuredCm: number,
  targetCm: number | undefined,
  isSnapped: boolean,
  isGoldenAscended: boolean
) {
  let minY = Infinity;
  let minX = Infinity;
  let maxX = -Infinity;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.y - n.radius < minY) minY = n.y - n.radius;
    if (n.x - n.radius < minX) minX = n.x - n.radius;
    if (n.x + n.radius > maxX) maxX = n.x + n.radius;
  }

  if (!Number.isFinite(minY) || !Number.isFinite(minX)) return;

  // The log floats on its side, so the caliper lies along the top of it
  const railY = minY - 16;
  const midX = (minX + maxX) * 0.5;
  const jawStart = minY - 2;
  const accent = isGoldenAscended ? '#a87414' : isSnapped ? '#b4362a' : '#1d5c7a';

  ctx.save();

  for (const [colour, lineWidth] of [
    ['#faf3e6', 4.2],
    [accent, 2.2]
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(minX, jawStart);
    ctx.lineTo(minX, railY - 6);
    ctx.moveTo(maxX, jawStart);
    ctx.lineTo(maxX, railY - 6);
    ctx.moveTo(minX, railY);
    ctx.lineTo(maxX, railY);
    ctx.stroke();
  }

  // Caliper tick marks along the rail
  const span = Math.max(10, maxX - minX);
  const ticks = Math.max(4, Math.min(14, Math.floor(span / 12)));
  ctx.strokeStyle = '#5c4a40';
  ctx.lineWidth = 1.4;
  for (let t = 1; t < ticks; t++) {
    const tx = minX + (span * t) / ticks;
    ctx.beginPath();
    ctx.moveTo(tx, railY);
    ctx.lineTo(tx, railY + (t % 2 === 0 ? 7 : 4));
    ctx.stroke();
  }

  // Cream Readout Plaque anchored to the caliper midpoint
  const deltaText =
    targetCm !== undefined
      ? `DELTA ${measuredCm - targetCm >= 0 ? '+' : ''}${(measuredCm - targetCm).toFixed(2)} cm`
      : isSnapped
      ? 'FRACTURED SPECIMEN'
      : isGoldenAscended
      ? '24K TOP 10% GOLD'
      : 'JUDGE CALIPER';

  const boxW = 114;
  const boxH = 38;
  const boxX = midX - boxW / 2;
  const boxY = railY - boxH - 8;

  ctx.fillStyle = 'rgba(250, 243, 230, 0.95)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = accent;
  ctx.font = '800 9px JetBrains Mono, monospace';
  ctx.fillText(deltaText, boxX + 8, boxY + 13);

  ctx.fillStyle = '#2b211c';
  ctx.font = '900 14px JetBrains Mono, monospace';
  ctx.fillText(`${measuredCm.toFixed(1)} cm`, boxX + 8, boxY + 30);

  ctx.restore();
}

function drawFartPuffs(ctx: CanvasRenderingContext2D, puffs: FartParticle[], dtScale: number = 1) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.x += p.vx * dtScale;
    p.y += p.vy * dtScale;
    p.radius += 0.8 * dtScale;
    p.alpha -= 0.035 * dtScale;

    if (p.alpha <= 0) {
      puffs.splice(i, 1);
    } else if (p.isLaser) {
      // Guy Manson retro sci-fi ray gun laser fart beam!
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      const beamLen = Math.max(14, p.radius * 1.45);
      const beamColor = p.laserColor || '#a3e635';
      ctx.globalAlpha = Math.min(1, p.alpha * 1.1);
      ctx.lineCap = 'round';
      // Outer neon plasma glow
      ctx.strokeStyle = beamColor;
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(-beamLen * 0.5, 0);
      ctx.lineTo(beamLen * 0.5, 0);
      ctx.stroke();
      // White-hot laser core
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(-beamLen * 0.42, 0);
      ctx.lineTo(beamLen * 0.48, 0);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = `rgba(163, 230, 53, ${p.alpha * 0.7})`;
      ctx.strokeStyle = `rgba(101, 163, 13, ${p.alpha * 0.9})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (p.musicNote) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.sin(p.rotation + p.alpha * 6) * 0.25);
        ctx.font = `900 ${Math.round(13 + p.radius * 0.25)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = `rgba(28, 25, 23, ${Math.min(1, p.alpha * 1.15)})`;
        ctx.fillStyle = `rgba(253, 224, 71, ${Math.min(1, p.alpha * 1.15)})`;
        ctx.strokeText(p.musicNote, 0, 0);
        ctx.fillText(p.musicNote, 0, 0);
        ctx.restore();
      }
    }
  }
}

function drawSeatPoopSplatters(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  splatters: SeatPoopSplatter[],
  target: 'seat' | 'bowlRim'
) {
  if (!splatters.length) return;
  ctx.save();
  for (let i = 0; i < splatters.length; i++) {
    const sp = splatters[i];
    if (sp.target !== target) continue;
    const x = anchorX + sp.dx;
    const y = anchorY + sp.dy;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(sp.rot);

    // Subtle shadow underneath dollop on white porcelain
    ctx.fillStyle = 'rgba(30, 15, 5, 0.24)';
    ctx.beginPath();
    ctx.ellipse(1.2, 1.6, sp.rx, sp.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Main sculpted poop dollop
    ctx.fillStyle = sp.color;
    ctx.strokeStyle = sp.stroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, sp.rx, sp.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy specular fleck so it reads wet & fresh
    ctx.fillStyle = sp.highlight;
    ctx.beginPath();
    ctx.ellipse(-sp.rx * 0.28, -sp.ry * 0.28, sp.rx * 0.36, sp.ry * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(-sp.rx * 0.32, -sp.ry * 0.34, 1.0, 0, Math.PI * 2);
    ctx.fill();

    // Surrounding micro-splatter droplets
    ctx.fillStyle = sp.color;
    ctx.strokeStyle = sp.stroke;
    ctx.lineWidth = 0.9;
    for (let d = 0; d < sp.dots.length; d++) {
      const dt = sp.dots[d];
      ctx.beginPath();
      ctx.arc(dt.ox, dt.oy, dt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
  ctx.restore();
}

function drawShartSpray(
  ctx: CanvasRenderingContext2D,
  drops: ShartSprayParticle[],
  dtScale: number = 1
) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.x += d.vx * dtScale;
    d.y += d.vy * dtScale;
    d.vy += 0.34 * dtScale;
    d.vx *= Math.pow(0.96, dtScale);
    d.alpha -= 0.028 * dtScale;

    if (d.alpha <= 0 || d.y > 540) {
      drops.splice(i, 1);
    } else {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, d.alpha));
      ctx.fillStyle = d.color;
      ctx.strokeStyle = d.stroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.radius * 1.15, d.radius * 0.85, Math.atan2(d.vy, d.vx), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawSplashDrops(ctx: CanvasRenderingContext2D, drops: SplashDrop[], dtScale: number = 1) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.x += d.vx * dtScale;
    d.y += d.vy * dtScale;
    d.vy += 0.36 * dtScale;
    d.alpha -= 0.02 * dtScale;

    if (d.alpha <= 0 || d.y > 600) {
      drops.splice(i, 1);
    } else {
      ctx.fillStyle = `rgba(186, 230, 253, ${d.alpha})`;
      ctx.strokeStyle = `rgba(14, 165, 233, ${d.alpha * 0.85})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

function drawSweatDrops(
  ctx: CanvasRenderingContext2D,
  drops: Array<{ x: number; y: number; vx: number; vy: number; life: number }>,
  dtScale: number = 1
) {
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.x += d.vx * dtScale;
    d.y += d.vy * dtScale;
    d.vy += 0.22 * dtScale;
    d.life -= 0.04 * dtScale;
    if (d.life <= 0) {
      drops.splice(i, 1);
    } else {
      ctx.fillStyle = `rgba(56, 189, 248, ${d.life * 0.9})`;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, 3, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawScissorSnipFlash(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  cutY: number,
  isQuick: boolean
) {
  ctx.save();
  ctx.strokeStyle = isQuick ? '#f59e0b' : '#cbd5e1';
  ctx.lineWidth = isQuick ? 5.5 : 4;
  ctx.lineCap = 'round';

  ctx.beginPath();
  ctx.moveTo(centerX - 50, cutY - 12);
  ctx.lineTo(centerX + 6, cutY);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(centerX + 50, cutY - 12);
  ctx.lineTo(centerX - 6, cutY);
  ctx.stroke();

  ctx.strokeStyle = isQuick ? '#e11d48' : '#dc2626';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(centerX - 54, cutY - 14, 8, 0, Math.PI * 2);
  ctx.arc(centerX + 54, cutY - 14, 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(centerX, cutY, isQuick ? 12 : 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
