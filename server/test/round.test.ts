import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, seededRng, tilesLeft } from '@lan-mahjong/shared';
import {
  RoundState,
  addedGong,
  availableActions,
  claim,
  concealedGong,
  discard,
  draw,
  drawReplacement,
  faceUpSuit,
  pass,
  selfDrawWin,
  settleEmptyWall,
  startRound,
  undo,
  undoProblem,
  holdClaim,
  releaseHold,
  settlePendingWin,
  WIN_PENDING_MS,
} from '../src/game/round.js';

/** A 胡 pressed, then the 3 s window passes: the hand is over. */
const won = (r: RoundState, seat: number, now: number): RoundState => {
  const x = claim(r, seat, { kind: 'win' }, now);
  return settlePendingWin(x, now + WIN_PENDING_MS) ?? x;
};
import { Setup, idOf, setupRound } from './helpers.js';

// A standard table. Dealer is seat 0 and must discard first.
// - Seat 2 can 碰 a red dragon (dR).
// - Seat 3 is waiting to win on dR.
// - Seat 1 can 上 s1 (has s2 s3).
const S: Setup['hands'] = [
  'm1 m2 m3 m4 m5 m6 m7 m8 m9 p1 p2 p3 s1 dR',
  'p4 p5 p6 p7 p8 p9 s2 s3 s4 s5 s6 s7 wE',
  'dR dR s8 s9 m1 m1 wS wS wS wW wW wW p2',
  'm5 m6 m7 p1 p2 p3 s6 s7 s8 wN wN wN dR',
];
const table = (extra: Partial<Setup> = {}): RoundState => setupRound({ hands: S, front: 'm9 p9 s9 m8', ...extra });
const dealerDiscards = (state: RoundState, type: string, at = 0): RoundState => discard(state, 0, idOf(state, 0, type), at);

describe('a real round start', () => {
  it('deals and waits for the dealer to discard', () => {
    const r = startRound({ dealer: 2, roundWind: 0, settings: { ...DEFAULT_SETTINGS }, rng: seededRng(5) });
    expect(r.core.turn).toBe(2);
    expect(r.core.phase).toBe('mustDiscard');
    expect(availableActions(r, 2, 0).discard).toBe(true);
    expect(availableActions(r, 3, 0).draw).toBe(false);
  });
});

describe('turns', () => {
  it('goes discard → next player draws → next player discards', () => {
    let r = dealerDiscards(table(), 's1');
    expect(r.core.turn).toBe(1);
    expect(r.core.phase).toBe('mustDraw');
    r = draw(r, 1, 100);
    expect(r.core.hands[1]).toHaveLength(14);
    expect(r.core.phase).toBe('mustDiscard');
    r = discard(r, 1, idOf(r, 1, 'wE'), 200);
    expect(r.core.turn).toBe(2);
  });

  it('refuses moves out of turn or in the wrong order', () => {
    const r = table();
    expect(() => draw(r, 0, 0)).toThrow(/discard/);
    expect(() => discard(r, 1, idOf(r, 1, 'wE'), 0)).toThrow(/not your turn/);
    const r2 = dealerDiscards(r, 's1');
    expect(() => discard(r2, 1, idOf(r2, 1, 'wE'), 0)).toThrow(/draw a tile first/);
  });
});

describe('claims', () => {
  it('碰: takes the discard, shows the pong, and it becomes their turn to discard', () => {
    let r = dealerDiscards(table(), 'dR');
    expect(availableActions(r, 2, 0).pong).toBe(true);
    r = claim(r, 2, { kind: 'pong' }, 500);
    expect(r.core.turn).toBe(2);
    expect(r.core.phase).toBe('mustDiscard');
    expect(r.core.melds[2]![0]!.kind).toBe('pong');
    expect(r.core.discards).toHaveLength(0);
    expect(r.core.hands[2]).toHaveLength(11);
  });

  it('上: the shown set is in order, lowest number first', () => {
    // Dealer throws s1; seat 1 uses s2 s3 (the claimed tile is the lowest).
    let r = dealerDiscards(table(), 's1');
    r = claim(r, 1, { kind: 'chow', tileIds: [idOf(r, 1, 's3'), idOf(r, 1, 's2')] }, 0);
    expect(r.core.melds[1]![0]!.tiles.map((t) => t.type)).toEqual(['s1', 's2', 's3']);
  });

  it('上: only the next player can chow', () => {
    let r = dealerDiscards(table(), 's1');
    const ids: [number, number] = [idOf(r, 1, 's2'), idOf(r, 1, 's3')];
    expect(availableActions(r, 1, 0).chow).toHaveLength(1);
    expect(() => claim(r, 2, { kind: 'chow', tileIds: ids }, 0)).toThrow();
    r = claim(r, 1, { kind: 'chow', tileIds: ids }, 0);
    expect(r.core.melds[1]![0]!.tiles.map((t) => t.type).sort()).toEqual(['s1', 's2', 's3']);
  });

  it('refuses a claim the hand cannot make', () => {
    const r = dealerDiscards(table(), 'm5');
    expect(() => claim(r, 2, { kind: 'pong' }, 0)).toThrow(/two matching/);
    expect(() => claim(r, 3, { kind: 'win' }, 0)).toThrow(/does not complete/);
    expect(() => claim(r, 0, { kind: 'pong' }, 0)).toThrow(/own tile/);
  });
});

describe('claiming after the next player draws (10 seconds, until they discard)', () => {
  it('lets a claim undo the draw within 10 seconds', () => {
    let r = dealerDiscards(table(), 'dR', 0);
    const wallBefore = tilesLeft(r.core.wall);
    r = draw(r, 1, 1000);
    expect(tilesLeft(r.core.wall)).toBe(wallBefore - 1);
    r = claim(r, 2, { kind: 'pong' }, 10900);
    expect(tilesLeft(r.core.wall)).toBe(wallBefore); // tile went back
    expect(r.core.hands[1]).toHaveLength(13);
    expect(r.core.turn).toBe(2);
  });

  it('the player who drew can no longer claim the tile (others still can for 10 s)', () => {
    // Dealer throws s1; seat 1 could Soeng it but draws instead.
    let r = dealerDiscards(table(), 's1', 0);
    expect(availableActions(r, 1, 0).chow).toHaveLength(1);
    r = draw(r, 1, 1000);
    expect(availableActions(r, 1, 1500).chow).toHaveLength(0);
    expect(() => claim(r, 1, { kind: 'chow', tileIds: [idOf(r, 1, 's2'), idOf(r, 1, 's3')] }, 1500)).toThrow(/already drawn/);
  });

  it('refuses after 10 seconds', () => {
    let r = dealerDiscards(table(), 'dR', 0);
    r = draw(r, 1, 1000);
    expect(() => claim(r, 2, { kind: 'pong' }, 11001)).toThrow(/Too late/);
  });

  it('ends early if the player who drew makes a hidden gong or wins instead of discarding', () => {
    // Seat 1 draws a fourth wE and makes a hidden gong: the dealer's discard can't be claimed any more.
    const hands: Setup['hands'] = [S[0], 'p4 p5 p6 p7 p8 p9 s2 s3 s4 wE wE wE s7', S[2], S[3]];
    let r = dealerDiscards(setupRound({ hands, front: 'wE', back: 'm9' }), 'dR', 0);
    r = draw(r, 1, 1000);
    r = concealedGong(r, 1, 'wE', 1500);
    expect(() => claim(r, 2, { kind: 'pong' }, 1600)).toThrow();
  });

  it('ends as soon as the next tile is discarded', () => {
    let r = dealerDiscards(table(), 'dR', 0);
    r = draw(r, 1, 1000);
    r = discard(r, 1, idOf(r, 1, 'wE'), 1500);
    expect(() => claim(r, 2, { kind: 'pong' }, 1600)).toThrow();
  });

  it('claims stay open for as long as nobody draws', () => {
    const r = dealerDiscards(table(), 'dR', 0);
    expect(() => claim(r, 2, { kind: 'pong' }, 999_999)).not.toThrow();
  });
});

describe('stronger claims taking over', () => {
  // Dealer discards s4: seat 1 can 上 it, seat 2 can 碰 it.
  const hands: Setup['hands'] = [
    'm1 m2 m3 m4 m5 m6 m7 m8 m9 p1 p2 p3 s1 s4',
    'p4 p5 p6 p7 p8 p9 s2 s3 s5 s6 s7 wE wE',
    'dR dR s4 s4 m1 m1 wS wS wS wW wW wW p2',
    'm5 m6 m7 p1 p2 p3 s6 s7 s8 wN wN wN dR',
  ];

  it('碰 takes over a 上 within 3 seconds, even after the 上 player acted', () => {
    let r = setupRound({ hands });
    r = dealerDiscards(r, 's4', 0);
    r = claim(r, 1, { kind: 'chow', tileIds: [idOf(r, 1, 's2'), idOf(r, 1, 's3')] }, 100);
    expect(r.core.melds[1]).toHaveLength(1);
    r = claim(r, 2, { kind: 'pong' }, 3000);
    expect(r.core.melds[1]).toHaveLength(0); // the 上 was reversed
    expect(r.core.hands[1]).toHaveLength(13);
    expect(r.core.melds[2]![0]!.kind).toBe('pong');
    expect(r.core.turn).toBe(2);
  });

  it('碰 cannot take over a 上 after 3 seconds', () => {
    let r = dealerDiscards(setupRound({ hands }), 's4', 0);
    r = claim(r, 1, { kind: 'chow', tileIds: [idOf(r, 1, 's2'), idOf(r, 1, 's3')] }, 100);
    expect(() => claim(r, 2, { kind: 'pong' }, 3101)).toThrow(/Too late/);
  });

  it('上 cannot take over a 碰', () => {
    let r = dealerDiscards(setupRound({ hands }), 's4', 0);
    r = claim(r, 2, { kind: 'pong' }, 100);
    expect(() => claim(r, 1, { kind: 'chow', tileIds: [idOf(r, 1, 's2'), idOf(r, 1, 's3')] }, 200)).toThrow();
  });

  it('胡 takes over a 碰 within 10 seconds, but not after', () => {
    let r = dealerDiscards(table(), 'dR', 0);
    r = claim(r, 2, { kind: 'pong' }, 100);
    expect(() => claim(r, 3, { kind: 'win' }, 10_101)).toThrow(/Too late/);
    r = won(r, 3, 9_000);
    expect(r.core.result).toMatchObject({ type: 'win', winner: 3, discarder: 0 });
    expect(r.core.melds[2]).toHaveLength(0);
  });
});

describe('two winners on one discard (截糊)', () => {
  // Dealer discards dR. Seat 1 and seat 3 can both win on it. Seat 1 is next
  // in turn order after the dealer, so seat 1 has priority.
  const hands: Setup['hands'] = [
    'm1 m2 m3 m4 m5 m6 m7 m8 m9 p1 p2 p3 s1 dR',
    'm2 m3 m4 p5 p6 p7 s3 s4 s5 wE wE wE dR',
    'm1 m1 s8 s9 wS wS wS wW wW wW p2 p8 p9',
    'm5 m6 m7 p1 p2 p3 s6 s7 s8 wN wN wN dR',
  ];

  it('a player who drew instead of claiming can undo the draw, then claim', () => {
    const hands2: Setup['hands'] = [S[0], S[1], S[2], S[3]];
    let r = dealerDiscards(setupRound({ hands: hands2 }), 'dR', 0);
    r = draw(r, 1, 1000); // seat 1 is next: draws instead of claiming
    expect(undoProblem(r, 1, false)).toBeNull();
    r = undo(r, 1);
    expect(r.core.phase).toBe('mustDraw');
    expect(r.core.turn).toBe(1);
    expect(r.window!.status.type).toBe('open');
    // The discard is back on offer to claim.
    expect(r.window!.tile.type).toBe('dR');
  });

  it('after a draw is undone, the discard can be undone too', () => {
    let r = dealerDiscards(setupRound({ hands }), 'dR', 0);
    r = draw(r, 1, 1000);
    r = undo(r, 1);
    expect(undoProblem(r, 0, false)).toBeNull();
  });

  it('the priority player can take the win within 3 seconds', () => {
    let r = dealerDiscards(setupRound({ hands }), 'dR', 0);
    r = claim(r, 3, { kind: 'win' }, 1000); // pressed first: waits, the priority player could still take it
    expect(r.core.result).toBeNull();
    r = claim(r, 1, { kind: 'win' }, 2000); // the priority player, within 3 s: takes it, and nobody can steal from them
    expect(r.core.result).toMatchObject({ winner: 1, discarder: 0 });
    expect(() => claim(r, 3, { kind: 'win' }, 6000)).toThrow();
  });

  it('a win that nobody earlier in turn order could take ends at once', () => {
    let r = dealerDiscards(setupRound({ hands }), 'dR', 0);
    r = claim(r, 1, { kind: 'win' }, 1000);
    expect(r.core.result).toMatchObject({ winner: 1, discarder: 0 });
  });

  it('the priority player is too late after 10 seconds', () => {
    let r = dealerDiscards(setupRound({ hands }), 'dR', 0);
    r = claim(r, 3, { kind: 'win' }, 1000);
    expect(() => claim(r, 1, { kind: 'win' }, 4_001)).toThrow(/Too late/);
  });

  it('a lower-priority player cannot take the win from the priority player', () => {
    let r = dealerDiscards(setupRound({ hands }), 'dR', 0);
    r = claim(r, 1, { kind: 'win' }, 1000);
    expect(() => claim(r, 3, { kind: 'win' }, 1500)).toThrow();
  });
});

describe('gongs and replacement tiles', () => {
  it('槓 on a discard: must draw a replacement from the back before discarding', () => {
    const hands: Setup['hands'] = [
      S[0],
      S[1],
      'dR dR dR m1 m1 wS wS wS wW wW wW p2 s9',
      'm5 m6 m7 p1 p2 p3 s6 s7 s8 wN wN wN s9',
    ];
    let r = dealerDiscards(setupRound({ hands, back: 'm9' }), 'dR');
    r = claim(r, 2, { kind: 'gong' }, 0);
    expect(r.core.phase).toBe('mustReplace');
    expect(() => discard(r, 2, idOf(r, 2, 'p2'), 0)).toThrow(/replacement/);
    r = drawReplacement(r, 2, 10);
    expect(r.core.hands[2]!.at(-1)!.type).toBe('m9');
    expect(r.core.phase).toBe('mustDiscard');
  });

  it('concealed 槓 on your own turn', () => {
    const hands: Setup['hands'] = ['dG dG dG dG m5 m6 m7 m8 m9 p1 p2 p3 s1 dR', S[1], S[2], S[3]];
    let r = setupRound({ hands, back: 'm2' });
    expect(availableActions(r, 0, 0).concealedGongs).toEqual(['dG']);
    r = concealedGong(r, 0, 'dG', 0);
    expect(r.core.melds[0]![0]).toMatchObject({ kind: 'gong', concealed: true });
    r = drawReplacement(r, 0, 0);
    expect(r.core.hands[0]).toHaveLength(11);
  });

  it('a win on the gong replacement tile scores 槓上開花', () => {
    const hands: Setup['hands'] = [
      S[0],
      S[1],
      'dR dR dR m1 m1 m1 s7 s8 wS wS wS wW wW',
      'm5 m6 m7 p1 p2 p3 s6 s7 s8 wN wN wN p9',
    ];
    let r = dealerDiscards(setupRound({ hands, back: 's9' }), 'dR');
    r = claim(r, 2, { kind: 'gong' }, 0);
    r = drawReplacement(r, 2, 0);
    expect(availableActions(r, 2, 0).selfDrawWin).toBe(true);
    r = selfDrawWin(r, 2, 0);
    expect(r.core.result!.type === 'win' && r.core.result!.items.map((i) => i.id)).toContain('gongReplacement');
  });

  it('robbing a gong 搶槓', () => {
    const hands: Setup['hands'] = [
      'm1 m2 m3 m4 m5 m6 m7 m8 m9 p1 p2 p3 s1 s5',
      'p4 p5 p6 p7 p8 p9 s2 s3 s4 wE wE wE dG',
      's5 s5 s5 m1 m1 wS wS wS wW wW wW p2 dR',
      'm5 m6 m7 p1 p2 p3 s6 s7 wN wN wN dW dW', // waiting on s5 or s8
    ];
    let r = dealerDiscards(setupRound({ hands }), 's5', 0);
    r = claim(r, 2, { kind: 'pong' }, 100);
    r = addedGong(r, 2, 's5', 200);
    expect(() => claim(r, 1, { kind: 'pong' }, 300)).toThrow(/only 胡/);
    r = won(r, 3, 300);
    const result = r.core.result!;
    expect(result).toMatchObject({ type: 'win', winner: 3, discarder: 2 });
    expect(result.type === 'win' && result.items.map((i) => i.id)).toContain('robbingGong');
    expect(r.core.melds[2]![0]).toMatchObject({ kind: 'pong' });
    expect(r.core.melds[2]![0]!.tiles).toHaveLength(3);
  });
});

describe('flowers during play', () => {
  it('a drawn flower goes to the flower area and a replacement must be drawn', () => {
    let r = setupRound({ hands: S, front: 'f2', back: 'm9', settings: { flowersOn: true } });
    r = dealerDiscards(r, 's1');
    r = draw(r, 1, 0);
    expect(r.core.flowers[1]!.map((t) => t.type)).toEqual(['f2']);
    expect(r.core.phase).toBe('mustReplace');
    expect(() => discard(r, 1, idOf(r, 1, 'wE'), 0)).toThrow(/replacement/);
    r = drawReplacement(r, 1, 0);
    expect(r.core.hands[1]!.at(-1)!.type).toBe('m9');
    expect(r.core.phase).toBe('mustDiscard');
  });
});

describe('winning', () => {
  it('self-draw 自摸: everyone pays double', () => {
    const hands: Setup['hands'] = [S[0], 'm2 m3 m4 p5 p6 p7 s3 s4 s5 wE wE wE dG', S[2], S[3]];
    let r = dealerDiscards(setupRound({ hands, front: 'dG' }), 's1');
    r = draw(r, 1, 0);
    r = selfDrawWin(r, 1, 0);
    const res = r.core.result!;
    expect(res).toMatchObject({ type: 'win', winner: 1, discarder: null });
    if (res.type !== 'win') throw new Error();
    expect(res.items.map((i) => i.id)).toContain('selfDraw');
    expect(res.changes[0]).toBe(res.changes[2]);
    expect(res.changes[2]).toBe(res.changes[3]);
    expect(res.changes.reduce((a, b) => a + b)).toBe(0);
  });

  it('remembers which tile completed the hand (for the summary highlight)', () => {
    const hands: Setup['hands'] = [S[0], 'm2 m3 m4 p5 p6 p7 s3 s4 s5 wE wE wE dG', S[2], S[3]];
    let r = dealerDiscards(setupRound({ hands, front: 'dG' }), 's1');
    r = draw(r, 1, 0);
    const drawn = r.core.hands[1]!.at(-1)!;
    r = selfDrawWin(r, 1, 0);
    expect(r.core.result).toMatchObject({ type: 'win', winningTileId: drawn.id });
    // Winning on a discard: the discarded tile.
    const t = table();
    const dR = idOf(t, 0, 'dR');
    const done = won(dealerDiscards(t, 'dR'), 3, 0);
    expect(done.core.result).toMatchObject({ type: 'win', winningTileId: dR });
  });

  it('cannot self-draw win without having just drawn', () => {
    const r = claim(dealerDiscards(table(), 'dR'), 2, { kind: 'pong' }, 0);
    expect(() => selfDrawWin(r, 2, 0)).toThrow();
  });

  it('heavenly hand 天胡: dealer wins on the deal', () => {
    const r = setupRound({ hands: ['m1 m2 m3 m4 m5 m6 m7 m8 m9 p1 p2 p3 s1 s1', S[1], S[2], S[3]] });
    const res = selfDrawWin(r, 0, 0).core.result!;
    expect(res.type === 'win' && res.items.map((i) => i.id)).toEqual(['heavenly']);
  });

  it('earthly hand 地胡: winning on the dealer\'s first discard', () => {
    const r = won(dealerDiscards(table(), 'dR'), 3, 0);
    const res = r.core.result!;
    expect(res.type === 'win' && res.items.map((i) => i.id)).toEqual(['earthly']);
  });

  it('chicken win (below minimum fan): winner pays 32 to each', () => {
    // Seat 1 wins with a plain hand worth only a little, minimum fan 9.
    const hands: Setup['hands'] = [S[0], 'm2 m3 m4 p5 p6 p7 s3 s4 s5 s7 s8 wE wE', S[2], 'm5 m6 m7 p1 p2 p3 s6 s7 wN wN wN dW dW'];
    let r = setupRound({ hands, front: 's9', settings: { minFan: 9 } });
    r = dealerDiscards(r, 's1');
    r = draw(r, 1, 0);
    r = selfDrawWin(r, 1, 0);
    expect(r.core.result).toMatchObject({ isChicken: true, changes: [32, -96, 32, 32] });
  });
});

describe('liability 包 for one-suit hands', () => {
  // Seat 1 already shows 3 face-up pongs of dots (p1 p2 p3) and hides p5 p6 p7 p9.
  const LIAB: Setup['hands'] = [
    'm1 m2 m3 m4 m5 m6 m7 m8 m9 s1 s2 s3 wE p9',
    'p1 p1 p1 p2 p2 p2 p3 p3 p3 p5 p6 p7 p9',
    'dR dR s8 s9 m1 m1 wS wS wS wW wW wW s7',
    'm5 m6 m7 s4 s5 s6 s6 s7 s8 wN wN wN dW',
  ];
  /** Move tiles from a seat's hidden hand into face-up pongs (as if claimed earlier). */
  function showPongs(state: RoundState, seat: number, types: string[]): RoundState {
    const next = structuredClone(state);
    for (const type of types) {
      const tiles = next.core.hands[seat]!.filter((t) => t.type === type).slice(0, 3);
      next.core.hands[seat] = next.core.hands[seat]!.filter((t) => !tiles.includes(t));
      next.core.melds[seat]!.push({ kind: 'pong', tiles, concealed: false, claimedFrom: 2 });
    }
    return next;
  }
  const start = (liabilityOn: boolean, hands = LIAB, front?: string): RoundState =>
    showPongs(setupRound({ hands, front, settings: { minFan: 0, liabilityOn } }), 1, ['p1', 'p2', 'p3']);

  it('knows when 9 tiles of one suit are showing', () => {
    const r = start(true);
    expect(faceUpSuit(r.core.melds[1]!)).toBe('p');
    expect(faceUpSuit(r.core.melds[0]!)).toBeNull();
  });

  it('the player who discards the winning tile of that suit pays everything', () => {
    const r = won(dealerDiscards(start(true), 'p9'), 1, 0);
    const res = r.core.result!;
    if (res.type !== 'win') throw new Error('expected a win');
    expect(res.items.map((i) => i.id)).toContain('fullFlush');
    expect(res.liableSeat).toBe(0);
    expect(res.changes[2]).toBe(0);
    expect(res.changes[3]).toBe(0);
    expect(res.changes[0]).toBe(-res.changes[1]!);
    // With the setting off, the others pay their usual share.
    const off = won(dealerDiscards(start(false), 'p9'), 1, 0).core.result!;
    if (off.type !== 'win') throw new Error('expected a win');
    expect(off.liableSeat ?? null).toBeNull();
    expect(off.changes[2]).toBeLessThan(0);
    expect(off.changes[1]).toBe(res.changes[1]); // the winner gets the same total either way
  });

  it('feeding a set counts too: a later self-draw win is paid by the feeder alone', () => {
    const hands: Setup['hands'] = [LIAB[0].replace('p9', 'p8'), LIAB[1], LIAB[2], LIAB[3]];
    let r = start(true, hands, 'dG dG dG p9');
    r = dealerDiscards(r, 'p8');
    r = claim(r, 1, { kind: 'chow', tileIds: [idOf(r, 1, 'p6'), idOf(r, 1, 'p7')] }, 0); // fed by seat 0
    expect(r.core.liable?.[1]).toBe(0);
    r = discard(r, 1, idOf(r, 1, 'p5'), 0);
    for (const seat of [2, 3, 0]) {
      r = draw(r, seat, 0);
      r = discard(r, seat, idOf(r, seat, 'dG'), 0);
    }
    r = draw(r, 1, 0);
    r = selfDrawWin(r, 1, 0);
    const res = r.core.result!;
    if (res.type !== 'win') throw new Error('expected a win');
    expect(res.liableSeat).toBe(0);
    expect(res.changes).toEqual([-res.changes[1]!, res.changes[1], 0, 0]);
    // Undo the win: the liability is still remembered for the hand.
    expect(undo(r, 1, true).core.liable?.[1]).toBe(0);
  });
});

describe('the wall running out', () => {
  it('is a tie once nobody can take the last tile (everyone who could has passed)', () => {
    let r = startRound({ dealer: 0, roundWind: 0, settings: { ...DEFAULT_SETTINGS, flowersOn: false }, rng: seededRng(3) });
    let t = 0;
    while (r.core.phase !== 'ended') {
      const seat = r.core.turn;
      t += 10;
      const settled = settleEmptyWall(r, t);
      if (settled) r = settled;
      else if (tilesLeft(r.core.wall) === 0 && r.core.phase !== 'mustDiscard') {
        // Someone could still take the last tile: they say no.
        const passer = [0, 1, 2, 3].find((s) => availableActions(r, s, t).pass);
        expect(passer).toBeDefined();
        expect(availableActions(r, seat, t).draw).toBe(false); // nobody can end it early by drawing
        r = pass(r, passer!, t);
      } else if (r.core.phase === 'mustDiscard') r = discard(r, seat, r.core.hands[seat]!.at(-1)!.id, t);
      else if (r.core.phase === 'mustDraw') r = draw(r, seat, t);
      else r = drawReplacement(r, seat, t);
    }
    expect(r.core.result).toEqual({ type: 'draw' });
    expect(tilesLeft(r.core.wall)).toBe(0);
  });

  /** A table where the wall is empty and the dealer is about to throw dR (seat 3 can win on it). */
  const emptyWall = (discardCount = 60): RoundState => {
    const hands: Setup['hands'] = [
      'm1 m2 m3 m4 m5 m6 m7 m8 m9 p1 p2 p3 s1 dR',
      'p4 p5 p6 p7 p8 p9 s2 s3 s4 s5 s6 s7 wE',
      'p1 p4 p7 s1 s4 s7 m1 m4 m7 wE wS dR dR',
      'm2 m3 m4 p5 p6 p7 s3 s4 s5 s7 s8 s9 dR',
    ];
    const r = setupRound({ hands, settings: { minFan: 0 } });
    // Empty the wall (its tiles go to old discards, so the tile set stays whole).
    const core = structuredClone(r.core);
    for (const st of core.wall.stacks) for (const t of st.tiles) core.discards.push({ tile: t, by: 1 });
    for (const st of core.wall.stacks) st.tiles = [];
    core.discardCount = discardCount;
    return { ...r, core };
  };

  it('waits for a player who can win on the last discard, however long they take', () => {
    const r = discard(emptyWall(), 0, idOf(emptyWall(), 0, 'dR'), 0);
    expect(availableActions(r, 3, 0)).toMatchObject({ win: true, pass: true });
    expect(availableActions(r, 2, 0)).toMatchObject({ pong: true, pass: true });
    expect(settleEmptyWall(r, 60_000)).toBeNull(); // a minute later: still waiting for seat 3
    expect(availableActions(r, 2, 60_000).pong).toBe(false); // the pong chance ran out after 10 s
    expect(() => draw(r, 1, 60_000)).toThrow(/Waiting/);
    const done = won(r, 3, 60_000);
    const res = done.core.result!;
    if (res.type !== 'win') throw new Error('expected a win');
    expect(res.items.map((i) => i.zh)).toContain('河底撈魚');
    expect(res.items.map((i) => i.zh)).not.toContain('海底撈月');
  });

  it('chow / pong / gong on the last tile can wait 10 s; Pass ends the wait sooner', () => {
    let r = discard(emptyWall(), 0, idOf(emptyWall(), 0, 'dR'), 0);
    r = pass(r, 3, 100); // seat 3 doesn't want to win
    expect(availableActions(r, 3, 100).win).toBe(false); // and can't change their mind
    expect(settleEmptyWall(r, 5_000)).toBeNull(); // seat 2 can still pong
    expect(settleEmptyWall(r, 10_001)?.core.result).toEqual({ type: 'draw' }); // 10 s gone: a tie
    expect(settleEmptyWall(pass(r, 2, 200), 300)?.core.result).toEqual({ type: 'draw' }); // or as soon as seat 2 passes
  });

  it('after a pong on the last tile, the new discard is waited on in the same way', () => {
    let r = discard(emptyWall(), 0, idOf(emptyWall(), 0, 'dR'), 0);
    r = pass(r, 3, 100);
    r = claim(r, 2, { kind: 'pong' }, 200);
    expect(settleEmptyWall(r, 300)).toBeNull(); // seat 2 must throw a tile first
    r = discard(r, 2, idOf(r, 2, 'wS'), 400);
    expect(r.window?.passed ?? []).toEqual([]); // a new tile: everyone may decide again
    expect(settleEmptyWall(r, 500)).toEqual(settleEmptyWall(r, 500)); // nobody can use wS: a tie
    expect(settleEmptyWall(r, 500)?.core.result).toEqual({ type: 'draw' });
  });

});

describe('undo', () => {
  it('you undo your own discard: the tile goes back and it is your turn again', () => {
    let r = dealerDiscards(table(), 'dR');
    expect(availableActions(r, 0, 0).undo).toBe(true);
    expect(availableActions(r, 1, 0).undo).toBe(false);
    r = undo(r, 0);
    expect(r.core.turn).toBe(0);
    expect(r.core.phase).toBe('mustDiscard');
    expect(r.core.hands[0]).toHaveLength(14);
    expect(r.core.discards).toHaveLength(0);
  });

  it('only the player who made the move can undo it', () => {
    const r = dealerDiscards(table(), 'dR');
    expect(() => undo(r, 1)).toThrow(/your own move/);
    expect(() => undo(r, 2)).toThrow(/your own move/);
  });

  it('a discard can no longer be undone once the next player has drawn', () => {
    const r = draw(dealerDiscards(table(), 'dR'), 1, 0);
    expect(() => undo(r, 0)).toThrow(/Too late|your own move/);
  });

  it('multiple undos go most recent first (example from the notes)', () => {
    // Seat 0 moves, then seat 1 moves; now it is seat 2's turn.
    let r = dealerDiscards(table(), 's1');
    const wallAfterFirst = tilesLeft(r.core.wall);
    r = draw(r, 1, 0);
    r = discard(r, 1, idOf(r, 1, 'wE'), 0);
    expect(r.core.turn).toBe(2);
    // Seat 1 undoes its own discard: it holds 14 tiles again.
    r = undo(r, 1);
    expect(r.core.turn).toBe(1);
    expect(r.core.hands[1]).toHaveLength(14);
    // Seat 0's discard can't be undone now: seat 1 has drawn since.
    expect(() => undo(r, 0)).toThrow(/Too late|your own move/);
    expect(tilesLeft(r.core.wall)).toBe(wallAfterFirst - 1);
  });

  it('undoing a 碰 puts the tile back on the table', () => {
    let r = claim(dealerDiscards(table(), 'dR'), 2, { kind: 'pong' }, 0);
    expect(() => undo(r, 0)).toThrow(/your own move/);
    r = undo(r, 2);
    expect(r.core.melds[2]).toHaveLength(0);
    expect(r.core.discards).toHaveLength(1);
    expect(r.core.turn).toBe(1);
  });

  it('undoing a win needs everyone to agree', () => {
    let r = won(dealerDiscards(table(), 'dR'), 3, 0);
    expect(() => undo(r, 1)).toThrow(/agree/);
    r = undo(r, 1, true);
    expect(r.core.result).toBeNull();
    expect(r.core.phase).toBe('mustDraw');
  });
});

describe('holding a claim', () => {
  it('a hold stops the next player drawing, and Cancel lets them draw', () => {
    let r = dealerDiscards(table(), 'dR');
    r = holdClaim(r, 2, 'pong', 0);
    expect(r.window!.holds).toEqual([{ seat: 2, kind: 'pong' }]);
    expect(availableActions(r, 1, 0).draw).toBe(false);
    expect(() => draw(r, 1, 0)).toThrow(/Waiting for a claim/);
    r = releaseHold(r, 2);
    expect(availableActions(r, 1, 0).draw).toBe(true);
  });

  it('holding after the next player drew puts their tile back on the wall', () => {
    let r = dealerDiscards(table(), 'dR');
    const left = tilesLeft(r.core.wall);
    r = draw(r, 1, 0);
    r = holdClaim(r, 2, 'pong', 100);
    expect(tilesLeft(r.core.wall)).toBe(left);
    expect(r.core.hands[1]).toHaveLength(13);
    r = claim(r, 2, { kind: 'pong' }, 200);
    expect(r.core.melds[2]).toHaveLength(1);
    expect(r.window!.holds).toBeUndefined();
  });

  it('cannot hold a claim you cannot make', () => {
    const r = dealerDiscards(table(), 'dR');
    expect(() => holdClaim(r, 1, 'pong', 0)).toThrow(/cannot claim/);
  });
});

describe('random play never loses or creates a tile', () => {
  it('survives 60 random rounds of legal moves, claims and undos', () => {
    const rng = seededRng(2024);
    const pick = <T>(xs: T[]): T => xs[Math.floor(rng() * xs.length)]!;
    for (let game = 0; game < 60; game++) {
      let r = startRound({
        dealer: game % 4,
        roundWind: 0,
        settings: { ...DEFAULT_SETTINGS, flowersOn: game % 2 === 0 },
        rng,
      });
      let now = 0;
      for (let step = 0; step < 400 && r.core.phase !== 'ended'; step++) {
        now += Math.floor(rng() * 4000);
        const options: (() => RoundState)[] = [];
        for (let seat = 0; seat < 4; seat++) {
          const a = availableActions(r, seat, now);
          if (a.draw) options.push(() => draw(r, seat, now));
          if (a.drawReplacement) options.push(() => drawReplacement(r, seat, now));
          if (a.discard) {
            const hand = r.core.hands[seat]!;
            options.push(() => discard(r, seat, pick(hand).id, now), () => discard(r, seat, pick(hand).id, now));
          }
          if (a.selfDrawWin) options.push(() => selfDrawWin(r, seat, now));
          for (const g of a.concealedGongs) options.push(() => concealedGong(r, seat, g, now));
          for (const g of a.addedGongs) options.push(() => addedGong(r, seat, g, now));
          for (const ids of a.chow) options.push(() => claim(r, seat, { kind: 'chow', tileIds: ids }, now));
          if (a.pong) options.push(() => claim(r, seat, { kind: 'pong' }, now));
          if (a.gong) options.push(() => claim(r, seat, { kind: 'gong' }, now));
          if (a.win) options.push(() => claim(r, seat, { kind: 'win' }, now));
          if (a.undo && rng() < 0.2) options.push(() => undo(r, seat));
        }
        expect(options.length).toBeGreaterThan(0);
        r = pick(options)(); // every move re-checks the full tile set
      }
    }
  });
});
