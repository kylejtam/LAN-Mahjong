/**
 * The wall: the tiles stacked in front of each player before they are drawn.
 *
 * Layout (standard HK):
 * - Seats are numbered 0, 1, 2, 3 in turn order (anticlockwise round the table).
 * - Each seat has a wall of stacks in front of it. A stack is 2 tiles (top and
 *   bottom). With flowers on there are 18 stacks per wall (36 tiles), without
 *   flowers 17 stacks (34 tiles).
 * - Dice total S: count S seats starting with the dealer as 1, in turn order.
 *   That seat's wall is broken. From the right-hand end of that wall, count S
 *   stacks. Normal draws start just after those S stacks and go clockwise.
 *   The counted S stacks become the far end of the wall.
 * - Normal draws take from the front of the wall. Replacement draws (after a
 *   flower or a gong) take from the back end.
 *
 * `stacks` is kept in draw order: stacks[0] is the next normal draw and the
 * last stack is the next replacement draw. Tiles are taken top first.
 */
import { Tile, tileCount } from './tiles.js';

export const SEATS = 4;

export interface Stack {
  /** The seat whose wall this stack sits in front of (for drawing the table). */
  readonly seat: number;
  /** Position within that seat's wall, 0 = right-hand end from that player's view. */
  readonly position: number;
  /** Tiles still in this stack: [top, bottom], or just one tile. */
  tiles: Tile[];
}

export interface Wall {
  stacks: Stack[];
}

export function stacksPerWall(flowersOn: boolean): number {
  return tileCount(flowersOn) / SEATS / 2;
}

/** Which seat's wall is broken for a given dice total. */
export function breakSeat(dealer: number, diceTotal: number): number {
  return (dealer + diceTotal - 1) % SEATS;
}

/**
 * Build the wall from an already shuffled full set of tiles, then break it
 * according to the dice.
 */
export function buildWall(shuffled: readonly Tile[], dealer: number, dice: readonly number[]): Wall {
  if (shuffled.length % (SEATS * 2) !== 0) {
    throw new Error(`Cannot build a wall from ${shuffled.length} tiles.`);
  }
  const perWall = shuffled.length / SEATS / 2;
  const diceTotal = dice.reduce((a, b) => a + b, 0);

  // Walk clockwise round the table: seat w's stacks from its right end to
  // left end, then on to the previous seat (w - 1), and so on.
  const start = breakSeat(dealer, diceTotal);
  const ring: Stack[] = [];
  let next = 0;
  for (let i = 0; i < SEATS; i++) {
    const seat = (start - i + SEATS) % SEATS;
    for (let position = 0; position < perWall; position++) {
      ring.push({ seat, position, tiles: [shuffled[next]!, shuffled[next + 1]!] });
      next += 2;
    }
  }

  // Count the dice total along the broken wall (it is a wall-count, so a total of 18 with 18 stacks
  // stays on the 18th wall): the first stacks are skipped, and they become the back end of the wall.
  const skip = diceTotal % perWall;
  return { stacks: [...ring.slice(skip), ...ring.slice(0, skip)] };
}

export function tilesLeft(wall: Wall): number {
  return wall.stacks.reduce((n, s) => n + s.tiles.length, 0);
}

/** Every tile still in the wall, in draw order. */
export function wallTiles(wall: Wall): Tile[] {
  return wall.stacks.flatMap((s) => s.tiles);
}

function take(wall: Wall, fromBack: boolean): Tile {
  const index = fromBack ? wall.stacks.length - 1 : 0;
  const stack = wall.stacks[index];
  if (!stack) throw new Error('The wall is empty.');
  const tile = stack.tiles.shift()!;
  if (stack.tiles.length === 0) wall.stacks.splice(index, 1);
  return tile;
}

/** Normal draw from the front of the wall. Changes the wall. */
export function drawFront(wall: Wall): Tile {
  return take(wall, false);
}

/** Replacement draw (after a flower or a gong) from the back. Changes the wall. */
export function drawBack(wall: Wall): Tile {
  return take(wall, true);
}

/**
 * Whole stacks the deal takes from the front: 53 tiles = 26 whole stacks + 1 tile. The 27th stack
 * is only half dealt, so it is still the first stack of the wall that's left.
 */
export const DEAL_FRONT_STACKS = 26;

/**
 * The order the stacks were taken in, for the deal animation: the first DEAL_FRONT_STACKS are the
 * whole stacks dealt from the front (first dealt first), and the last ones are the back-end stacks
 * in the order replacements took them (the first replacement is last in the list). The stacks still
 * in the wall sit in between. `remaining` is the wall after the deal, starting from its front.
 */
export function animationStackOrder(
  remaining: readonly { seat: number; position: number }[],
  perWall: number,
): { seat: number; position: number }[] {
  const N = SEATS * perWall;
  // The whole ring, in draw order, starting from the front of what's left in the wall.
  const ring: { seat: number; position: number }[] = [];
  let cur = { seat: remaining[0]!.seat, position: remaining[0]!.position };
  for (let i = 0; i < N; i++) {
    ring.push(cur);
    cur = cur.position < perWall - 1 ? { seat: cur.seat, position: cur.position + 1 } : { seat: (cur.seat + 3) % SEATS, position: 0 };
  }
  // Going round: the stacks dealt from the front are the last ones of the ring (wrapping round to the
  // start); the rest run on from the front of the wall, then the back-end stacks taken for replacements.
  return [...ring.slice(N - DEAL_FRONT_STACKS), ...ring.slice(0, N - DEAL_FRONT_STACKS)];
}
