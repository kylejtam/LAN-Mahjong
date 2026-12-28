import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { unlockAudioOnFirstTouch } from './celebrate';
import { unlockSoundOnFirstTap } from './sounds';
import { preloadVoice, unlockVoiceOnFirstTap } from './voice';
import { CLIP_NAMES } from '@lan-mahjong/shared';

// Phones only play sound after a tap: the first tap anywhere switches it on.
unlockAudioOnFirstTouch();
unlockSoundOnFirstTap();
unlockVoiceOnFirstTap();
preloadVoice(CLIP_NAMES);

createRoot(document.getElementById('root')!).render(<App />);
