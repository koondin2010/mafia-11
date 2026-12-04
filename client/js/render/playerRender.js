// 플레이어 그리기 — 캐릭터 모양은 character.js 그대로, 인게임은 좌우 반전 + 걷기 모션 + 포즈(alive/ghost/dead).
import { colorHex, drawCharacterPose, GHOST_ALPHA } from './character.js';
import { colors } from './palette.js';

export const BODY_R = 13; // 캐릭터 몸통 반지름(월드 px). 충돌 반지름(10)보다 살짝 크게 그린다

/**
 * 카메라 변환이 적용된 ctx에 그린다.
 * @param {{pose?:'alive'|'ghost', time?:number, nameColor?:string}} opts
 */
export function drawPlayer(g, x, y, colorId, facing, moving, walk, name, opts = {}) {
  const C = colors();
  const pose = opts.pose ?? 'alive';
  if (pose === 'alive') {
    // 바닥 그림자 대신 얇은 발판 타원(평평한 단색)
    g.fillStyle = C.mapPropDark;
    g.beginPath(); g.ellipse(x, y + BODY_R * 0.95, BODY_R * 0.75, BODY_R * 0.25, 0, 0, Math.PI * 2); g.fill();
  }
  drawCharacterPose(g, x, y - 7, BODY_R, colorHex(colorId), facing, moving, walk, pose, opts.time ?? 0);
  if (name) {
    g.save();
    if (pose === 'ghost') g.globalAlpha *= GHOST_ALPHA + 0.15;
    g.font = `600 10px ${C.font}`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.fillStyle = opts.nameColor ?? C.text1;
    g.fillText(name, x, y - BODY_R * 2.25);
    g.restore();
  }
}

const seeded = (id, i) => {
  let h = 2166136261;
  for (const ch of `${id}:${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
};

/** 시체 밑 초록 얼룩 (시체 id로 모양 고정) */
function drawStain(g, x, y, id, C) {
  g.fillStyle = C.splatDark;
  g.globalAlpha = 0.75;
  g.beginPath(); g.ellipse(x, y + 4, BODY_R * 1.45, BODY_R * 0.62, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.splat;
  for (let i = 0; i < 5; i++) {
    const a = seeded(id, i) * Math.PI * 2, d = BODY_R * (1.2 + seeded(id, i + 9) * 0.9);
    g.beginPath(); g.arc(x + Math.cos(a) * d, y + 4 + Math.sin(a) * d * 0.45, 1.5 + seeded(id, i + 20) * 2.5, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

/** 시체: 쓰러진 자세 + 눈 감음 + 초록 얼룩. 이름·직업 없이 색만 (서버도 색만 보낸다) */
export function drawBody(g, x, y, colorId, id = '') {
  drawStain(g, x, y, id, colors());
  drawCharacterPose(g, x, y - 4, BODY_R, colorHex(colorId), 1, false, 0, 'dead');
}

export const SPLAT_MS = 650;

/** 킬 순간의 초록 튀김: 방울이 사방으로 튀었다가 떨어지며 사라진다 (0.65초) */
export function drawSplat(g, s, now) {
  const C = colors();
  const k = Math.min(1, (now - s.at) / SPLAT_MS);
  const ease = 1 - (1 - k) ** 3;
  g.save();
  g.globalAlpha = 1 - k * k;
  for (let i = 0; i < 14; i++) {
    const a = seeded(s.id, i) * Math.PI * 2;
    const dist = BODY_R * (1.2 + seeded(s.id, i + 30) * 2.6) * ease;
    const fall = BODY_R * 1.2 * k * k; // 살짝 아래로 떨어짐
    const r = (2 + seeded(s.id, i + 60) * 3.5) * (1 - k * 0.5);
    g.fillStyle = i % 3 ? C.splat : C.splatDark;
    g.beginPath(); g.arc(s.x + Math.cos(a) * dist, s.y - 6 + Math.sin(a) * dist * 0.7 + fall, r, 0, Math.PI * 2); g.fill();
  }
  // 중심 터짐
  g.fillStyle = C.splat;
  g.globalAlpha = Math.max(0, 0.8 - k * 1.6);
  g.beginPath(); g.arc(s.x, s.y - 6, BODY_R * (0.6 + ease * 0.9), 0, Math.PI * 2); g.fill();
  g.restore();
}

/** 킬 대상 하이라이트: 발밑의 --mafia 링 */
export function drawTargetRing(g, x, y, time) {
  const C = colors();
  const pulse = 1 + Math.sin(time * 6) * 0.06;
  g.save();
  g.strokeStyle = C.mafia;
  g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, y + BODY_R * 0.95, BODY_R * 1.25 * pulse, BODY_R * 0.48 * pulse, 0, 0, Math.PI * 2); g.stroke();
  g.restore();
}
