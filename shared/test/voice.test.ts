import { describe, expect, it } from 'vitest';
import { NORMAL_TYPES } from '../src/tiles.js';
import { fanWords, tileWords } from '../src/voice.js';

describe('the Cantonese announcements', () => {
  it('has a word for every card and flower', () => {
    for (const t of NORMAL_TYPES) expect(tileWords(t).length).toBeGreaterThan(0);
    for (const f of ['f1', 'f2', 'f3', 'f4', 'n1', 'n2', 'n3', 'n4'] as const) expect(tileWords(f).length).toBe(1);
  });
  it('says the cards as agreed', () => {
    expect(tileWords('m1')).toBe('一萬');
    expect(tileWords('p9')).toBe('九筒');
    expect(tileWords('s5')).toBe('五索');
    expect(tileWords('wE')).toBe('東');
    expect(tileWords('dR')).toBe('紅中');
    expect(tileWords('f3')).toBe('菊');
  });
  it('says the fan count', () => {
    expect(fanWords(1)).toBe('一番');
    expect(fanWords(3)).toBe('三番');
    expect(fanWords(10)).toBe('十番');
  });
});
