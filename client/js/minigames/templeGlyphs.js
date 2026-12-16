// 고대 사원 문양 8종(석판 해독·돌 다이얼·압력판 공용) — 글꼴 없이 선으로 새긴다.
//   0 태양 · 1 눈 · 2 물결 · 3 뱀 · 4 새 · 5 소용돌이 · 6 별 · 7 열쇠
//   색은 부르는 쪽이 토큰 색을 넘긴다. carved = 새긴 홈처럼 어두운 그림자 한 겹을 먼저 깐다.
export const GLYPH_NAMES = ['태양', '눈', '물결', '뱀', '새', '소용돌이', '별', '열쇠'];

function path(ctx, id, s) {
  const k = s / 2; // 반지름 단위
  ctx.beginPath();
  switch (id) {
    case 0: { // 태양: 원 + 짧은 빛살 8개
      ctx.arc(0, 0, k * 0.42, 0, Math.PI * 2);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * k * 0.62, Math.sin(a) * k * 0.62);
        ctx.lineTo(Math.cos(a) * k * 0.9, Math.sin(a) * k * 0.9);
      }
      break;
    }
    case 1: // 눈: 아몬드 + 눈동자 + 아래 눈물 선
      ctx.moveTo(-k * 0.88, 0);
      ctx.quadraticCurveTo(0, -k * 0.8, k * 0.88, 0);
      ctx.quadraticCurveTo(0, k * 0.8, -k * 0.88, 0);
      ctx.moveTo(k * 0.24, 0); ctx.arc(0, 0, k * 0.24, 0, Math.PI * 2);
      ctx.moveTo(-k * 0.1, k * 0.38); ctx.lineTo(-k * 0.22, k * 0.86);
      break;
    case 2: // 물결 세 줄
      for (let r = -1; r <= 1; r++) {
        const y = r * k * 0.5;
        ctx.moveTo(-k * 0.85, y);
        for (let i = 1; i <= 4; i++) ctx.quadraticCurveTo(-k * 0.85 + (i - 0.5) * k * 0.425, y + (i % 2 ? -1 : 1) * k * 0.28, -k * 0.85 + i * k * 0.425, y);
      }
      break;
    case 3: // 뱀: S자 몸통 + 머리
      ctx.moveTo(-k * 0.5, k * 0.85);
      ctx.bezierCurveTo(k * 0.9, k * 0.6, -k * 0.9, -k * 0.2, k * 0.3, -k * 0.55);
      ctx.moveTo(k * 0.3 + k * 0.22, -k * 0.62); ctx.arc(k * 0.3, -k * 0.62, k * 0.22, 0, Math.PI * 2);
      break;
    case 4: // 새: 옆모습 — 몸·부리·날개
      ctx.moveTo(-k * 0.8, k * 0.3);
      ctx.quadraticCurveTo(-k * 0.1, k * 0.7, k * 0.45, -k * 0.05);
      ctx.lineTo(k * 0.9, -k * 0.18); ctx.lineTo(k * 0.45, -k * 0.35);
      ctx.quadraticCurveTo(k * 0.1, -k * 0.75, -k * 0.2, -k * 0.1);
      ctx.moveTo(-k * 0.2, -k * 0.1); ctx.lineTo(-k * 0.65, -k * 0.7);
      ctx.moveTo(-k * 0.3, k * 0.55); ctx.lineTo(-k * 0.35, k * 0.88);
      ctx.moveTo(k * 0.05, k * 0.5); ctx.lineTo(k * 0.05, k * 0.88);
      break;
    case 5: { // 소용돌이
      let first = true;
      for (let t = 0; t <= Math.PI * 4.2; t += 0.15) {
        const r = k * 0.08 + (t / (Math.PI * 4.2)) * k * 0.8;
        const x = Math.cos(t) * r, y = Math.sin(t) * r;
        if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
      }
      break;
    }
    case 6: // 별: 네 갈래 + 가운데 점
      ctx.moveTo(0, -k * 0.9); ctx.lineTo(k * 0.2, -k * 0.2); ctx.lineTo(k * 0.9, 0); ctx.lineTo(k * 0.2, k * 0.2);
      ctx.lineTo(0, k * 0.9); ctx.lineTo(-k * 0.2, k * 0.2); ctx.lineTo(-k * 0.9, 0); ctx.lineTo(-k * 0.2, -k * 0.2); ctx.closePath();
      break;
    default: // 7 열쇠: 고리 + 대 + 이빨
      ctx.moveTo(k * 0.28, -k * 0.5); ctx.arc(0, -k * 0.5, k * 0.28, 0, Math.PI * 2);
      ctx.moveTo(0, -k * 0.22); ctx.lineTo(0, k * 0.88);
      ctx.moveTo(0, k * 0.5); ctx.lineTo(k * 0.35, k * 0.5);
      ctx.moveTo(0, k * 0.75); ctx.lineTo(k * 0.25, k * 0.75);
  }
}

/** 문양 하나를 (cx, cy)에 크기 s로. carvedColor가 있으면 1px 아래에 홈 그림자를 먼저 */
export function drawGlyph(ctx, id, cx, cy, s, color, { carvedColor = null, width = null } = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = width ?? Math.max(1.6, s * 0.075);
  if (carvedColor) {
    ctx.translate(cx, cy + 1.2);
    path(ctx, id, s);
    ctx.strokeStyle = carvedColor; ctx.stroke();
    ctx.translate(0, -1.2);
  } else ctx.translate(cx, cy);
  path(ctx, id, s);
  ctx.strokeStyle = color; ctx.stroke();
  ctx.restore();
}

/** 사암 판 하나(윗면 밝게 → 아래 어둡게 + 아래 두께) — 버튼·돌판·석판 공용 */
export function stoneSlab(ctx, x, y, w, h, c, { lift = 0, lit = false, depth = 4 } = {}) {
  const r = 6;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y + depth, w, h, r) : ctx.rect(x, y + depth, w, h);
  ctx.fillStyle = c.mgStoneDark; ctx.fill();
  const top = y + lift;
  const g = ctx.createLinearGradient(0, top, 0, top + h);
  g.addColorStop(0, lit ? c.mgGold : c.mgStoneLight);
  g.addColorStop(1, lit ? c.mgGoldDark : c.mgStone);
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, top, w, h, r) : ctx.rect(x, top, w, h);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = c.mgStoneDark; ctx.lineWidth = 1; ctx.stroke();
}
