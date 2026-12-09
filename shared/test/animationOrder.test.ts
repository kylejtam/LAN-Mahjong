import { describe, expect, it } from 'vitest';
import { DEAL_FRONT_STACKS, animationStackOrder, buildWall, drawBack, drawFront } from '../src/wall.js';
import { buildTileSet } from '../src/tiles.js';
import { seededRng, shuffle } from '../src/random.js';

describe('the deal animation takes stacks in the same order as the real deal', () => {
  for (const flowerBacks of [0, 1, 3]) {
    it(`matches for a wall with ${flowerBacks} replacement draws`, () => {
      const rng = seededRng(11 + flowerBacks);
      const tiles = shuffle(buildTileSet(true), rng);
      const dice: [number, number, number] = [2, 4, 5];
      const wall = buildWall(tiles, 0, dice);
      const perWall = 18;
      const before = wall.stacks.map((s) => ({ seat: s.seat, position: s.position }));
      // What the real deal does: 53 tiles from the front, then replacements from the back.
      const dealtFront: { seat: number; position: number }[] = [];
      for (let i = 0; i < 53; i++) {
        const st = wall.stacks[0]!;
        const at = { seat: st.seat, position: st.position };
        if (!dealtFront.some((d) => d.seat === at.seat && d.position === at.position)) dealtFront.push(at);
        drawFront(wall);
      }
      const takenBack: { seat: number; position: number }[] = [];
      for (let i = 0; i < flowerBacks; i++) {
        const st = wall.stacks.at(-1)!;
        takenBack.push({ seat: st.seat, position: st.position });
        drawBack(wall);
      }
      const remaining = wall.stacks.map((s) => ({ seat: s.seat, position: s.position }));
      const order = animationStackOrder(remaining, perWall);
      expect(order.length).toBe(before.length);
      // The 27th stack is only half dealt: it is the first stack still in the wall.
      expect(remaining[0]).toEqual(before[DEAL_FRONT_STACKS]);
      // Front: the first stacks in the list are the stacks dealt from the front, in order.
      expect(order.slice(0, DEAL_FRONT_STACKS)).toEqual(before.slice(0, DEAL_FRONT_STACKS));
      // Back: the list ends with the replacement stacks, the first replacement last.
      // Two replacements can come from the same stack (its two tiles), so compare stacks once each.
      const stacksBack = takenBack.filter((t, i) => i === 0 || t.seat !== takenBack[i - 1]!.seat || t.position !== takenBack[i - 1]!.position);
      const lastFirst = stacksBack.slice().reverse();
      expect(order.slice(order.length - lastFirst.length)).toEqual(lastFirst);
    });
  }
});
