import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { unlockAudioOnFirstTouch } from './celebrate';
import { unlockSoundOnFirstTap } from './sounds';
import { preloadVoice, unlockVoiceOnFirstTap } from './voice';

// Phones only play sound after a tap: the first tap anywhere switches it on.
unlockAudioOnFirstTouch();
unlockSoundOnFirstTap();
unlockVoiceOnFirstTap();
preloadVoice([
  ...['m', 'p', 's'].flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${s}${n}`)),
  'wE', 'wS', 'wW', 'wN', 'dR', 'dG', 'dW', 'f1', 'f2', 'f3', 'f4', 'n1', 'n2', 'n3', 'n4',
  'chow', 'pong', 'gong', 'win', 'selfpick', 'tie',
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `fan${n}`),
]);

createRoot(document.getElementById('root')!).render(<App />);
