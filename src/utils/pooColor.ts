export interface DrinkToneMeta {
  id: string;
  label: string;
  swatchHex: string;
  tintHighlight: string;
  tintMid: string;
  tintShadow: string;
  strength: number;
  highlightTint: string;
  glossAlpha: number;
  mottleColor: string;
}

const DEFAULT_DRINK_TONE: DrinkToneMeta = {
  id: 'prune_fizz',
  label: 'Plum Umber',
  swatchHex: '#6b3352',
  tintHighlight: '#8b4b5c',
  tintMid: '#5d2b3f',
  tintShadow: '#2f1422',
  strength: 0.36,
  highlightTint: 'rgba(246, 224, 214, 0.5)',
  glossAlpha: 0.58,
  mottleColor: 'rgba(84, 34, 62, 0.24)'
};

export const DRINK_TONE_META: Record<string, DrinkToneMeta> = {
  prune_fizz: {
    id: 'prune_fizz',
    label: 'Plum Umber',
    swatchHex: '#6b3352',
    tintHighlight: '#8c4b5f',
    tintMid: '#5c2b41',
    tintShadow: '#2c1320',
    strength: 0.38,
    highlightTint: 'rgba(245, 220, 228, 0.46)',
    glossAlpha: 0.58,
    mottleColor: 'rgba(78, 28, 56, 0.26)'
  },
  triple_espresso: {
    id: 'triple_espresso',
    label: 'Dark Roast',
    swatchHex: '#462614',
    tintHighlight: '#693c1e',
    tintMid: '#3d1f0d',
    tintShadow: '#1a0c05',
    strength: 0.48,
    highlightTint: 'rgba(247, 224, 186, 0.58)',
    glossAlpha: 0.7,
    mottleColor: 'rgba(42, 18, 6, 0.32)'
  },
  chili_cooler: {
    id: 'chili_cooler',
    label: 'Russet Fire',
    swatchHex: '#9e2e1d',
    tintHighlight: '#c44b2c',
    tintMid: '#8a2617',
    tintShadow: '#421109',
    strength: 0.42,
    highlightTint: 'rgba(255, 214, 198, 0.48)',
    glossAlpha: 0.52,
    mottleColor: 'rgba(138, 36, 20, 0.28)'
  },
  blue_slushie: {
    id: 'blue_slushie',
    label: 'Mossy Teal Dye',
    swatchHex: '#2f6563',
    tintHighlight: '#4a8580',
    tintMid: '#2a5654',
    tintShadow: '#152d2c',
    strength: 0.44,
    highlightTint: 'rgba(202, 238, 234, 0.46)',
    glossAlpha: 0.54,
    mottleColor: 'rgba(34, 96, 94, 0.28)'
  },
  // NGX drinks
  double_down_shake: {
    id: 'double_down_shake',
    label: 'Pale Cement',
    swatchHex: '#a8a29e',
    tintHighlight: '#e7e5e4',
    tintMid: '#a8a29e',
    tintShadow: '#57534e',
    strength: 0.34,
    highlightTint: 'rgba(255, 255, 255, 0.5)',
    glossAlpha: 0.46,
    mottleColor: 'rgba(120, 113, 108, 0.26)'
  },
  roadhouse_coffee: {
    id: 'roadhouse_coffee',
    label: 'Tar Black',
    swatchHex: '#292524',
    tintHighlight: '#44403c',
    tintMid: '#292524',
    tintShadow: '#0c0a09',
    strength: 0.5,
    highlightTint: 'rgba(231, 229, 228, 0.42)',
    glossAlpha: 0.62,
    mottleColor: 'rgba(12, 10, 9, 0.34)'
  },
  espresso_iv: {
    id: 'espresso_iv',
    label: 'IV Espresso',
    swatchHex: '#1c1917',
    tintHighlight: '#44403c',
    tintMid: '#1c1917',
    tintShadow: '#0c0a09',
    strength: 0.54,
    highlightTint: 'rgba(245, 224, 196, 0.5)',
    glossAlpha: 0.7,
    mottleColor: 'rgba(12, 10, 9, 0.38)'
  },
  prune_soda: {
    id: 'prune_soda',
    label: 'Effervescent Plum',
    swatchHex: '#7e22ce',
    tintHighlight: '#a855f7',
    tintMid: '#7e22ce',
    tintShadow: '#3b0764',
    strength: 0.46,
    highlightTint: 'rgba(243, 232, 255, 0.5)',
    glossAlpha: 0.66,
    mottleColor: 'rgba(88, 28, 135, 0.3)'
  }
};

export function getDrinkToneMeta(drinkId?: string): DrinkToneMeta {
  if (!drinkId) return DEFAULT_DRINK_TONE;
  return DRINK_TONE_META[drinkId] || DEFAULT_DRINK_TONE;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [124, 67, 22];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Blends two hex colors in perceptual sRGB space. t=0 returns a, t=1 returns b.
 */
export function blendHex(hexA: string, hexB: string, t: number): string {
  const [ar, ag, ab] = parseHex(hexA);
  const [br, bg, bb] = parseHex(hexB);
  const k = Math.max(0, Math.min(1, t));
  return toHex(ar + (br - ar) * k, ag + (bg - ag) * k, ab + (bb - ab) * k);
}

/**
 * Produces organic poo [highlight, midtone, shadow] pigment by shifting the
 * main dish's base brown/ochre/crimson pigment with the drink's colour tone.
 */
export function composePooColors(
  mainColors: [string, string, string],
  drinkId?: string
): [string, string, string] {
  const tone = getDrinkToneMeta(drinkId);
  return [
    blendHex(mainColors[0], tone.tintHighlight, tone.strength * 0.85),
    blendHex(mainColors[1], tone.tintMid, tone.strength),
    blendHex(mainColors[2], tone.tintShadow, tone.strength * 1.05)
  ];
}
