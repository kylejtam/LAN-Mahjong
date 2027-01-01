import { describe, expect, it } from 'vitest';
import { seededRng } from '@lan-mahjong/shared';
import { newPile, startShoves, stepPile, shovesDone } from '../src/pile.js';

describe('the shuffle pile stays inside the wall square', () => {
  it('keeps every tile inside the square, even while pushed hard and during the shoves', () => {
    const rand = seededRng(7);
    const perWall = 18;
    const pile = newPile(perWall * 8, perWall, rand);
    const limit = 0.5 + 1e-9;
    // Push tiles toward every edge in turn, from well outside the square.
    let now = 0;
    for (const [x, y] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, 2]] as [number, number][]) {
      for (let s = 0; s < 120; s++) {
        pile.hands.set('p', { x: x * (1 - s / 120) * 0.9, y: y * (1 - s / 120) * 0.9, px: 0, py: 0, on: true, at: now });
        stepPile(pile, 16, now);
        now += 16;
        for (const t of pile.tiles) {
          expect(Math.abs(t.x)).toBeLessThanOrEqual(limit);
          expect(Math.abs(t.y)).toBeLessThanOrEqual(limit);
        }
      }
    }
    pile.hands.clear();
    startShoves(pile, now, rand);
    while (!shovesDone(pile, now)) {
      stepPile(pile, 16, now);
      now += 16;
      for (const t of pile.tiles) {
        expect(Math.abs(t.x)).toBeLessThanOrEqual(limit);
        expect(Math.abs(t.y)).toBeLessThanOrEqual(limit);
      }
    }
  });
});
