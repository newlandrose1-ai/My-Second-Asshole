import { ComposedMealProfile, PlayerSkinId } from '../types/game';

export type AssSlapTone =
  | 'crisp_firm'
  | 'heavy_fleshy'
  | 'papery_dry'
  | 'rubbery_alien'
  | 'cold_metal'
  | 'light_boney'
  | 'flappy_wet';

export type AssSurfaceMaterial =
  | 'firm_taut'
  | 'organic'
  | 'senior'
  | 'soft_flab'
  | 'alien_matte'
  | 'brushed_steel';

export interface AssAnatomyProfile {
  /** Lateral width offset in canvas px (-24 narrow/boney .. +64 massive) */
  widthOffset: number;
  /** Vertical lower hang offset in canvas px (-4 lifted firm .. +34 heavy muffin) */
  dropOffset: number;
  /** Upper waist/hip flare offset in canvas px */
  waistSpread: number;
  /** Center horizontal offset multiplier for cheek crest */
  centerSpreadOffset: number;
  /** Upper hip taper offset */
  hipTopOffset: number;
  /** Lower apex offset */
  lowerApexOffset: number;
  /** Upper glute roundness factor (0.75 = angular, 1.25 = plush) */
  upperFullness: number;
  /** Lower curve fullness factor (0.75 = flat, 1.3 = drooping heavy) */
  lowerRoundness: number;
  /** Base cleft separation at rest (px) */
  cleftGapBase: number;
  /** Central exit diameter multiplier (1.0 standard, 1.24 Big Pete gaping hole) */
  apertureScale: number;
  /** Material shading profile */
  surfaceMaterial: AssSurfaceMaterial;
  /** Warm subsurface glow & porcelain bounce light strength (0..1) */
  subsurfaceStrength: number;
  /** Specular highlight tightness & sheen strength (0..1) */
  specularCrispness: number;
}

export interface AssPhysicsProfile {
  /** Tissue density/firmness: 0.0 (ultra-loose flap) -> 0.78 (Big Pete firm) -> 1.0 (solid steel) */
  firmness: number;
  /** Whole-cheek translational jiggle multiplier (inversely tied to firmness) */
  jiggleScale: number;
  /** Jiggle spring frequency in rad/s */
  jiggleFreq: number;
  /** Jiggle exponential decay rate */
  jiggleDecay: number;
  /** Concentric surface shockwave ripple intensity across the cheek (0..1.5, highest on firm asses) */
  rippleScale: number;
  /** Traveling surface compression wave propagation speed */
  rippleSpeed: number;
  /** Number of concentric shockwave ripple rings rendered per slap */
  rippleRingCount: number;
  /** Continuous flapping/oscillation multiplier (Nigel 1.0, rest 0) */
  flapAmpScale: number;
  /** Gentle slow summer-breeze pendulum sway for deep sagging cheeks (Ol' Nancy 1.0) */
  breezeSwayScale?: number;
  /** Under-cheek sub-fold bird-wing flap multiplier (Tina-Mae 1.0) */
  subFoldFlapScale?: number;
  /** Weighted dangling condom pendulum physics multiplier (Pride Month Percy 1.0) */
  condomSwayScale?: number;
  /** How much strain causes cheeks to tremble/clench (0 = rigid steel, 1 = normal, 1.25 = nervous) */
  clenchResponsiveness: number;
  /** Inner edge flutter amplitude while farting */
  fartFlutterScale: number;
  /** Secondary accessory/twin lag response */
  accessoryBounceScale: number;
}

export interface AssAudioProfile {
  slapTone: AssSlapTone;
  /** 0.85 .. 1.45 loudness multiplier (Big Pete's firmer cheeks crack louder!) */
  slapVolume: number;
  /** Pitch & resonance multiplier */
  slapPitchMult: number;
}

export interface AssGameplayProfile {
  playstyleTitle: string;
  playstyleSummary: string;
  pushSpeedMult: number;
  tensileStrengthMult: number;
  tensionRiseMult: number;
  cooldownMult: number;
  fartVentMult: number;
  bonusWeightMult: number;
  girthScaleMult: number;
  qualityGainMult: number;
  slapRiskMod: number;
  slapBonusMult: number;
  shartChanceMult: number;
  scoreMult: number;
}

export interface AssProfile {
  id: PlayerSkinId;
  anatomy: AssAnatomyProfile;
  physics: AssPhysicsProfile;
  audio: AssAudioProfile;
  gameplay: AssGameplayProfile;
}

export interface AssMotionFrame {
  isRigid: boolean;
  slapElapsedSec: number;
  isRecentlySlapped: boolean;
  /** Whole-cheek slap displacement (big on soft asses, subtle & tight on firm asses, 0 on steel) */
  leftSlapBounce: number;
  rightSlapBounce: number;
  /** Brief vertical compression indent on the slapped cheek immediately at impact */
  leftSlapIndent: number;
  rightSlapIndent: number;
  /** Traveling surface compression ripple state (strong on firm asses like Big Pete) */
  rippleActive: boolean;
  rippleProgress: number; // 0..1 across ripple lifetime
  rippleStrength: number; // decaying amplitude 0..1.5
  rippleRingCount: number;
  rippleSpeed: number;
  /** Continuous flapping displacement (Nigel's loose weight-loss skin) */
  leftFlap: number;
  rightFlap: number;
  /** Slow dreamy summer breeze pendulum sway (Ol' Nancy) */
  breezeSwayX: number;
  breezeSwayY: number;
  /** Heavy flab sub-fold wing flap angle & vertical lift (Tina-Mae) */
  wingFlapAngle: number;
  wingFlapLift: number;
  /** Weighted filled condom pendulum swing angle, gravity stretch & fluid slosh (Pride Month Percy) */
  condomSwingAngle: number;
  condomStretch: number;
  condomSloshX: number;
  /** Strain clench, muscle bulge & fart flutter */
  clenchIn: number;
  strainBulge: number;
  trembleX: number;
  trembleY: number;
  fartFlutter: number;
  totalSpread: number;
  cleftGap: number;
  cheekSpreadShift: number;
}

export interface EffectiveGameplayStats {
  pushSpeedMult: number;
  tensileStrengthMult: number;
  tensionRiseMult: number;
  cooldownMult: number;
  fartVentMult: number;
  bonusWeightMult: number;
  girthScale: number;
  qualityGainMult: number;
  slapRiskMod: number;
  slapBonusMult: number;
  shartChanceMult: number;
  scoreMult: number;
}

const clampStat = (val: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number(val.toFixed(3))));

const BASE_ASS_PROFILES: Record<Exclude<PlayerSkinId, 'midwife'>, AssProfile> = {
  big_pete: {
    id: 'big_pete',
    anatomy: {
      widthOffset: 4,
      dropOffset: -3,
      waistSpread: 4,
      centerSpreadOffset: 2,
      hipTopOffset: 3,
      lowerApexOffset: 7,
      upperFullness: 1.08,
      lowerRoundness: 0.96,
      cleftGapBase: 4.8,
      apertureScale: 1.24,
      surfaceMaterial: 'firm_taut',
      subsurfaceStrength: 0.92,
      specularCrispness: 0.88
    },
    physics: {
      firmness: 0.78,
      jiggleScale: 0.24,
      jiggleFreq: 48,
      jiggleDecay: 8.6,
      rippleScale: 1.42,
      rippleSpeed: 1.4,
      rippleRingCount: 3,
      flapAmpScale: 0,
      clenchResponsiveness: 0.72,
      fartFlutterScale: 0.72,
      accessoryBounceScale: 0.4
    },
    audio: {
      slapTone: 'crisp_firm',
      slapVolume: 1.42,
      slapPitchMult: 0.95
    },
    gameplay: {
      playstyleTitle: 'Firm Glutes · Gaping Exit',
      playstyleSummary: '+14% girth & mass · +25% louder smack payout (-10% drop risk) · +15% Fart vent',
      pushSpeedMult: 1.02,
      tensileStrengthMult: 1.06,
      tensionRiseMult: 1.06,
      cooldownMult: 0.94,
      fartVentMult: 1.15,
      bonusWeightMult: 1.12,
      girthScaleMult: 1.14,
      qualityGainMult: 1.0,
      slapRiskMod: -10,
      slapBonusMult: 1.25,
      shartChanceMult: 1.05,
      scoreMult: 1.02
    }
  },
  ol_nancy: {
    id: 'ol_nancy',
    anatomy: {
      widthOffset: 2,
      dropOffset: 26,
      waistSpread: -4,
      centerSpreadOffset: 1,
      hipTopOffset: -3,
      lowerApexOffset: 4,
      upperFullness: 0.8,
      lowerRoundness: 1.34,
      cleftGapBase: 3.8,
      apertureScale: 0.96,
      surfaceMaterial: 'senior',
      subsurfaceStrength: 0.62,
      specularCrispness: 0.42
    },
    physics: {
      firmness: 0.2,
      jiggleScale: 1.15,
      jiggleFreq: 25,
      jiggleDecay: 4.1,
      rippleScale: 0.4,
      rippleSpeed: 0.82,
      rippleRingCount: 2,
      flapAmpScale: 0,
      breezeSwayScale: 1.0,
      clenchResponsiveness: 0.92,
      fartFlutterScale: 1.12,
      accessoryBounceScale: 0.9
    },
    audio: {
      slapTone: 'papery_dry',
      slapVolume: 0.94,
      slapPitchMult: 1.08
    },
    gameplay: {
      playstyleTitle: 'Mall Court Veteran',
      playstyleSummary: '-18% tension rise · +20% Quality gain · -10% push speed (+10% slap risk)',
      pushSpeedMult: 0.9,
      tensileStrengthMult: 1.04,
      tensionRiseMult: 0.82,
      cooldownMult: 1.08,
      fartVentMult: 1.04,
      bonusWeightMult: 0.96,
      girthScaleMult: 0.96,
      qualityGainMult: 1.2,
      slapRiskMod: 10,
      slapBonusMult: 0.95,
      shartChanceMult: 1.15,
      scoreMult: 1.03
    }
  },
  bubba_joe: {
    id: 'bubba_joe',
    anatomy: {
      widthOffset: 2,
      dropOffset: 0,
      waistSpread: 2,
      centerSpreadOffset: 1,
      hipTopOffset: 1,
      lowerApexOffset: 6,
      upperFullness: 1.06,
      lowerRoundness: 1.0,
      cleftGapBase: 3.5,
      apertureScale: 1.0,
      surfaceMaterial: 'firm_taut',
      subsurfaceStrength: 0.78,
      specularCrispness: 0.74
    },
    physics: {
      firmness: 0.62,
      jiggleScale: 0.65,
      jiggleFreq: 38,
      jiggleDecay: 6.2,
      rippleScale: 0.92,
      rippleSpeed: 1.15,
      rippleRingCount: 2,
      flapAmpScale: 0,
      clenchResponsiveness: 0.86,
      fartFlutterScale: 0.95,
      accessoryBounceScale: 0.65
    },
    audio: {
      slapTone: 'crisp_firm',
      slapVolume: 1.16,
      slapPitchMult: 0.9
    },
    gameplay: {
      playstyleTitle: 'Brass Tempo Pacing',
      playstyleSummary: '+22% cooldown recovery · +16% Quality · +15% Fart vent · -5% girth',
      pushSpeedMult: 0.96,
      tensileStrengthMult: 1.08,
      tensionRiseMult: 0.94,
      cooldownMult: 1.22,
      fartVentMult: 1.15,
      bonusWeightMult: 1.02,
      girthScaleMult: 0.95,
      qualityGainMult: 1.16,
      slapRiskMod: -4,
      slapBonusMult: 1.08,
      shartChanceMult: 0.9,
      scoreMult: 1.02
    }
  },
  tina_mae: {
    id: 'tina_mae',
    anatomy: {
      widthOffset: 48,
      dropOffset: 16,
      waistSpread: 20,
      centerSpreadOffset: 20,
      hipTopOffset: 28,
      lowerApexOffset: 24,
      upperFullness: 1.24,
      lowerRoundness: 1.32,
      cleftGapBase: 3.4,
      apertureScale: 1.02,
      surfaceMaterial: 'soft_flab',
      subsurfaceStrength: 0.86,
      specularCrispness: 0.58
    },
    physics: {
      firmness: 0.16,
      jiggleScale: 1.54,
      jiggleFreq: 23,
      jiggleDecay: 3.8,
      rippleScale: 0.28,
      rippleSpeed: 0.78,
      rippleRingCount: 2,
      flapAmpScale: 0.08,
      subFoldFlapScale: 1.0,
      clenchResponsiveness: 1.08,
      fartFlutterScale: 1.22,
      accessoryBounceScale: 1.35
    },
    audio: {
      slapTone: 'heavy_fleshy',
      slapVolume: 1.18,
      slapPitchMult: 0.82
    },
    gameplay: {
      playstyleTitle: 'Saddlebag Cushion',
      playstyleSummary: '+22% snap grip · +15% mass · +20% smack payout (-8% push speed)',
      pushSpeedMult: 0.92,
      tensileStrengthMult: 1.22,
      tensionRiseMult: 1.12,
      cooldownMult: 0.96,
      fartVentMult: 1.0,
      bonusWeightMult: 1.15,
      girthScaleMult: 1.08,
      qualityGainMult: 1.02,
      slapRiskMod: -4,
      slapBonusMult: 1.2,
      shartChanceMult: 1.0,
      scoreMult: 1.02
    }
  },
  pride_percy: {
    id: 'pride_percy',
    anatomy: {
      widthOffset: 0,
      dropOffset: -1,
      waistSpread: 0,
      centerSpreadOffset: 0,
      hipTopOffset: 0,
      lowerApexOffset: 6,
      upperFullness: 1.05,
      lowerRoundness: 0.98,
      cleftGapBase: 3.6,
      apertureScale: 1.0,
      surfaceMaterial: 'firm_taut',
      subsurfaceStrength: 0.86,
      specularCrispness: 0.8
    },
    physics: {
      firmness: 0.68,
      jiggleScale: 0.52,
      jiggleFreq: 42,
      jiggleDecay: 6.8,
      rippleScale: 1.05,
      rippleSpeed: 1.22,
      rippleRingCount: 2,
      flapAmpScale: 0,
      condomSwayScale: 1.0,
      clenchResponsiveness: 0.85,
      fartFlutterScale: 0.95,
      accessoryBounceScale: 1.35
    },
    audio: {
      slapTone: 'crisp_firm',
      slapVolume: 1.2,
      slapPitchMult: 1.05
    },
    gameplay: {
      playstyleTitle: 'Parade Float Showman',
      playstyleSummary: '+12% push speed · +15% cooldown & smack bonus · +10% Quality (+6% strain)',
      pushSpeedMult: 1.12,
      tensileStrengthMult: 0.98,
      tensionRiseMult: 1.06,
      cooldownMult: 1.15,
      fartVentMult: 1.06,
      bonusWeightMult: 1.0,
      girthScaleMult: 1.0,
      qualityGainMult: 1.1,
      slapRiskMod: 0,
      slapBonusMult: 1.15,
      shartChanceMult: 0.95,
      scoreMult: 1.04
    }
  },
  norman_nomad: {
    id: 'norman_nomad',
    anatomy: {
      widthOffset: -2,
      dropOffset: 4,
      waistSpread: -2,
      centerSpreadOffset: 0,
      hipTopOffset: -2,
      lowerApexOffset: 5,
      upperFullness: 0.96,
      lowerRoundness: 1.04,
      cleftGapBase: 3.6,
      apertureScale: 1.04,
      surfaceMaterial: 'organic',
      subsurfaceStrength: 0.7,
      specularCrispness: 0.52
    },
    physics: {
      firmness: 0.38,
      jiggleScale: 0.96,
      jiggleFreq: 31,
      jiggleDecay: 5.0,
      rippleScale: 0.55,
      rippleSpeed: 0.95,
      rippleRingCount: 2,
      flapAmpScale: 0,
      clenchResponsiveness: 1.05,
      fartFlutterScale: 1.2,
      accessoryBounceScale: 0.9
    },
    audio: {
      slapTone: 'papery_dry',
      slapVolume: 1.02,
      slapPitchMult: 0.96
    },
    gameplay: {
      playstyleTitle: 'Iron-Gut Wanderer',
      playstyleSummary: '+24% snap grip · +20% Fart relief · -8% Quality · slightly wilder gut',
      pushSpeedMult: 1.02,
      tensileStrengthMult: 1.24,
      tensionRiseMult: 0.95,
      cooldownMult: 1.0,
      fartVentMult: 1.2,
      bonusWeightMult: 1.04,
      girthScaleMult: 1.0,
      qualityGainMult: 0.92,
      slapRiskMod: -2,
      slapBonusMult: 1.05,
      shartChanceMult: 1.25,
      scoreMult: 1.02
    }
  },
  jen_and_jan: {
    id: 'jen_and_jan',
    anatomy: {
      widthOffset: 0,
      dropOffset: 0,
      waistSpread: 0,
      centerSpreadOffset: 0,
      hipTopOffset: 0,
      lowerApexOffset: 6,
      upperFullness: 1.02,
      lowerRoundness: 1.02,
      cleftGapBase: 3.5,
      apertureScale: 1.0,
      surfaceMaterial: 'organic',
      subsurfaceStrength: 0.8,
      specularCrispness: 0.68
    },
    physics: {
      firmness: 0.48,
      jiggleScale: 0.92,
      jiggleFreq: 33,
      jiggleDecay: 5.2,
      rippleScale: 0.68,
      rippleSpeed: 1.02,
      rippleRingCount: 2,
      flapAmpScale: 0,
      clenchResponsiveness: 0.96,
      fartFlutterScale: 1.0,
      accessoryBounceScale: 1.4
    },
    audio: {
      slapTone: 'heavy_fleshy',
      slapVolume: 1.08,
      slapPitchMult: 1.06
    },
    gameplay: {
      playstyleTitle: 'Dual-Hip Counterweight',
      playstyleSummary: '+14% snap grip · -12% tension rise · -8% speed (+6% twin-wobble slap risk)',
      pushSpeedMult: 0.92,
      tensileStrengthMult: 1.14,
      tensionRiseMult: 0.88,
      cooldownMult: 1.12,
      fartVentMult: 1.04,
      bonusWeightMult: 1.06,
      girthScaleMult: 1.0,
      qualityGainMult: 1.08,
      slapRiskMod: 6,
      slapBonusMult: 1.14,
      shartChanceMult: 1.0,
      scoreMult: 1.03
    }
  },
  fat_jackson: {
    id: 'fat_jackson',
    anatomy: {
      widthOffset: 42,
      dropOffset: 20,
      waistSpread: 24,
      centerSpreadOffset: 18,
      hipTopOffset: 24,
      lowerApexOffset: 18,
      upperFullness: 1.24,
      lowerRoundness: 1.18,
      cleftGapBase: 3.4,
      apertureScale: 1.06,
      surfaceMaterial: 'soft_flab',
      subsurfaceStrength: 0.9,
      specularCrispness: 0.56
    },
    physics: {
      firmness: 0.16,
      jiggleScale: 1.52,
      jiggleFreq: 22,
      jiggleDecay: 3.7,
      rippleScale: 0.28,
      rippleSpeed: 0.72,
      rippleRingCount: 2,
      flapAmpScale: 0.1,
      clenchResponsiveness: 1.12,
      fartFlutterScale: 1.25,
      accessoryBounceScale: 1.35
    },
    audio: {
      slapTone: 'heavy_fleshy',
      slapVolume: 1.34,
      slapPitchMult: 0.74
    },
    gameplay: {
      playstyleTitle: 'Colossal Muffin Anchor',
      playstyleSummary: '+24% mass & +16% girth · +30% smack payout (-12% push speed, +10% strain)',
      pushSpeedMult: 0.88,
      tensileStrengthMult: 1.16,
      tensionRiseMult: 1.1,
      cooldownMult: 0.92,
      fartVentMult: 1.05,
      bonusWeightMult: 1.24,
      girthScaleMult: 1.16,
      qualityGainMult: 0.96,
      slapRiskMod: 0,
      slapBonusMult: 1.3,
      shartChanceMult: 1.0,
      scoreMult: 1.02
    }
  },
  guy_manson: {
    id: 'guy_manson',
    anatomy: {
      widthOffset: -4,
      dropOffset: 0,
      waistSpread: -2,
      centerSpreadOffset: 0,
      hipTopOffset: -2,
      lowerApexOffset: 5,
      upperFullness: 0.98,
      lowerRoundness: 0.96,
      cleftGapBase: 3.6,
      apertureScale: 0.98,
      surfaceMaterial: 'alien_matte',
      subsurfaceStrength: 0.68,
      specularCrispness: 0.76
    },
    physics: {
      firmness: 0.56,
      jiggleScale: 0.82,
      jiggleFreq: 44,
      jiggleDecay: 5.8,
      rippleScale: 0.9,
      rippleSpeed: 1.25,
      rippleRingCount: 2,
      flapAmpScale: 0,
      clenchResponsiveness: 0.92,
      fartFlutterScale: 1.08,
      accessoryBounceScale: 0.9
    },
    audio: {
      slapTone: 'rubbery_alien',
      slapVolume: 1.12,
      slapPitchMult: 1.12
    },
    gameplay: {
      playstyleTitle: 'Extraterrestrial Elastic',
      playstyleSummary: '+16% push speed · +24% cooldown vent · -8% snap grip',
      pushSpeedMult: 1.16,
      tensileStrengthMult: 0.92,
      tensionRiseMult: 0.96,
      cooldownMult: 1.24,
      fartVentMult: 1.12,
      bonusWeightMult: 0.95,
      girthScaleMult: 0.96,
      qualityGainMult: 1.06,
      slapRiskMod: 2,
      slapBonusMult: 1.1,
      shartChanceMult: 0.85,
      scoreMult: 1.03
    }
  },
  br0d1e: {
    id: 'br0d1e',
    anatomy: {
      widthOffset: 0,
      dropOffset: 0,
      waistSpread: 0,
      centerSpreadOffset: 0,
      hipTopOffset: 0,
      lowerApexOffset: 0,
      upperFullness: 1.0,
      lowerRoundness: 1.0,
      cleftGapBase: 4.0,
      apertureScale: 1.0,
      surfaceMaterial: 'brushed_steel',
      subsurfaceStrength: 0,
      specularCrispness: 0.95
    },
    physics: {
      firmness: 1.0,
      jiggleScale: 0,
      jiggleFreq: 0,
      jiggleDecay: 10,
      rippleScale: 0,
      rippleSpeed: 0,
      rippleRingCount: 0,
      flapAmpScale: 0,
      clenchResponsiveness: 0,
      fartFlutterScale: 0,
      accessoryBounceScale: 0
    },
    audio: {
      slapTone: 'cold_metal',
      slapVolume: 1.25,
      slapPitchMult: 1.0
    },
    gameplay: {
      playstyleTitle: 'Rigid Steel Housing',
      playstyleSummary: '-16% smack drop risk · +20% snap stability · -10% Fart relief',
      pushSpeedMult: 1.0,
      tensileStrengthMult: 1.2,
      tensionRiseMult: 0.92,
      cooldownMult: 1.02,
      fartVentMult: 0.9,
      bonusWeightMult: 1.0,
      girthScaleMult: 1.0,
      qualityGainMult: 1.04,
      slapRiskMod: -16,
      slapBonusMult: 0.94,
      shartChanceMult: 0.9,
      scoreMult: 1.02
    }
  },
  jace: {
    id: 'jace',
    anatomy: {
      widthOffset: -22,
      dropOffset: -6,
      waistSpread: -15,
      centerSpreadOffset: -9,
      hipTopOffset: -15,
      lowerApexOffset: -4,
      upperFullness: 0.76,
      lowerRoundness: 0.74,
      cleftGapBase: 3.3,
      apertureScale: 0.92,
      surfaceMaterial: 'firm_taut',
      subsurfaceStrength: 0.64,
      specularCrispness: 0.5
    },
    physics: {
      firmness: 0.72,
      jiggleScale: 0.34,
      jiggleFreq: 46,
      jiggleDecay: 8.2,
      rippleScale: 0.72,
      rippleSpeed: 1.3,
      rippleRingCount: 2,
      flapAmpScale: 0,
      clenchResponsiveness: 1.15,
      fartFlutterScale: 0.85,
      accessoryBounceScale: 0.6
    },
    audio: {
      slapTone: 'light_boney',
      slapVolume: 1.04,
      slapPitchMult: 1.26
    },
    gameplay: {
      playstyleTitle: 'Twitchy Skater Reflex',
      playstyleSummary: '+18% push speed · +16% Quality · -12% girth (+10% boney slap risk)',
      pushSpeedMult: 1.18,
      tensileStrengthMult: 0.94,
      tensionRiseMult: 1.04,
      cooldownMult: 1.12,
      fartVentMult: 1.04,
      bonusWeightMult: 0.9,
      girthScaleMult: 0.88,
      qualityGainMult: 1.16,
      slapRiskMod: 10,
      slapBonusMult: 1.12,
      shartChanceMult: 1.0,
      scoreMult: 1.04
    }
  },
  nigel: {
    id: 'nigel',
    anatomy: {
      widthOffset: -2,
      dropOffset: 14,
      waistSpread: -4,
      centerSpreadOffset: 0,
      hipTopOffset: -2,
      lowerApexOffset: 5,
      upperFullness: 0.86,
      lowerRoundness: 1.24,
      cleftGapBase: 3.8,
      apertureScale: 1.0,
      surfaceMaterial: 'senior',
      subsurfaceStrength: 0.72,
      specularCrispness: 0.54
    },
    physics: {
      firmness: 0.14,
      jiggleScale: 1.62,
      jiggleFreq: 25,
      jiggleDecay: 3.8,
      rippleScale: 0.36,
      rippleSpeed: 0.82,
      rippleRingCount: 2,
      flapAmpScale: 1.0,
      clenchResponsiveness: 1.12,
      fartFlutterScale: 1.6,
      accessoryBounceScale: 1.45
    },
    audio: {
      slapTone: 'flappy_wet',
      slapVolume: 1.14,
      slapPitchMult: 0.98
    },
    gameplay: {
      playstyleTitle: 'Aero Fin Cardio',
      playstyleSummary: '+26% Fart relief · +22% cooldown vent · -8% snap grip (+8% flap risk)',
      pushSpeedMult: 1.06,
      tensileStrengthMult: 0.92,
      tensionRiseMult: 0.95,
      cooldownMult: 1.22,
      fartVentMult: 1.26,
      bonusWeightMult: 0.96,
      girthScaleMult: 0.96,
      qualityGainMult: 1.04,
      slapRiskMod: 8,
      slapBonusMult: 1.15,
      shartChanceMult: 0.95,
      scoreMult: 1.03
    }
  }
};

// A skin that plays exactly like another character, with its own description.
function skinOnly(base: AssProfile, id: PlayerSkinId, playstyleTitle: string, playstyleSummary: string): AssProfile {
  return { ...base, id, gameplay: { ...base.gameplay, playstyleTitle, playstyleSummary } };
}

export const ASS_PROFILES: Record<PlayerSkinId, AssProfile> = {
  ...BASE_ASS_PROFILES,
  midwife: skinOnly(
    BASE_ASS_PROFILES.big_pete,
    'midwife',
    'Pushing Specialist (Skin Only)',
    'No stat changes · glove snap on match start'
  )
};

export function getAssProfile(skinId?: PlayerSkinId): AssProfile {
  return (skinId && ASS_PROFILES[skinId]) || ASS_PROFILES.big_pete;
}

export function composeEffectiveGameplayStats(
  meal: ComposedMealProfile,
  skinId?: PlayerSkinId
): EffectiveGameplayStats {
  const g = getAssProfile(skinId).gameplay;
  return {
    pushSpeedMult: clampStat(meal.pushSpeedMult * g.pushSpeedMult, 0.72, 1.85),
    tensileStrengthMult: clampStat(meal.tensileStrengthMult * g.tensileStrengthMult, 0.7, 2.05),
    tensionRiseMult: clampStat(meal.tensionRiseMult * g.tensionRiseMult, 0.58, 1.65),
    cooldownMult: clampStat(meal.cooldownMult * g.cooldownMult, 0.55, 2.4),
    fartVentMult: clampStat(meal.fartVentMult * g.fartVentMult, 0.68, 2.3),
    bonusWeightMult: clampStat(meal.bonusWeightMult * g.bonusWeightMult, 0.78, 2.15),
    girthScale: clampStat(meal.girthScale * g.girthScaleMult, 0.82, 1.48),
    qualityGainMult: clampStat(meal.qualityGainMult * g.qualityGainMult, 0.68, 1.9),
    slapRiskMod: Math.round(meal.slapRiskMod + g.slapRiskMod),
    slapBonusMult: clampStat(meal.slapBonusMult * g.slapBonusMult, 0.85, 2.0),
    shartChanceMult: clampStat(g.shartChanceMult, 0.65, 1.45),
    scoreMult: clampStat(meal.scoreMult * g.scoreMult, 0.92, 1.42)
  };
}

export function evaluateAssPhysicsFrame(
  profile: AssProfile,
  params: {
    nowMs: number;
    perfNowMs: number;
    slapTriggeredAt: number;
    slapSide: 'left' | 'right';
    isPushing: boolean;
    isFarting: boolean;
    tension: number;
  }
): AssMotionFrame {
  const { physics, anatomy } = profile;
  const { nowMs, perfNowMs, slapTriggeredAt, slapSide, isPushing, isFarting, tension } = params;
  const isRigid = physics.firmness >= 0.99;

  const slapElapsedSec = slapTriggeredAt > 0 ? Math.max(0, (perfNowMs - slapTriggeredAt) / 1000) : 10;
  const isRecentlySlapped = slapElapsedSec < 0.88;

  // Whole-cheek translational jiggle (soft/saggy cheeks jiggle dramatically; firm cheeks stay tight)
  const rawJiggle =
    !isRigid && isRecentlySlapped
      ? Math.sin(slapElapsedSec * physics.jiggleFreq) *
        Math.exp(-slapElapsedSec * physics.jiggleDecay) *
        11.5 *
        physics.jiggleScale
      : 0;

  // Fast compression indent immediately at impact on firm cheeks (rebounds rapidly)
  const rawIndent =
    !isRigid && slapElapsedSec < 0.24
      ? Math.sin(Math.min(1, slapElapsedSec / 0.24) * Math.PI) * (3.2 + physics.firmness * 3.8)
      : 0;

  const leftSlapBounce = isRigid ? 0 : slapSide === 'left' ? rawJiggle : rawJiggle * 0.34;
  const rightSlapBounce = isRigid ? 0 : slapSide === 'right' ? rawJiggle : rawJiggle * 0.34;
  const leftSlapIndent = isRigid ? 0 : slapSide === 'left' ? rawIndent : 0;
  const rightSlapIndent = isRigid ? 0 : slapSide === 'right' ? rawIndent : 0;

  // Traveling surface shockwave ripples (Big Pete firm cheeks convert impact energy into visible ripples)
  const rippleDuration = 0.68;
  const rippleActive = !isRigid && physics.rippleScale > 0.05 && slapElapsedSec < rippleDuration;
  const rippleProgress = rippleActive ? Math.min(1, slapElapsedSec / rippleDuration) : 1;
  const rippleStrength = rippleActive
    ? Math.exp(-slapElapsedSec * 3.4) * physics.rippleScale
    : 0;

  // Continuous aerodynamic flap (Nigel's loose cheeks)
  const flapPhase = perfNowMs * 0.024;
  const baseFlapAmp =
    !isRigid && physics.flapAmpScale > 0
      ? ((isFarting ? 10.5 : isPushing ? 4.8 : 1.6) + Math.abs(rawJiggle) * 0.34) * physics.flapAmpScale
      : 0;
  const leftFlap = baseFlapAmp > 0 ? Math.sin(flapPhase) * baseFlapAmp : 0;
  const rightFlap = baseFlapAmp > 0 ? Math.sin(flapPhase + 1.15) * baseFlapAmp : 0;

  // Light summer's breeze sway for deep sagging cheeks (Ol' Nancy)
  const breezeScale = !isRigid ? physics.breezeSwayScale ?? 0 : 0;
  const breezeBoost = isFarting ? 1.85 : isPushing ? 1.2 : 1.0;
  const breezePhase = perfNowMs * 0.0024;
  const breezeSwayX =
    breezeScale > 0
      ? (Math.sin(breezePhase) * 6.5 + Math.sin(breezePhase * 1.7 + 0.8) * 2.4) * breezeScale * breezeBoost
      : 0;
  const breezeSwayY =
    breezeScale > 0
      ? (Math.cos(breezePhase * 1.15) * 2.6 + Math.sin(breezePhase * 2.1) * 1.1) * breezeScale * breezeBoost
      : 0;

  // Under-cheek flab sub-fold bird-wing flap (Tina-Mae)
  const wingScale = !isRigid ? physics.subFoldFlapScale ?? 0 : 0;
  const wingEnergy =
    wingScale > 0
      ? ((isFarting ? 1.0 : isPushing ? 0.55 : 0.22) + Math.min(0.85, Math.abs(rawJiggle) * 0.08)) * wingScale
      : 0;
  const wingPhase = perfNowMs * (isFarting ? 0.028 : 0.015);
  const wingFlapAngle = wingEnergy > 0 ? Math.sin(wingPhase) * 0.34 * wingEnergy : 0;
  const wingFlapLift = wingEnergy > 0 ? Math.sin(wingPhase) * 11 * wingEnergy : 0;

  // Weighted filled condom pendulum physics (Pride Month Percy)
  const condomScale = !isRigid ? physics.condomSwayScale ?? 0 : 0;
  const condomSlapKick =
    condomScale > 0 && isRecentlySlapped
      ? Math.sin(slapElapsedSec * 14.5) * Math.exp(-slapElapsedSec * 3.1) * 0.34
      : 0;
  const condomPushWobble =
    condomScale > 0 && isPushing ? Math.sin(perfNowMs * 0.011) * (0.06 + (tension / 100) * 0.06) : 0;
  const condomFartKick =
    condomScale > 0 && isFarting ? Math.sin(perfNowMs * 0.032) * 0.14 + 0.12 : 0;
  const condomSwingAngle =
    condomScale > 0
      ? (-0.09 +
          Math.sin(perfNowMs * 0.0036) * 0.08 +
          condomSlapKick +
          condomPushWobble +
          condomFartKick) *
        condomScale
      : 0;
  const condomStretch =
    condomScale > 0
      ? 1 +
        Math.sin(perfNowMs * 0.0072) * 0.025 +
        (isRecentlySlapped ? Math.abs(Math.cos(slapElapsedSec * 16)) * Math.exp(-slapElapsedSec * 3.5) * 0.11 : 0)
      : 1;
  const condomSloshX =
    condomScale > 0
      ? Math.sin(perfNowMs * 0.0036 - 0.7) * 2.2 +
        (isRecentlySlapped ? Math.cos(slapElapsedSec * 15) * Math.exp(-slapElapsedSec * 3.2) * 3.2 : 0)
      : 0;

  // Strain muscular clench + slight outward push bulge + tremble
  const clenchIn = isRigid
    ? 0
    : (isPushing ? 4 + (tension / 100) * 4 : (tension / 100) * 2.5) * physics.clenchResponsiveness;
  const strainBulge = isRigid
    ? 0
    : (isPushing ? 2.8 + (tension / 100) * 2.4 : (tension / 100) * 1.1) *
      (0.55 + (1 - physics.firmness) * 0.55);

  const trembleIntensity =
    !isRigid && tension > 35
      ? ((tension - 35) / 65) * (isPushing ? 4.2 : 2.1) * physics.clenchResponsiveness
      : 0;
  const trembleSpeed = 0.055 + (tension / 100) * 0.055;
  const trembleX = trembleIntensity > 0 ? Math.sin(nowMs * trembleSpeed) * trembleIntensity : 0;
  const trembleY = trembleIntensity > 0 ? Math.cos(nowMs * (trembleSpeed * 1.25)) * (trembleIntensity * 0.72) : 0;

  const fartFlutter =
    !isRigid && isFarting
      ? Math.sin(nowMs * 0.095) * 4.5 * physics.fartFlutterScale
      : 0;

  const totalSpread = isRigid
    ? 0
    : Math.max(0, -clenchIn * 0.35) + Math.abs(fartFlutter) * 0.45;
  const cleftGap = anatomy.cleftGapBase + totalSpread * 0.58;
  const cheekSpreadShift = totalSpread * 0.65;

  return {
    isRigid,
    slapElapsedSec,
    isRecentlySlapped,
    leftSlapBounce,
    rightSlapBounce,
    leftSlapIndent,
    rightSlapIndent,
    rippleActive,
    rippleProgress,
    rippleStrength,
    rippleRingCount: physics.rippleRingCount,
    rippleSpeed: physics.rippleSpeed,
    leftFlap,
    rightFlap,
    breezeSwayX,
    breezeSwayY,
    wingFlapAngle,
    wingFlapLift,
    condomSwingAngle,
    condomStretch,
    condomSloshX,
    clenchIn,
    strainBulge,
    trembleX,
    trembleY,
    fartFlutter,
    totalSpread,
    cleftGap,
    cheekSpreadShift
  };
}
