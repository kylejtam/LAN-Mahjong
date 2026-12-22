import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@lan-mahjong/shared';
import { closeRound, matchLabel, newMatch } from '../src/game/match.js';
import type { MatchState } from '../src/game/match.js';

/** Finish one hand where the dealer loses (so the dealer moves on). */
function playHand(m: MatchState): MatchState {
  const winner = (m.dealer + 1) % 4;
  const fake = { core: { phase: 'ended', result: { type: 'win', winner, discarder: m.dealer, changes: [0, 0, 0, 0], fan: 1 } } };
  const withRound = { ...m, round: fake as unknown as MatchState['round'] };
  return closeRound(withRound).match;
}

function playHands(m: MatchState, n: number): MatchState {
  let x = m;
  for (let i = 0; i < n && !x.finished; i++) x = playHand(x);
  return x;
}

describe('how many rounds the game lasts', () => {
  it('standard (4 rounds) ends after 16 hands', () => {
    const m = newMatch({ ...DEFAULT_SETTINGS, maxRounds: 4 });
    expect(playHands(m, 15).finished).toBe(false);
    expect(playHands(m, 16).finished).toBe(true);
  });
  it('1 round ends after 4 hands', () => {
    const m = newMatch({ ...DEFAULT_SETTINGS, maxRounds: 1 });
    expect(playHands(m, 3).finished).toBe(false);
    expect(playHands(m, 4).finished).toBe(true);
  });
  it('unlimited never ends by itself, and the wind keeps going round', () => {
    const m = newMatch({ ...DEFAULT_SETTINGS, maxRounds: null });
    const after = playHands(m, 40);
    expect(after.finished).toBe(false);
    expect(after.roundWind).toBe(2); // 10 full rounds on: West
    expect(after.roundsDone).toBe(10);
  });
  it('old games (no round count saved) still end after 4 rounds', () => {
    const m = newMatch({ ...DEFAULT_SETTINGS });
    const old = { ...m, settings: { ...m.settings } } as MatchState;
    delete (old.settings as { maxRounds?: number }).maxRounds;
    delete old.roundsDone;
    expect(playHands(old, 16).finished).toBe(true);
  });
  it('the game list label shows the round after the first four', () => {
    const m = newMatch({ ...DEFAULT_SETTINGS, maxRounds: null });
    const five = playHands(m, 16);
    expect(matchLabel(five, 'en')).toBe('East, game 1 · round 5');
    expect(matchLabel(newMatch({ ...DEFAULT_SETTINGS }), 'en')).toBe('East, game 1');
  });
});
