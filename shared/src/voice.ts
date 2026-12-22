/**
 * The Cantonese words the game announces (see client/src/voice.ts for speaking them).
 * Each word matches the wording approved on the test page.
 */
import type { TileType } from './tiles.js';

const NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

const FLOWER_WORDS: Record<string, string> = {
  f1: '梅', f2: '蘭', f3: '菊', f4: '竹', n1: '春', n2: '夏', n3: '秋', n4: '冬',
};
const WIND_WORDS: Record<string, string> = { wE: '東', wS: '南', wW: '西', wN: '北' };
const DRAGON_WORDS: Record<string, string> = { dR: '紅中', dG: '發財', dW: '白板' };
const SUIT_WORDS: Record<string, string> = { m: '萬', p: '筒', s: '索' };

/** The card (tile) as it is said, e.g. 一萬, 東, 紅中, 梅. */
export function tileWords(type: TileType): string {
  const t = type as string;
  if (FLOWER_WORDS[t]) return FLOWER_WORDS[t]!;
  if (WIND_WORDS[t]) return WIND_WORDS[t]!;
  if (DRAGON_WORDS[t]) return DRAGON_WORDS[t]!;
  const suit = t[0]!;
  const n = Number(t[1]);
  if (SUIT_WORDS[suit] && n >= 1 && n <= 9) return `${NUM[n]}${SUIT_WORDS[suit]}`;
  throw new Error(`No Cantonese word for ${t}`);
}

/** The claim words: 上 (run), 碰 (pung), 槓 (gong). */
export const CLAIM_WORDS = { chow: '上', pong: '碰', gong: '槓' } as const;

/** A win by someone else's discard or a self-picked win (no card is said for the win). */
export const WIN_WORD = '食糊';
/** The win by drawing the tile yourself. */
export const SELF_PICK_WORD = '自摸';
/** The draw (the wall ran out with no win). */
export const TIE_WORD = '和';

/** The number of fan, as said after a win: 一番 to 十番. */
export function fanWords(fan: number): string {
  if (fan < 1 || fan > 10) throw new Error(`No fan word for ${fan}`);
  return `${fan === 10 ? '十' : NUM[fan]}番`;
}
