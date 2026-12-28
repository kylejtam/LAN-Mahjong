/**
 * Every spoken announcement, by clip name, with the Cantonese words to say.
 * The host computer makes these clips (server/src/voiceClips.ts) and players fetch them.
 * The bundled clips in client/public/voice use the same names.
 */
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

export const CLIP_TEXT: Record<string, string> = {
  ...Object.fromEntries(NUM.flatMap((n, i) => [
    [`m${i + 1}`, `${n}萬`],
    [`p${i + 1}`, `${n}筒`],
    [`s${i + 1}`, `${n}索`],
    [`fan${i + 1}`, `${n}番`],
  ])),
  fan10: '十番',
  wE: '東風', wS: '南風', wW: '西風', wN: '北風',
  dR: '紅中', dG: '發財', dW: '白板',
  f1: '梅', f2: '蘭', f3: '菊', f4: '竹',
  n1: '春', n2: '夏', n3: '秋', n4: '冬',
  chow: '上', pong: '碰', gong: '槓',
  win: '食糊', selfpick: '自摸', tie: '和',
};

export const CLIP_NAMES = Object.keys(CLIP_TEXT);
