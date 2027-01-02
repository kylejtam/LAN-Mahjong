import { describe, expect, it } from 'vitest';
import { DEAL_FRONT_STACKS, animationStackOrder, buildWall, stacksPerWall } from '../src/wall.js';
import type { Tile } from '../src/tiles.js';

// A full wall (no flowers): 34 tiles per wall... 17 stacks per seat, 68 stacks in all.
const fullTiles = (n: number): Tile[] => Array.from({ length: n }, (_, i) => ({ id: i, type: 'm1' } as unknown as Tile));

describe('deal animation: which stacks each deal step comes from', () => {
  for (const dealer of [0, 1, 2, 3]) {
    for (let total = 2; total <= 24; total++) {
      it(`dealer ${dealer}, dice total ${total}: the deal comes from the wall's front, in order`, () => {
        const perWall = stacksPerWall(false);
        const tiles = fullTiles(perWall * 4 * 2);
        // Split the total across three dice (1-6 each) so the dice really give this total.
        const dice = [Math.min(6, total - 2), Math.min(6, total - 1 - Math.min(6, total - 2) + 1), 1] as [number, number, number];
        const wall = buildWall(tiles, dealer, dice);
        const full = wall.stacks.map((s) => ({ seat: s.seat, position: s.position }));
        // After the deal (26 whole stacks from the front, and one tile of the 27th), what's left:
        const remaining = full.slice(DEAL_FRONT_STACKS);
        const order = animationStackOrder(remaining, perWall);
        // The animation's order must match the server's: front stacks first, then the rest, back last.
        expect(order).toEqual(full);
      });
    }
  }
});
