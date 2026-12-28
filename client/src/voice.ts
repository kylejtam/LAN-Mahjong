/**
 * Spoken announcements (cards, claims, wins). The clips are made on the host computer
 * (Windows speech voices) and sent to every player over the LAN, so players' devices need
 * no Cantonese voice. If the host has none, the clips bundled with the game are used
 * (client/public/voice, made by scripts/make-voice.sh). If a clip can't be loaded at all,
 * the device's own voice speaks the words instead.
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
        // First the clip made on the host computer (served over the LAN), then the bundled one.
        // A clip that fails to load or decode moves on to the next one, not to the device voice.
        for (const url of [`/api/voice/${key}.wav`, `voice/${key}.mp3`]) {
          try {
            const res = await fetch(url);
            if (!res.ok) continue;
            return await a.decodeAudioData(await res.arrayBuffer());
          } catch {
            continue;
          }
        }
        return null;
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

/** The device's own voice, used only when a clip is missing. */
function speakWithDevice(text: string): void {
  if (typeof speechSynthesis === 'undefined' || !text) return;
  const voices = speechSynthesis.getVoices();
  const u = new SpeechSynthesisUtterance(text);
  const v = voices.find((x) => /^zh[-_]HK/i.test(x.lang)) ?? voices.find((x) => /^yue/i.test(x.lang)) ?? null;
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else u.lang = 'zh-HK';
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

/**
 * Say a phrase given as clip names, one after another (e.g. ['pong', 'm2'] = 碰二萬).
 * `fallbackText` is what the device voice says if any clip is missing.
 */
export function sayClips(keys: string[], fallbackText: string): void {
  void Promise.all(keys.map(loadClip)).then((clips) => {
    const a = soundContext();
    if (!a || clips.some((c) => !c)) {
      speakWithDevice(fallbackText);
      return;
    }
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
