import { describe, expect, it } from 'vitest';
import { breakSeat, buildWall } from '../src/wall.js';
import { buildTileSet } from '../src/tiles.js';
import { seededRng, shuffle } from '../src/random.js';

describe('the break is counted along the wall the dice point to', () => {
  for (const flowersOn of [true, false]) {
    const perWall = flowersOn ? 18 : 17;
    it(`totals 3 to 18 break on the right wall (flowers ${flowersOn ? 'on' : 'off'})`, () => {
      for (let dealer = 0; dealer < 4; dealer++) {
        for (let total = 3; total <= 18; total++) {
          const tiles = shuffle(buildTileSet(flowersOn), seededRng(total * 10 + dealer));
          const d1 = Math.min(6, total - 3 > 6 ? 6 : total - 2);
          const d2 = Math.min(6, Math.max(1, total - d1 - 1));
          const d3 = total - d1 - d2;
          const wall = buildWall(tiles, dealer, [d1, d2, d3]);
          const first = wall.stacks[0]!;
          expect(first.seat).toBe(breakSeat(dealer, total));
          expect(first.position).toBe(total % perWall);
        }
      }
    });
  }
});
