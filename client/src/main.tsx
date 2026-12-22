import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { unlockAudioOnFirstTouch } from './celebrate';
import { unlockSoundOnFirstTap } from './sounds';
import { unlockVoiceOnFirstTap } from './voice';

// Phones only play sound after a tap: the first tap anywhere switches it on.
unlockAudioOnFirstTouch();
unlockSoundOnFirstTap();
unlockVoiceOnFirstTap();

createRoot(document.getElementById('root')!).render(<App />);
