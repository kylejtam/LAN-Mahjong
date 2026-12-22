/**
 * Spoken announcements on this device (the device's own voice; Cantonese if it has one).
 * Only used when the player has turned on voice announcements.
 *
 * Phones and tablets only speak after a tap, so the first tap wakes the voice.
 */

let voiceReady = false;

function cantoneseVoice(): SpeechSynthesisVoice | null {
  const all = speechSynthesis.getVoices();
  return (
    all.find((v) => /^zh[-_]HK/i.test(v.lang)) ??
    all.find((v) => /^yue/i.test(v.lang)) ??
    all.find((v) => /^zh[-_]TW/i.test(v.lang)) ??
    null
  );
}

/** Wake the voice on the first tap (needed on iPad and iPhone). */
export function unlockVoiceOnFirstTap(): void {
  if (typeof speechSynthesis === 'undefined') return;
  const wake = (): void => {
    if (!voiceReady) {
      voiceReady = true;
      speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    }
    window.removeEventListener('pointerdown', wake);
    window.removeEventListener('keydown', wake);
  };
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
}

/** Say a word or phrase in Cantonese. Words queue up in the order they were given. */
export function say(text: string): void {
  if (typeof speechSynthesis === 'undefined' || !text) return;
  const u = new SpeechSynthesisUtterance(text);
  const v = cantoneseVoice();
  if (v) {
    u.voice = v;
    u.lang = v.lang;
  } else {
    u.lang = 'zh-HK';
  }
  u.rate = 0.9;
  speechSynthesis.speak(u);
}
