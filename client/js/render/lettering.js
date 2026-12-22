// MAFIA 11 글씨 — 글꼴 파일 없이 직접 설계한 "철판 블록체"(한글·영문 대문자·숫자)를 Canvas로 그린다.
// 맵 이름 로고(SPACE 등)와 같은 그림체: 굵고 곧은 획 + 깎인 모서리(bevel 이음) + 검은 외곽 + 아래로 뽑힌 두께 + 위가 밝은 금속 면.
// 한글은 자모를 획(가운데 선)으로 정의하고 초성·중성·종성 자리 상자에 맞춰 조합한다 — 어떤 글자든 그릴 수 있다.
// 가독성 우선: 획 사이가 좁아지면(ㄹ·ㅂ 같은 복잡한 자모가 작은 상자에 들어갈 때) 그 자모만 획을 가늘게 한다.
// 색은 토큰만(--logo-*, --sign-*). 큰 제목·배너·바닥에 칠한 방 이름처럼 "중요한 문구"에만 쓴다(작은 안내·툴팁은 글꼴 그대로).
import { colors } from './palette.js';

const S = 0.105;        // 기본 획 두께(em)
const GAP = 1.75;       // 평행한 두 획 사이 최소 간격 = 획 두께 × GAP
const TRACK = 0.05;     // 글자 사이(em)

/* ───── 자모 획: 단위 상자(0..1) 안의 가운데 선. rows/cols = 평행한 가로/세로 획 줄 수(획 두께 제한 계산용) ───── */
const OCT = [[0.3, 0], [0.7, 0], [1, 0.3], [1, 0.7], [0.7, 1], [0.3, 1], [0, 0.7], [0, 0.3], [0.3, 0]];
const C = {
  ㄱ: { s: [[[0, 0], [1, 0], [1, 1]]], rows: 1, cols: 1 },
  ㄴ: { s: [[[0, 0], [0, 1], [1, 1]]], rows: 1, cols: 1 },
  ㄷ: { s: [[[1, 0], [0, 0], [0, 1], [1, 1]]], rows: 2, cols: 1 },
  ㄹ: { s: [[[0, 0], [1, 0], [1, 0.5], [0, 0.5], [0, 1], [1, 1]]], rows: 3, cols: 2 },
  ㅁ: { s: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]], rows: 2, cols: 2 },
  ㅂ: { s: [[[0, 0], [0, 1], [1, 1], [1, 0]], [[0, 0.48], [1, 0.48]]], rows: 2, cols: 2 },
  ㅅ: { s: [[[0, 1], [0.5, 0], [1, 1]]], rows: 1, cols: 2 },
  ㅇ: { s: [OCT], rows: 2, cols: 2 },
  ㅈ: { s: [[[0, 0], [1, 0]], [[0, 1], [0.5, 0.04], [1, 1]]], rows: 1, cols: 2 },
  ㅊ: { s: [[[0.5, 0], [0.5, 0.3]], [[0, 0.3], [1, 0.3]], [[0, 1], [0.5, 0.32], [1, 1]]], rows: 2, cols: 2 },
  ㅋ: { s: [[[0, 0], [1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]], rows: 2, cols: 1 },
  ㅌ: { s: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.9, 0.5]]], rows: 3, cols: 1 },
  ㅍ: { s: [[[0, 0], [1, 0]], [[0, 1], [1, 1]], [[0.3, 0], [0.3, 1]], [[0.7, 0], [0.7, 1]]], rows: 2, cols: 3 },
  ㅎ: { s: [[[0.5, 0], [0.5, 0.2]], [[0.06, 0.2], [0.94, 0.2]], [[0.36, 0.42], [0.64, 0.42], [0.84, 0.58], [0.84, 0.84], [0.64, 1], [0.36, 1], [0.16, 0.84], [0.16, 0.58], [0.36, 0.42]]], rows: 3, cols: 2 },
};
// 겹자음·겹받침 = 두 자음을 나란히
const PAIR = { ㄲ: 'ㄱㄱ', ㄸ: 'ㄷㄷ', ㅃ: 'ㅂㅂ', ㅆ: 'ㅅㅅ', ㅉ: 'ㅈㅈ', ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

// 세로 모음(오른쪽 기둥) — 단위 상자 안. n = 기둥 수(폭 결정)
const V = {
  ㅏ: { s: [[[0.3, 0], [0.3, 1]], [[0.3, 0.48], [1, 0.48]]], n: 1 },
  ㅑ: { s: [[[0.3, 0], [0.3, 1]], [[0.3, 0.34], [1, 0.34]], [[0.3, 0.64], [1, 0.64]]], n: 1 },
  ㅓ: { s: [[[0.7, 0], [0.7, 1]], [[0, 0.48], [0.7, 0.48]]], n: 1 },
  ㅕ: { s: [[[0.7, 0], [0.7, 1]], [[0, 0.34], [0.7, 0.34]], [[0, 0.64], [0.7, 0.64]]], n: 1 },
  ㅣ: { s: [[[0.5, 0], [0.5, 1]]], n: 0 },
  ㅐ: { s: [[[0.18, 0], [0.18, 1]], [[0.18, 0.48], [0.58, 0.48]], [[1, 0], [1, 1]]], n: 2 },
  ㅒ: { s: [[[0.18, 0], [0.18, 1]], [[0.18, 0.34], [0.58, 0.34]], [[0.18, 0.64], [0.58, 0.64]], [[1, 0], [1, 1]]], n: 2 },
  ㅔ: { s: [[[0.5, 0], [0.5, 1]], [[0, 0.48], [0.5, 0.48]], [[1, 0], [1, 1]]], n: 2 },
  ㅖ: { s: [[[0.5, 0], [0.5, 1]], [[0, 0.34], [0.5, 0.34]], [[0, 0.64], [0.5, 0.64]], [[1, 0], [1, 1]]], n: 2 },
};
// 가로 모음(아래 줄) — 단위 상자 안
const H = {
  ㅗ: [[[0.5, 0], [0.5, 1]], [[0, 1], [1, 1]]],
  ㅛ: [[[0.32, 0], [0.32, 1]], [[0.68, 0], [0.68, 1]], [[0, 1], [1, 1]]],
  ㅜ: [[[0, 0], [1, 0]], [[0.54, 0], [0.54, 1]]],
  ㅠ: [[[0, 0], [1, 0]], [[0.32, 0], [0.32, 1]], [[0.68, 0], [0.68, 1]]],
  ㅡ: [[[0, 0.5], [1, 0.5]]],
};
// 섞인 모음 = 가로 + 세로
const MIX = { ㅘ: ['ㅗ', 'ㅏ'], ㅙ: ['ㅗ', 'ㅐ'], ㅚ: ['ㅗ', 'ㅣ'], ㅝ: ['ㅜ', 'ㅓ'], ㅞ: ['ㅜ', 'ㅔ'], ㅟ: ['ㅜ', 'ㅣ'], ㅢ: ['ㅡ', 'ㅣ'] };

/* ───── 영문 대문자·숫자·기호(단위 상자, 폭 w em) ───── */
const L = {
  A: [[[0, 1], [0, 0.25], [0.25, 0], [0.75, 0], [1, 0.25], [1, 1]], [[0, 0.56], [1, 0.56]]],
  B: [[[0, 1], [0, 0], [0.72, 0], [0.94, 0.18], [0.94, 0.32], [0.74, 0.48], [0, 0.48]], [[0.74, 0.48], [1, 0.66], [1, 0.82], [0.78, 1], [0, 1]]],
  C: [[[1, 0], [0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1], [1, 1]]],
  D: [[[0, 0], [0.68, 0], [1, 0.3], [1, 0.7], [0.68, 1], [0, 1], [0, 0]]],
  E: [[[1, 0], [0, 0], [0, 1], [1, 1]], [[0, 0.5], [0.82, 0.5]]],
  F: [[[1, 0], [0, 0], [0, 1]], [[0, 0.5], [0.82, 0.5]]],
  G: [[[1, 0], [0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1], [1, 1], [1, 0.55], [0.55, 0.55]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
  I: [[[0.5, 0], [0.5, 1]]],
  J: [[[1, 0], [1, 0.75], [0.75, 1], [0.25, 1], [0, 0.75]]],
  K: [[[0, 0], [0, 1]], [[1, 0], [0, 0.6]], [[0.36, 0.38], [1, 1]]],
  L: [[[0, 0], [0, 1], [1, 1]]],
  M: [[[0, 1], [0, 0], [0.5, 0.5], [1, 0], [1, 1]]],
  N: [[[0, 1], [0, 0], [1, 1], [1, 0]]],
  O: [OCT],
  P: [[[0, 1], [0, 0], [0.74, 0], [1, 0.2], [1, 0.38], [0.74, 0.56], [0, 0.56]]],
  Q: [OCT, [[0.62, 0.72], [1, 1.06]]],
  R: [[[0, 1], [0, 0], [0.74, 0], [1, 0.2], [1, 0.38], [0.74, 0.56], [0, 0.56]], [[0.52, 0.56], [1, 1]]],
  S: [[[1, 0], [0.22, 0], [0, 0.18], [0, 0.34], [0.16, 0.5], [0.84, 0.5], [1, 0.66], [1, 0.82], [0.78, 1], [0, 1]]],
  T: [[[0, 0], [1, 0]], [[0.5, 0], [0.5, 1]]],
  U: [[[0, 0], [0, 0.75], [0.25, 1], [0.75, 1], [1, 0.75], [1, 0]]],
  V: [[[0, 0], [0.5, 1], [1, 0]]],
  W: [[[0, 0], [0.22, 1], [0.5, 0.45], [0.78, 1], [1, 0]]],
  X: [[[0, 0], [1, 1]], [[1, 0], [0, 1]]],
  Y: [[[0, 0], [0.5, 0.5], [1, 0]], [[0.5, 0.5], [0.5, 1]]],
  Z: [[[0, 0], [1, 0], [0, 1], [1, 1]]],
  0: [[[0.3, 0], [0.7, 0], [1, 0.22], [1, 0.78], [0.7, 1], [0.3, 1], [0, 0.78], [0, 0.22], [0.3, 0]]],
  1: [[[0.12, 0.22], [0.55, 0], [0.55, 1]]],
  2: [[[0, 0.2], [0.22, 0], [0.78, 0], [1, 0.2], [1, 0.4], [0, 1], [1, 1]]],
  3: [[[0, 0], [1, 0], [0.44, 0.44], [0.78, 0.44], [1, 0.62], [1, 0.82], [0.78, 1], [0, 1]]],
  4: [[[0.72, 1], [0.72, 0], [0, 0.7], [1, 0.7]]],
  5: [[[1, 0], [0.02, 0], [0, 0.46], [0.78, 0.46], [1, 0.62], [1, 0.82], [0.78, 1], [0, 1]]],
  6: [[[0.9, 0], [0.3, 0], [0, 0.3], [0, 0.8], [0.22, 1], [0.78, 1], [1, 0.8], [1, 0.64], [0.8, 0.46], [0, 0.46]]],
  7: [[[0, 0], [1, 0], [0.42, 1]]],
  8: [[[0.22, 0], [0.78, 0], [0.96, 0.16], [0.96, 0.32], [0.78, 0.47], [0.22, 0.47], [0.04, 0.32], [0.04, 0.16], [0.22, 0]], [[0.22, 0.47], [0.78, 0.47], [1, 0.64], [1, 0.83], [0.78, 1], [0.22, 1], [0, 0.83], [0, 0.64], [0.22, 0.47]]],
  9: [[[0.1, 1], [0.7, 1], [1, 0.7], [1, 0.2], [0.78, 0], [0.22, 0], [0, 0.2], [0, 0.36], [0.2, 0.54], [1, 0.54]]],
  '!': [[[0.5, 0], [0.5, 0.66]], [[0.5, 0.97], [0.5, 1]]],
  '?': [[[0, 0.2], [0.22, 0], [0.78, 0], [1, 0.2], [1, 0.36], [0.5, 0.6], [0.5, 0.7]], [[0.5, 0.97], [0.5, 1]]],
  '.': [[[0.5, 0.97], [0.5, 1]]],
  ',': [[[0.55, 0.92], [0.35, 1.12]]],
  '·': [[[0.5, 0.48], [0.5, 0.52]]],
  ':': [[[0.5, 0.3], [0.5, 0.33]], [[0.5, 0.97], [0.5, 1]]],
  '-': [[[0, 0.55], [1, 0.55]]],
  '(': [[[0.8, -0.05], [0.3, 0.3], [0.3, 0.7], [0.8, 1.05]]],
  ')': [[[0.2, -0.05], [0.7, 0.3], [0.7, 0.7], [0.2, 1.05]]],
  '%': [[[0, 1], [1, 0]], [[0.05, 0.05], [0.25, 0.05], [0.25, 0.25], [0.05, 0.25], [0.05, 0.05]], [[0.75, 0.75], [0.95, 0.75], [0.95, 0.95], [0.75, 0.95], [0.75, 0.75]]],
};
const LW = { I: 0.14, '!': 0.14, '.': 0.14, ',': 0.16, '·': 0.14, ':': 0.14, 1: 0.38, M: 0.72, W: 0.78, '(': 0.28, ')': 0.28, '-': 0.42 };
const LATIN_TOP = 0.12, LATIN_BOT = 0.88;

/* ───── 조합 ───── */
// 상자 [x0,y0,x1,y1] 안에 단위 획을 놓는다 → {pts, w}
function place(strokes, box, w, out) {
  const [x0, y0, x1, y1] = box;
  for (const s of strokes) out.push({ w, pts: s.map(([x, y]) => [x0 + x * (x1 - x0), y0 + y * (y1 - y0)]) });
}
function strokeFor(rows, cols, box) {
  const h = box[3] - box[1], wd = box[2] - box[0];
  let w = S;
  if (rows > 1) w = Math.min(w, h / (rows - 1) / GAP);
  if (cols > 1) w = Math.min(w, wd / (cols - 1) / GAP);
  return Math.max(0.05, w);
}
function consonant(ch, box, out) {
  const pair = PAIR[ch];
  if (pair) {
    const [x0, y0, x1, y1] = box, mid = (x0 + x1) / 2, g = 0.07;
    consonant(pair[0], [x0, y0, mid - g, y1], out);
    consonant(pair[1], [mid + g, y0, x1, y1], out);
    return;
  }
  const d = C[ch];
  if (!d) return;
  if (ch === 'ㅇ') { // 동그라미는 납작해지지 않게 — 폭을 높이의 1.45배까지만
    const [x0, y0, x1, y1] = box, h = y1 - y0, w = x1 - x0, mw = h * 1.45;
    if (w > mw) box = [x0 + (w - mw) / 2, y0, x1 - (w - mw) / 2, y1];
  }
  place(d.s, box, strokeFor(d.rows, d.cols, box), out);
}
function vowelV(ch, box, out) { const d = V[ch]; place(d.s, box, S, out); }
function vowelH(ch, box, out) { place(H[ch], box, ch === 'ㅡ' ? S : strokeFor(1, ch === 'ㅛ' || ch === 'ㅠ' ? 2 : 1, box), out); }

function hangul(code) {
  const i = code - 0xac00;
  const cho = CHO[Math.floor(i / 588)], jung = JUNG[Math.floor((i % 588) / 28)], jong = JONG[i % 28];
  const out = [];
  const hasJ = !!jong;
  const jongBox = [0.13, 0.72, 0.87, 0.97];
  if (V[jung]) {
    const wide = V[jung].n === 2, thin = V[jung].n === 0;
    const colW = wide ? 0.42 : thin ? 0 : 0.28;
    const cx1 = 0.92, cx0 = cx1 - colW;
    const choX1 = thin ? 0.64 : cx0 - (jung === 'ㅓ' || jung === 'ㅕ' || jung === 'ㅔ' || jung === 'ㅖ' ? 0.19 : 0.16);
    const col = thin ? [0.82, 0, 0.82, 1] : [cx0, 0, cx1, 1];
    if (!hasJ) { consonant(cho, [0.08, 0.13, choX1, 0.87], out); vowelV(jung, [col[0], 0.04, col[2], 0.96], out); }
    else { consonant(cho, [0.08, 0.08, choX1, 0.5], out); vowelV(jung, [col[0], 0.03, col[2], 0.62], out); consonant(jong, jongBox, out); }
  } else if (H[jung]) {
    const top = jung === 'ㅜ' || jung === 'ㅠ';
    if (!hasJ) {
      consonant(cho, [0.15, 0.07, 0.85, top ? 0.42 : 0.46], out);
      vowelH(jung, jung === 'ㅡ' ? [0.05, 0.6, 0.95, 0.8] : top ? [0.05, 0.58, 0.95, 0.93] : [0.05, 0.6, 0.95, 0.88], out);
    } else {
      consonant(cho, [0.17, 0.05, 0.83, top ? 0.27 : 0.3], out);
      vowelH(jung, jung === 'ㅡ' ? [0.05, 0.42, 0.95, 0.58] : top ? [0.05, 0.4, 0.95, 0.6] : [0.05, 0.42, 0.95, 0.58], out);
      consonant(jong, jongBox, out);
    }
  } else {
    const [h, v] = MIX[jung];
    const wide = V[v].n === 2, thin = V[v].n === 0;
    const colW = wide ? 0.38 : thin ? 0 : 0.26;
    const cx1 = 0.93, cx0 = cx1 - colW;
    const col = thin ? [0.84, 0.84] : [cx0, cx1];
    const hx1 = (thin ? 0.84 : cx0) - 0.1;
    const top = h === 'ㅜ';
    if (!hasJ) {
      consonant(cho, [0.1, 0.07, hx1 - 0.06, top ? 0.4 : 0.44], out);
      vowelH(h, h === 'ㅡ' ? [0.05, 0.56, hx1, 0.76] : top ? [0.05, 0.56, hx1, 0.9] : [0.05, 0.58, hx1, 0.84], out);
      vowelV(v, [col[0], 0.03, col[1], 0.97], out);
    } else {
      consonant(cho, [0.1, 0.04, hx1 - 0.06, top ? 0.26 : 0.29], out);
      vowelH(h, h === 'ㅡ' ? [0.05, 0.4, hx1, 0.56] : top ? [0.05, 0.38, hx1, 0.6] : [0.05, 0.4, hx1, 0.58], out);
      vowelV(v, [col[0], 0.02, col[1], 0.64], out);
      consonant(jong, jongBox, out);
    }
  }
  return { adv: 1, strokes: out };
}

const glyphCache = new Map();
function glyph(ch) {
  let g = glyphCache.get(ch);
  if (g) return g;
  const code = ch.codePointAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) g = hangul(code);
  else if (ch === ' ') g = { adv: 0.32, strokes: [] };
  else {
    const up = ch.toUpperCase();
    const d = L[up] ?? L['?'];
    const w = LW[up] ?? 0.56;
    const out = [];
    place(d, [0.06, LATIN_TOP, 0.06 + w, LATIN_BOT], S, out);
    g = { adv: w + 0.12 + (LW[up] && w < 0.2 ? 0.02 : 0), strokes: out };
  }
  glyphCache.set(ch, g);
  return g;
}

/** 글자열 → 한 줄 획 목록(em, 왼쪽 위 0,0) + 폭 */
export function layoutText(text) {
  let x = 0;
  const strokes = [];
  for (const ch of [...String(text)]) {
    const g = glyph(ch);
    for (const s of g.strokes) strokes.push({ w: s.w, pts: s.pts.map(([px, py]) => [x + px, py]) });
    x += g.adv + TRACK;
  }
  return { strokes, width: Math.max(0, x - TRACK) };
}

/* ───── 그리기 ───── */
// 색 묶음(토큰). face = 위→아래 금속 명암, side = 두께, shine = 윗모서리·광택
function tone(Cl, name) {
  const t = {
    steel: [Cl.logoFaceHi, Cl.logoFace, Cl.logoFaceLo, Cl.logoSide, Cl.logoSideDark, Cl.logoShine],
    amber: [Cl.logoNumHi, Cl.logoNum, Cl.logoNumLo, Cl.logoNumSide, Cl.logoNumSideDark, Cl.logoNumShine],
    red: [Cl.signRedHi, Cl.signRed, Cl.signRedLo, Cl.signRedSide, Cl.signRedSideDark, Cl.signRedShine],
    teal: [Cl.signTealHi, Cl.signTeal, Cl.signTealLo, Cl.signTealSide, Cl.signTealSideDark, Cl.signTealShine],
    yellow: [Cl.signYellowHi, Cl.signYellow, Cl.signYellowLo, Cl.signYellowSide, Cl.signYellowSideDark, Cl.signYellowShine],
    pink: [Cl.signPinkHi, Cl.signPink, Cl.signPinkLo, Cl.signPinkSide, Cl.signPinkSideDark, Cl.signPinkShine],
  };
  const [hi, face, lo, side, sideDark, shine] = t[name] ?? t.steel;
  return { hi, face, lo, side, sideDark, shine, outline: Cl.logoOutline, seam: Cl.logoSeam };
}

function tracePaths(g, strokes, ox, oy, k, widthMul, pad) {
  // 획 두께가 다른 것끼리 묶어 그린다
  const byW = new Map();
  for (const s of strokes) { const key = s.w.toFixed(3); if (!byW.has(key)) byW.set(key, []); byW.get(key).push(s); }
  for (const [key, list] of byW) {
    g.lineWidth = Number(key) * k * widthMul + pad * 2;
    g.beginPath();
    for (const s of list) {
      s.pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](ox + x * k, oy + y * k));
      if (s.pts.length === 2 && s.pts[0][0] === s.pts[1][0] && Math.abs(s.pts[0][1] - s.pts[1][1]) < 0.05) g.lineTo(ox + s.pts[1][0] * k + 0.01, oy + s.pts[1][1] * k); // 점
    }
    g.stroke();
  }
}

const cache = new Map();
let cacheColors = null;

/**
 * 글씨를 캔버스 한 장으로 만든다(캐시). size = 글자 높이(em, px).
 * opts.style 'plate'(두께·금속, 기본) | 'paint'(바닥에 칠한 페인트: 평면·닳은 자국)
 * opts.tone 'steel'|'amber'|'red'|'teal'|'yellow'|'pink' · opts.color(paint 색) · opts.depth(em 배수, 기본 0.12)
 * 반환 { cv, w, h, ox, oy } — (ox, oy)는 캔버스 안에서 글자 왼쪽 위(em 0,0) 위치
 */
export function letteringCanvas(text, size, opts = {}) {
  const Cl = colors();
  if (cacheColors !== Cl) { cache.clear(); cacheColors = Cl; }
  const style = opts.style ?? 'plate';
  const key = `${style}|${opts.tone ?? ''}|${opts.color ?? ''}|${opts.depth ?? ''}|${Math.round(size * 4)}|${text}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { strokes, width } = layoutText(text);
  const k = size;
  const out = style === 'paint' ? 0 : Math.max(1.5, size * 0.07);
  const dep = style === 'paint' ? 0 : size * (opts.depth ?? 0.12);
  const dx = dep * 0.3, dy = dep;
  const pad = Math.ceil(out + S * k + 2);
  const W = Math.ceil(width * k + pad * 2 + dx), Hh = Math.ceil(k + pad * 2 + dy);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, W); cv.height = Math.max(1, Hh);
  const g = cv.getContext('2d');
  g.lineJoin = 'bevel'; g.lineCap = 'square'; g.miterLimit = 2;
  const ox = pad, oy = pad;
  if (style === 'paint') {
    g.strokeStyle = opts.color ?? Cl.mapLabel;
    tracePaths(g, strokes, ox, oy, k, 1, 0);
    // 닳은 자국: 획 안에서 작은 조각을 지운다(시드 고정 — 글자마다 같은 모양)
    let seed = [...text].reduce((a, ch) => (a * 31 + ch.codePointAt(0)) % 2147483647, 7) || 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.globalCompositeOperation = 'destination-out';
    const n = Math.round(width * 9);
    for (let i = 0; i < n; i++) {
      const x = ox + rnd() * width * k, y = oy + rnd() * k, r = k * (0.02 + rnd() * 0.035);
      g.globalAlpha = 0.35 + rnd() * 0.5;
      g.fillRect(x, y, r * (1 + rnd() * 2.5), r);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const res = { cv, w: W, h: Hh, ox, oy };
    cache.set(key, res);
    return res;
  }
  const T = tone(Cl, opts.tone);
  const steps = Math.max(2, Math.ceil(dep / 1.5));
  // ① 검은 외곽(앞면 + 두께 전체)
  g.strokeStyle = T.outline;
  for (let i = 0; i <= steps; i++) tracePaths(g, strokes, ox + (dx * i) / steps, oy + (dy * i) / steps, k, 1, out);
  // ② 두께 옆면(뒤에서 앞으로, 아래로 갈수록 어둡게)
  for (let i = steps; i >= 1; i--) {
    g.strokeStyle = i > steps * 0.55 ? T.sideDark : T.side;
    tracePaths(g, strokes, ox + (dx * i) / steps, oy + (dy * i) / steps, k, 1, 0);
  }
  // ③ 앞면: 별도 층에 모양을 만들고 금속 명암·윗모서리 빛·이음새를 그 안에만
  const face = document.createElement('canvas');
  face.width = W; face.height = Hh;
  const f = face.getContext('2d');
  f.lineJoin = 'bevel'; f.lineCap = 'square';
  f.strokeStyle = '#000';
  tracePaths(f, strokes, ox, oy, k, 1, 0);
  f.globalCompositeOperation = 'source-in';
  f.fillStyle = T.shine; f.fillRect(0, 0, W, Hh);
  f.globalCompositeOperation = 'source-atop';
  // 금속 면(조금 아래로 비켜 그려 윗모서리에 빛 한 줄이 남게)
  const grad = f.createLinearGradient(0, oy, 0, oy + k);
  grad.addColorStop(0, T.hi); grad.addColorStop(0.5, T.face); grad.addColorStop(1, T.lo);
  f.strokeStyle = grad;
  tracePaths(f, strokes, ox, oy + Math.max(1, k * 0.022), k, 1, 0);
  // 이음새(가로 한 줄) + 아랫부분 살짝 어둡게
  f.fillStyle = T.seam; f.fillRect(0, oy + k * 0.6, W, Math.max(1, k * 0.018));
  f.globalAlpha = 0.18; f.fillRect(0, oy + k * 0.618, W, k);
  // 비스듬한 광택 띠
  f.globalAlpha = 0.5; f.fillStyle = T.shine;
  f.beginPath(); f.moveTo(0, oy + k * 0.2); f.lineTo(W, oy - k * 0.05); f.lineTo(W, oy + k * 0.06); f.lineTo(0, oy + k * 0.31); f.closePath(); f.fill();
  f.globalAlpha = 1;
  g.drawImage(face, 0, 0);
  const res = { cv, w: W, h: Hh, ox, oy };
  if (cache.size > 300) cache.clear();
  cache.set(key, res);
  return res;
}

/** 캔버스에 바로 그린다. (x, y) = 기준점, align 'left'|'center'|'right', baseline 'top'|'middle' */
export function drawLettering(g, text, x, y, size, opts = {}) {
  const r = letteringCanvas(text, size, opts);
  const tw = layoutText(text).width * size;
  const ax = opts.align === 'center' ? tw / 2 : opts.align === 'right' ? tw : 0;
  const ay = opts.baseline === 'middle' ? size / 2 : 0;
  g.drawImage(r.cv, x - ax - r.ox, y - ay - r.oy);
  return tw;
}

/** 글자열 폭(em 배수) */
export const letteringWidth = (text) => layoutText(text).width;

/**
 * DOM 요소의 글자를 그린 글씨로 바꾼다(화면 읽기용 글자는 숨겨서 남김 — aria-label + .sr-only).
 * 글자 높이 = 요소의 font-size(CSS). 부모 폭이 모자라면 줄인다. opts는 letteringCanvas와 같음.
 */
export function setLettering(node, text, opts = {}) {
  node.classList.add('lettered');
  node.setAttribute('aria-label', text);
  const cv = document.createElement('canvas');
  cv.className = 'lettering';
  cv.setAttribute('aria-hidden', 'true');
  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = text;
  node.replaceChildren(cv, sr);
  const fs = parseFloat(getComputedStyle(node).fontSize) || 28;
  const maxW = opts.maxWidth ?? (node.parentElement?.clientWidth || Infinity);
  const em = layoutText(text).width;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let size = fs;
  if ((em + 0.4) * size > maxW) size = Math.max(10, maxW / (em + 0.4));
  const r = letteringCanvas(text, size * dpr, opts);
  cv.width = r.w; cv.height = r.h;
  cv.style.width = `${r.w / dpr}px`; cv.style.height = `${r.h / dpr}px`;
  cv.getContext('2d').drawImage(r.cv, 0, 0);
  return cv;
}

/** 팀 → 글씨 색 */
export const TEAM_TONE = { mafia: 'red', citizen: 'teal', neutral: 'yellow', lovers: 'pink' };
