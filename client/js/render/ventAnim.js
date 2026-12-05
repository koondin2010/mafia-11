// 벤트 출입 연출 — 뚜껑이 열렸다 닫히고, 캐릭터는 웅크리며 들어가거나 튀어나온다.
// 캐릭터 모양(character.js)은 건드리지 않고 drawPlayer의 squash(발 기준 세로 눌림 + 가로 퍼짐)만 쓴다.
export const VENT_ANIM_MS = 480;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const easeIn = (t) => t * t;
const easeOut = (t) => 1 - (1 - t) ** 2;

/** 진행 t(0~1) → 뚜껑 열림 정도 0~1: 처음 25%에 열리고 마지막 25%에 닫힌다 */
export function lidOpen(t) {
  if (t < 0.25) return easeOut(t / 0.25);
  if (t > 0.75) return 1 - easeIn((t - 0.75) / 0.25);
  return 1;
}

/**
 * 진행 t → { squash(세로 비율), alpha, sink(발 아래로 내려간 px 비율) }
 *  enter: 웅크렸다가(0.15~0.7) 쑥 내려가며 사라짐
 *  exit : 웅크린 채 올라와 살짝 튀었다(1.1) 제자리
 */
export function crouch(kind, t) {
  if (kind === 'enter') {
    const k = clamp01((t - 0.1) / 0.6);
    return { squash: 1 - easeIn(k) * 0.85, alpha: 1 - clamp01((t - 0.55) / 0.2), sink: easeIn(k) * 0.35 };
  }
  const k = clamp01((t - 0.15) / 0.55);
  const over = k < 0.7 ? easeOut(k / 0.7) * 1.12 : 1.12 - (k - 0.7) / 0.3 * 0.12;
  return { squash: 0.15 + over * 0.85 / 1.0, alpha: clamp01(t / 0.2 + 0.2), sink: (1 - easeOut(k)) * 0.3 };
}

/** 벤트(뚜껑 포함). openK 0 = 닫힘(철망), 1 = 활짝 열림(뚜껑이 위로 젖혀져 구멍이 보임) */
export function drawVentLid(g, x, y, ts, C, openK = 0) {
  const w = ts * 0.9, h = ts * 0.62;
  const left = x - w / 2, top = y - h / 2;
  // 구멍(바닥)
  g.fillStyle = C.void;
  g.beginPath();
  if (g.roundRect) g.roundRect(left, top, w, h, 3); else g.rect(left, top, w, h);
  g.fill();
  g.strokeStyle = C.mapVentEdge; g.lineWidth = 1.5; g.stroke();
  // 뚜껑: 위쪽 경첩 기준으로 젖혀진다(세로 길이가 줄었다가 위로 넘어감)
  const k = Math.max(0, Math.min(1, openK));
  const lidH = h * Math.cos(k * Math.PI * 0.62); // 0 → h, 1 → 위로 넘어간 짧은 판
  const lidTop = lidH >= 0 ? top : top + lidH;
  const lh = Math.abs(lidH);
  if (lh < 0.5) return;
  g.fillStyle = C.mapVent;
  g.beginPath();
  if (g.roundRect) g.roundRect(left, lidTop, w, lh, 3); else g.rect(left, lidTop, w, lh);
  g.fill(); g.stroke();
  if (lidH > h * 0.4) { // 철망 줄 (거의 닫혔을 때만)
    g.beginPath();
    for (let i = 1; i <= 3; i++) { const yy = lidTop + (lh * i) / 4; g.moveTo(left + 4, yy); g.lineTo(left + w - 4, yy); }
    g.stroke();
  }
}

/** fx 목록에서 이 벤트 위치의 진행 중인 연출 → 뚜껑 열림 정도 */
export function ventAnimFor(fxList, vx, vy, now) {
  let open = 0;
  for (const f of fxList) {
    if (Math.abs(f.x - vx) > 2 || Math.abs(f.y - vy) > 2) continue;
    const t = (now - f.at) / VENT_ANIM_MS;
    if (t >= 0 && t <= 1) open = Math.max(open, lidOpen(t));
  }
  return open;
}
