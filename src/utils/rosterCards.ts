import type { PlayerSkinId } from '../types/game';

// The drawn character cards.
export const ROSTER_CARDS: Record<PlayerSkinId, string> = {
  big_pete: '/assets/roster/01-big-pete.webp',
  ol_nancy: '/assets/roster/02-ol-nancy.webp',
  bubba_joe: '/assets/roster/03-bubba-joe.webp',
  tina_mae: '/assets/roster/04-tina-mae.webp',
  pride_percy: '/assets/roster/05-percy.webp',
  norman_nomad: '/assets/roster/06-norman.webp',
  jen_and_jan: '/assets/roster/07-jen-jan.webp',
  fat_jackson: '/assets/roster/08-fat-jackson.webp',
  guy_manson: '/assets/roster/09-guy-manson.webp',
  br0d1e: '/assets/roster/10-brod1e.webp',
  jace: '/assets/roster/11-jace.webp',
  nigel: '/assets/roster/12-nigel.webp',
  midwife: '/assets/roster/13-nurse-brenda.webp'
};

// Nurse Brenda's own card with her blacked out and her name removed, for before she's revealed.
export const SECRET_CARD = '/assets/roster/13-secret.webp';

const preloaded = new Set<string>();

export function preloadRosterCard(skinId: PlayerSkinId) {
  const src = ROSTER_CARDS[skinId];
  if (!src || preloaded.has(src)) return;
  preloaded.add(src);
  new Image().src = src;
}
