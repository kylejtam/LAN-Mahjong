import { describe, expect, it } from 'vitest';
import { harpWanted } from '../src/game/glass.js';

// East (wind 0) scores with f1 (梅); North (wind 3) scores with f4 (竹).
const f = (type: string) => ({ type });

describe('harp sound for a flower drawn in play', () => {
  it('plays for a scoring flower when a non-scoring one is already held', () => {
    expect(harpWanted([f('f2')], 'f1', 0)).toBe(true);
  });

  it('plays for the second scoring flower', () => {
    expect(harpWanted([f('f1')], 'f1', 0)).toBe(true);
  });

  it('is silent for a scoring flower when there were no flowers before (first flower)', () => {
    expect(harpWanted([], 'f1', 0)).toBe(false);
  });

  it('is silent for a non-scoring flower', () => {
    expect(harpWanted([f('f1')], 'f2', 0)).toBe(false);
    expect(harpWanted([f('f2')], 'f3', 0)).toBe(false);
  });

  it('is silent for a third scoring flower', () => {
    expect(harpWanted([f('f1'), f('f1')], 'f1', 0)).toBe(false);
  });

  it('counts only the seat’s own scoring number', () => {
    // North's scoring flower is f4; f1 does not score for North.
    expect(harpWanted([f('f4')], 'f1', 3)).toBe(false);
    expect(harpWanted([f('f2')], 'f4', 3)).toBe(true);
  });
});
