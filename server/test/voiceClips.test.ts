import { mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIP_NAMES, CLIP_TEXT } from '@lan-mahjong/shared';
import { hostClipPath, manifestText, prepareHostClips, speechScript, startHostClips, voiceStatus } from '../src/voiceClips.js';

const freshDir = (): string => mkdtempSync(join(tmpdir(), 'voice-'));

/** A stand-in for PowerShell: writes every clip, as the real script would. */
const fakeWindows = (voice: string) => async (script: string) => {
  const dir = script.replace(/[\\/]make-clips\.ps1$/, '');
  for (const n of CLIP_NAMES) writeFileSync(join(dir, `${n}.wav`), 'RIFF');
  return { code: 0, out: `Some header\r\n${voice}` };
};

describe('shared clip words', () => {
  it('covers the tiles, claims, wins and fan', () => {
    for (const n of ['m1', 'p9', 's5', 'wE', 'dG', 'f4', 'n2', 'chow', 'pong', 'gong', 'win', 'selfpick', 'tie', 'fan1', 'fan10']) {
      expect(CLIP_TEXT[n]).toBeTruthy();
    }
    expect(CLIP_TEXT.m2).toBe('二萬');
    expect(CLIP_TEXT.fan10).toBe('十番');
  });

  it('writes one line per clip, tab-separated, in UTF-8', () => {
    const lines = manifestText().trim().split('\n');
    expect(lines.length).toBe(CLIP_NAMES.length);
    expect(lines[0]).toBe(`${CLIP_NAMES[0]}\t${CLIP_TEXT[CLIP_NAMES[0]!]}`);
  });
});

describe('the Windows speech script', () => {
  const script = speechScript('C:\\data\\voice\\words.txt', 'C:\\data\\voice');

  it('picks a Hong Kong Chinese voice and exits 3 when there is none', () => {
    expect(script).toContain('zh-HK');
    expect(script).toContain('exit 3');
    expect(script).toContain('SelectVoice');
  });

  it('is plain ASCII, so no language setting can garble it', () => {
    expect(/^[\x00-\x7f]*$/.test(script)).toBe(true);
  });

  it('quotes paths safely', () => {
    expect(speechScript("C:\\Kyle's\\words.txt", 'C:\\x')).toContain("'C:\\Kyle''s\\words.txt'");
  });
});

describe('making the clips on the host', () => {
  it('makes every clip and reports the Windows voice', async () => {
    const dir = freshDir();
    const st = await prepareHostClips(dir, fakeWindows('Microsoft Tracy'));
    expect(st).toEqual({ engine: 'host', voice: 'Microsoft Tracy' });
    expect(hostClipPath(dir, 'pong')).toBe(join(dir, 'pong.wav'));
  });

  it('reuses the clips when the words have not changed', async () => {
    const dir = freshDir();
    await prepareHostClips(dir, fakeWindows('Microsoft Tracy'));
    let ran = false;
    const st = await prepareHostClips(dir, async () => {
      ran = true;
      return { code: 0, out: '' };
    });
    expect(ran).toBe(false);
    expect(st).toEqual({ engine: 'host', voice: 'Microsoft Tracy' });
  });

  it('falls back to the bundled clips when no Cantonese voice is installed', async () => {
    const dir = freshDir();
    const st = await prepareHostClips(dir, async () => ({ code: 3, out: '' }));
    expect(st.engine).toBe('bundled');
    expect(existsSync(join(dir, 'words.hash'))).toBe(false);
  });

  it('falls back when the script fails part-way', async () => {
    const dir = freshDir();
    const st = await prepareHostClips(dir, async () => ({ code: 1, out: '' }));
    expect(st.engine).toBe('bundled');
  });

  it('does nothing on a computer that is not Windows', () => {
    startHostClips(freshDir(), 'linux');
    expect(voiceStatus().engine).toBe('bundled');
  });

  it('never serves a file for a name that is not a clip', () => {
    const dir = freshDir();
    writeFileSync(join(dir, 'secret.wav'), 'x');
    expect(hostClipPath(dir, '../secret')).toBeNull();
    expect(hostClipPath(dir, 'secret')).toBeNull();
  });
});
