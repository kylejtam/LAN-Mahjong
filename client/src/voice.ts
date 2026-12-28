/**
 * Spoken announcements (cards, claims, wins). The clips are made on the host computer
 * (Windows Hong Kong Chinese voice, see server/src/voiceClips.ts) and sent to every player
 * over the LAN. If the host has no clip, nothing is spoken.
 *
 * Every device works out the same announcements from the shared game state, so all
 * players hear them at the same moment. Each player's own setting decides whether it plays.
 */
import { soundContext } from './sounds';

const buffers = new Map<string, Promise<AudioBuffer | null>>();

function loadClip(key: string): Promise<AudioBuffer | null> {
  let p = buffers.get(key);
  if (!p) {
    p = (async () => {
      const a = soundContext();
      if (!a) return null;
      try {
        const res = await fetch(`/api/voice/${key}.wav`);
        if (!res.ok) return null;
        return await a.decodeAudioData(await res.arrayBuffer());
      } catch {
        return null;
      }
    })();
    buffers.set(key, p);
  }
  return p;
}

/** Load all the clips in the background, so they're ready at the first announcement. */
export function preloadVoice(keys: string[]): void {
  for (const k of keys) void loadClip(k);
}

/**
 * Say a phrase given as clip names, one after another (e.g. ['pong', 'm2'] = 碰二萬).
 * If any clip is missing, nothing is said.
 */
export function sayClips(keys: string[]): void {
  void Promise.all(keys.map(loadClip)).then((clips) => {
    const a = soundContext();
    if (!a || clips.some((c) => !c)) return;
    let t = a.currentTime + 0.05;
    for (const buf of clips as AudioBuffer[]) {
      const src = a.createBufferSource();
      src.buffer = buf;
      src.connect(a.destination);
      src.start(t);
      t += buf.duration + 0.02;
    }
  });
}

/**
 * Wake the sound on the first tap (iPads and phones need a touch before any sound).
 * The game's sound code does the real work; this just makes sure it is started.
 */
export function unlockVoiceOnFirstTap(): void {
  const wake = (): void => {
    soundContext();
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
  };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
}
