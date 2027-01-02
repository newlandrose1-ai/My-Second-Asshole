export type GameState = 
  | 'LANDING'
  | 'TITLE_MENU'
  | 'CHARACTER_SELECT'
  | 'TOURNAMENT_LADDER'
  | 'SELECT_DIET'
  | 'COUNTDOWN'
  | 'PLAYING'
  | 'SNIPPED_REVEAL'
  | 'ROUND_SUMMARY'
  | 'TOURNAMENT_WIN'
  | 'GAME_OVER';

export type GameMode = 'TOURNAMENT' | 'PRECISION_SNIP';

export type PoopExpression = 
  | 'curious'      // initial 0-10 cm
  | 'happy'        // 10-25 cm
  | 'determined'   // 25-45 cm
  | 'sweating'     // high tension / strain
  | 'panicked'     // critical danger zone > 80% tension
  | 'screaming'    // near snap limit
  | 'triumphant'   // clean snip executed!
  | 'snapped';     // broke prematurely!

export interface Competitor {
  id: string;
  name: string;
  title: string;
  avatarEmoji: string;
  stallNumber: number;
  personality: 'steady' | 'greedy' | 'reckless' | 'perfectionist';
  styleTag?: string;
  mealSelection: MealSelection;
  poopBuildName: string;
  poopTraitBrief: string;
  targetLength: number; // in cm
  pushSpeed: number; // cm per sec
  tensileLimit: number; // max cm before snap
  currentLength: number; // current cm in round
  currentWeight: number; // grams
  tension: number; // 0 - 100%
  status: 'ready' | 'pushing' | 'snipped' | 'snapped';
  snipTime?: number;
  easing?: boolean; // letting strain off between pushes
  isPlayer?: boolean;
  score: number;
  dialogue: string;
}

export interface LadderNode {
  id: string;
  tier: number; // 0 (Entrance Strip) -> 1 (Midtown Kitchens) -> 2 (North Market) -> 3 (Crown Atrium)
  col: number; // 0..3 horizontal ordering inside tier
  mapPos: { x: number; y: number }; // percentage coordinates on Food Court Directory map
  phoneMapPos?: { x: number; y: number }; // where it goes on a phone, if mapPos is too tight there
  competitorId: string;
  arenaName: string; // Food Court Stall / Kitchen
  toiletStopName: string; // Specific Toilet Stop Level Title
  shortStopLabel: string; // Compact pin label for mobile/map markers
  district: string; // Food Court Wing
  tintHex: string; // Pastel zone accent
  waterDepthCm: number;
  nextIds: string[];
  isBoss?: boolean;
  ngxOnly?: boolean; // only reachable with NGX on
  goldenToilet?: boolean; // +10% points, bowl bonus from the Nerve judge
}

export type PlayerSkinId =
  | 'big_pete'
  | 'ol_nancy'
  | 'bubba_joe'
  | 'tina_mae'
  | 'pride_percy'
  | 'norman_nomad'
  | 'jen_and_jan'
  | 'fat_jackson'
  | 'guy_manson'
  | 'br0d1e'
  | 'jace'
  | 'nigel'
  | 'midwife';

export interface PlayerSkin {
  id: PlayerSkinId;
  name: string;
  age: number;
  demographic: string;
  bio: string;
  skinDifference: string;
  accentHex: string;
  skinTonePreview: [string, string, string];
  ngx?: boolean; // only playable with NGX on
  secret?: boolean; // hidden until revealed
}

export type MealCategory = 'main' | 'drink' | 'side';

export type BuildArchetype = 'powerhouse' | 'vent' | 'grip';

export interface MealStatModifiers {
  pushSpeedMult: number;
  tensileStrengthMult: number;
  tensionRiseMult: number;
  cooldownMult: number;
  fartVentMult: number;
  bonusWeightMult: number;
  girthScale: number;
  qualityGainMult: number;
  slapRiskMod: number; // additive % risk modifier
  slapBonusMult: number;
  scoreMult: number;
}

export interface MealComponent {
  id: string;
  name: string;
  shortName: string;
  category: MealCategory;
  visualDescription: string;
  poopTraitLabel: string;
  poopContribution: string;
  specialTrait: string;
  accentHex: string;
  specimenColors: [string, string, string];
  effects: Partial<MealStatModifiers>;
  ngx?: boolean; // only selectable with NGX on
  buildArchetype?: BuildArchetype;
}

export interface MealSelection {
  mainId: string;
  drinkId: string;
  sideId: string;
}

export interface DietModifier {
  id: string;
  name: string;
  icon: string;
  rpgClass: string;
  rpgArchetype: string;
  signaturePassive: string;
  accentHex: string;
  specimenColors: [string, string, string];
  tagline: string;
  bestFor: string;
  perkSummary: string;
  pushSpeedMult: number;
  tensileStrengthMult: number;
  tensionRiseMult: number;
  cooldownMult: number;
  fartVentMult?: number;
  bonusWeightMult: number;
  girthScale: number;
  qualityGainMult: number;
  slapRiskMod: number; // additive % risk modifier
  slapBonusMult: number;
  scoreMult: number;
  description: string;
  visualVariantLabel: string;
  visualCue: string;
}

export interface ComposedMealProfile extends DietModifier {
  selection: MealSelection;
  main: MealComponent;
  drink: MealComponent;
  side: MealComponent;
  fartVentMult: number;
  poopTraits: {
    baseLook: string;
    finishLook: string;
    contentsLook: string;
  };
  tradeOffSummary: string;
}

export interface StageConfig {
  id: number;
  name: string;
  subtitle: string;
  location: string;
  targetGoalCm?: number;
  opponentIds: string[];
  ambientColor: string;
  waterDepthCm: number; // distance from porcelain exit to water
}

export type PoopQualityTier =
  | 'coarse'        // 0 - 29%
  | 'smooth'        // 30 - 54%
  | 'artisanal'     // 55 - 74%
  | 'sentient'      // 75 - 89%
  | 'transcendent'; // 90 - 100%

export interface QualityAchievement {
  id: string;
  name: string;
  emoji: string;
  description: string;
  unlockedAt?: number;
}

export interface SnipRecord {
  gameMode?: GameMode;
  lengthCm: number;
  weightGrams: number;
  cleanCut: boolean;
  waterHit: boolean;
  snapped: boolean;
  peakTension: number;
  expression: PoopExpression;
  cleanBonus: number;
  weightBonus: number;
  totalPoints: number;
  timestamp: number;
  dietId?: string;
  dietName?: string;
  mealMainId?: string;
  mealDrinkId?: string;
  mealSideId?: string;
  qualityScore?: number; // 0 - 100%
  qualityTier?: PoopQualityTier;
  qualityMultiplier?: number; // 1.0x - 2.5x
  qualityBonus?: number;
  goldenAscended?: boolean;
  emotionsExperiencedCount?: number;
  unlockedAchievementIds?: string[];
  smackCount?: number;
  smackBonus?: number;
  droppedEarly?: boolean;
  precisionTargetCm?: number;
  precisionErrorCm?: number;
  precisionPassed?: boolean;
}

export type JudgeId = 'caliper' | 'form' | 'nerve' | `guest_${number}`;

export interface JudgeScoreEntry {
  judgeId: JudgeId;
  name: string;
  title: string;
  criterion: string;
  score: number; // whole integer 1..10
  reactionLine: string;
  breakdownNote: string;
  isGuest?: boolean; // NGX alien guest judge
  alienVariant?: number;
  glyphScore?: string;
}

export interface JudgesEvaluationResult {
  judges: JudgeScoreEntry[]; // 3 house judges, plus 0-3 NGX guests
  totalScore: number;
  maxTotal: number; // 10 per judge
  goldenBowl: boolean;
  /** Points taken off for a log well short of the rival's */
  shortMeasure: number;
  winThreshold: number;
  won: boolean;
  isPerfect: boolean;
  opponentName: string;
  opponentLengthCm: number;
  opponentStatus: Competitor['status'];
  playerLengthCm: number;
  playerWeightGrams: number;
  playerQualityScore: number;
  snapped: boolean;
  cleanCut: boolean;
  droppedEarly: boolean;
}
