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
  // 벤트 출입: 발 기준으로 세로를 누르고 가로를 살짝 퍼뜨린다(모양은 그대로, 변환만)
  const sq = opts.squash ?? 1;
  if (sq !== 1 || opts.sink) {
    const foot = y + BODY_R * 0.95;
    g.save();
    g.translate(x, foot + (opts.sink ?? 0) * BODY_R * 2);
    g.scale(1 + (1 - Math.min(1, sq)) * 0.3, sq);
    g.translate(-x, -foot);
    drawPlayer(g, x, y, colorId, facing, false, 0, sq > 0.9 ? name : null, { ...opts, squash: 1, sink: 0 });
    g.restore();
    return;
  }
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

/**
 * 폭탄에 탄 시체: 바닥 그을음(방사형 자국) + 까맣게 탄 쓰러진 자세 + 꺼져 가는 불씨 몇 점(천천히, 1Hz 이하).
 * 모양은 character.js 그대로 — 색만 --burnt. 신고할 수 없다(서버가 막는다).
 */
export function drawBurntBody(g, x, y, id = '', time = 0, still = false) {
  const C = colors();
  g.save();
  g.fillStyle = C.burnt;
  g.globalAlpha = 0.55;
  g.beginPath(); g.ellipse(x, y + 4, BODY_R * 1.9, BODY_R * 0.85, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 0.7;
  g.strokeStyle = C.burnt;
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + seeded(id, i) * 0.6, r0 = BODY_R * 1.3, r1 = BODY_R * (1.9 + seeded(id, i + 7) * 0.9);
    g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + 4 + Math.sin(a) * r0 * 0.45); g.lineTo(x + Math.cos(a) * r1, y + 4 + Math.sin(a) * r1 * 0.45); g.stroke();
  }
  g.restore();
  drawCharacterPose(g, x, y - 4, BODY_R, C.burnt, 1, false, 0, 'dead');
  // 그을린 윗면 반점(조금 밝은 재)
  g.save();
  g.fillStyle = C.burntHi;
  for (let i = 0; i < 4; i++) {
    g.beginPath(); g.arc(x - BODY_R * 0.8 + seeded(id, i + 30) * BODY_R * 1.6, y - 2 + seeded(id, i + 40) * 6, 1.2 + seeded(id, i + 50) * 1.4, 0, Math.PI * 2); g.fill();
  }
  // 불씨: 아주 느리게 밝아졌다 어두워짐(주기 2초 이상)
  g.fillStyle = C.ember;
  for (let i = 0; i < 3; i++) {
    g.globalAlpha = still ? 0.6 : 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2.2 + i * 2.1));
    g.beginPath(); g.arc(x - BODY_R + seeded(id, i + 60) * BODY_R * 2, y + 2 + seeded(id, i + 70) * 6, 1.3, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

export const BOOM_MS = 900;

/** 폭발: 번쩍(작게, 한 번) → 퍼지는 충격 고리 + 사방으로 튀는 파편 + 남는 연기. bigFlash=false면 섬광 생략 */
export function drawBoom(g, f, now, { particles = true, bigFlash = true } = {}) {
  const C = colors();
  const k = Math.min(1, (now - f.at) / BOOM_MS);
  if (k >= 1 || f.x === undefined) return;
  const ease = 1 - (1 - k) ** 3;
  g.save();
  if (bigFlash && k < 0.25) {
    g.globalAlpha = (1 - k / 0.25) * 0.85;
    g.fillStyle = C.bombFuse;
    g.beginPath(); g.arc(f.x, f.y - 6, BODY_R * (1 + ease * 2.2), 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = (1 - k) * 0.9;
  g.strokeStyle = C.ember;
  g.lineWidth = 3 * (1 - k) + 1;
  g.beginPath(); g.ellipse(f.x, f.y + 2, BODY_R * (1 + ease * 4.5), BODY_R * (0.5 + ease * 2), 0, 0, Math.PI * 2); g.stroke();
  for (let i = 0; particles && i < 12; i++) {
    const a = seeded(f.id, i) * Math.PI * 2, d = BODY_R * (1 + seeded(f.id, i + 20) * 3.8) * ease;
    g.fillStyle = i % 2 ? C.burnt : C.ember;
    g.beginPath(); g.arc(f.x + Math.cos(a) * d, f.y - 6 + Math.sin(a) * d * 0.6 + BODY_R * k * k, 2 + seeded(f.id, i + 40) * 2.5, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = (1 - k) * 0.5;
  g.fillStyle = C.burntHi;
  for (let i = 0; i < 4; i++) {
    g.beginPath(); g.arc(f.x - 10 + i * 7, f.y - 10 - ease * 20 - i * 3, 5 + ease * 7, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/** 폭탄 표시(머리 위 작은 폭탄 + 심지 불꽃) — 심은 사람·유령에게 다른 사람 머리 위, 든 사람 본인 머리 위 */
export function drawBombTag(g, x, y, time, still = false) {
  const C = colors();
  const cy = y - BODY_R * 3.75;
  g.save();
  g.fillStyle = C.bomb;
  g.strokeStyle = C.bombFuse;
  g.lineWidth = 1.2;
  g.beginPath(); g.arc(x, cy, 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = C.text2;
  g.beginPath(); g.moveTo(x + 3.5, cy - 4); g.quadraticCurveTo(x + 6, cy - 8, x + 8.5, cy - 7.5); g.stroke();
  g.fillStyle = C.bombFuse;
  g.globalAlpha = still ? 1 : 0.65 + 0.35 * Math.sin(time * 5);
  g.beginPath(); g.arc(x + 8.5, cy - 7.5, 2, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** 폭탄을 받았을 때 화면에 뜨는 큰 폭탄 그림(r = 몸통 반지름) — 둥근 몸통·반사·쇠 마개·휜 심지·불꽃 */
export function drawBombArt(g, cx, cy, r, time, still = false) {
  const C = colors();
  g.save();
  // 바닥 그림자
  g.fillStyle = C.bomb; g.globalAlpha = 0.35;
  g.beginPath(); g.ellipse(cx, cy + r * 1.02, r * 0.78, r * 0.16, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  // 몸통 + 윗면 반사(같은 색 계열 두 겹)
  g.fillStyle = C.bomb;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.bombHi; g.globalAlpha = 0.55;
  g.beginPath(); g.ellipse(cx - r * 0.34, cy - r * 0.38, r * 0.36, r * 0.22, -0.6, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 0.9;
  g.beginPath(); g.ellipse(cx - r * 0.44, cy - r * 0.46, r * 0.11, r * 0.07, -0.6, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  // 쇠 마개(오른쪽 위로 기울어짐)
  const a = -Math.PI / 4;
  const mx = cx + Math.cos(a) * r * 0.9, my = cy + Math.sin(a) * r * 0.9;
  g.save(); g.translate(mx, my); g.rotate(a + Math.PI / 2);
  g.fillStyle = C.bombCap;
  g.fillRect(-r * 0.22, -r * 0.2, r * 0.44, r * 0.26);
  g.fillStyle = C.bombHi; g.fillRect(-r * 0.22, -r * 0.2, r * 0.44, r * 0.06);
  g.restore();
  // 심지(휘어진 줄)
  const tipX = mx + r * 0.5, tipY = my - r * 0.62;
  g.strokeStyle = C.bombRope; g.lineWidth = Math.max(2, r * 0.09); g.lineCap = 'round';
  g.beginPath(); g.moveTo(mx + r * 0.08, my - r * 0.08);
  g.quadraticCurveTo(mx + r * 0.05, my - r * 0.55, tipX, tipY); g.stroke();
  // 불꽃: 바깥 주황 → 안 노랑, 작은 불티 4개
  const flick = still ? 1 : 0.85 + 0.15 * Math.sin(time * 9);
  g.fillStyle = C.ember;
  g.beginPath(); g.arc(tipX, tipY, r * 0.2 * flick, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.bombFuse;
  g.beginPath(); g.arc(tipX, tipY, r * 0.11 * flick, 0, Math.PI * 2); g.fill();
  for (let i = 0; i < 4; i++) {
    const t = still ? 0.5 : (time * 1.6 + i / 4) % 1;
    const ang = -Math.PI / 2 + (i - 1.5) * 0.55;
    const d = r * (0.22 + t * 0.4);
    g.globalAlpha = 1 - t;
    g.beginPath(); g.arc(tipX + Math.cos(ang) * d, tipY + Math.sin(ang) * d, r * 0.035, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

export const SPLAT_MS = 650;

/** 킬 순간의 초록 튀김: 방울이 사방으로 튀었다가 떨어지며 사라진다 (0.65초). particles=false(저사양)면 가운데 단일 페이드만 */
export function drawSplat(g, s, now, particles = true) {
  const C = colors();
  const k = Math.min(1, (now - s.at) / SPLAT_MS);
  const ease = 1 - (1 - k) ** 3;
  g.save();
  g.globalAlpha = 1 - k * k;
  for (let i = 0; particles && i < 14; i++) {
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

/* ───── 역병 · 총격 연출 ───── */

/** 역병 발병자: 발밑 초록 얼룩 + 몸 주위로 피어오르는 초록 방울 (모두에게 보인다) */
export function drawInfectAura(g, x, y, time, seed = 0, particles = true) {
  const C = colors();
  g.save();
  g.globalAlpha = 0.28 + Math.sin(time * 3 + seed) * 0.08; // 느린 숨쉬기(약 0.5회/초) — 점멸 아님
  g.fillStyle = C.infect;
  g.beginPath(); g.ellipse(x, y + BODY_R * 0.95, BODY_R * 1.35, BODY_R * 0.55, 0, 0, Math.PI * 2); g.fill();
  for (let i = 0; particles && i < 6; i++) {
    const ph = (time * 0.7 + i / 6 + seed * 0.13) % 1; // 0→1 위로 올라가며 사라짐
    const ang = i * 2.1 + seed;
    const px = x + Math.cos(ang) * BODY_R * 0.9 + Math.sin(time * 2 + i) * 2;
    const py = y + BODY_R * 0.6 - ph * BODY_R * 2.6;
    g.globalAlpha = (1 - ph) * 0.75;
    g.fillStyle = i % 2 ? C.infect : C.splatDark;
    g.beginPath(); g.arc(px, py, 1.6 + (1 - ph) * 2.2, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

/** 감염된 시체 표식 (감염시킨 팀에게만 서버가 infected를 보낸다): 초록 점선 고리 + 위로 떠오르는 방울 */
export function drawBodyInfectMark(g, x, y, time) {
  const C = colors();
  g.save();
  g.strokeStyle = C.infect;
  g.lineWidth = 2;
  g.setLineDash([4, 4]);
  g.lineDashOffset = -time * 12;
  g.globalAlpha = 0.85;
  g.beginPath(); g.ellipse(x, y + 4, BODY_R * 1.6, BODY_R * 0.75, 0, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  for (let i = 0; i < 3; i++) {
    const ph = (time * 0.6 + i / 3) % 1;
    g.globalAlpha = (1 - ph) * 0.8;
    g.fillStyle = C.infect;
    g.beginPath(); g.arc(x - 8 + i * 8, y - 6 - ph * 18, 2 + (1 - ph) * 1.5, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

export const SHOT_MS = 320;

/** 총격: 총구 섬광 + 탄도선(빠르게 사라짐) + 맞은 자리 작은 파편 */
export function drawShot(g, s, now, bigFlash = true) {
  const C = colors();
  const k = Math.min(1, (now - s.at) / SHOT_MS);
  if (k >= 1 || s.x1 === undefined) return;
  const fade = 1 - k;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = C.shot;
  g.globalAlpha = fade;
  g.lineWidth = 3 * fade + 0.5;
  g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
  // 총구 섬광 (앞쪽 70ms만 크게)
  const flash = Math.max(0, 1 - (now - s.at) / 90);
  if (flash > 0 && bigFlash) {
    const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    g.globalAlpha = flash;
    g.fillStyle = C.shot;
    g.beginPath();
    g.moveTo(s.x1 + Math.cos(ang) * 30, s.y1 + Math.sin(ang) * 30);
    g.lineTo(s.x1 + Math.cos(ang + 1.2) * 10, s.y1 + Math.sin(ang + 1.2) * 10);
    g.lineTo(s.x1 + Math.cos(ang - 1.2) * 10, s.y1 + Math.sin(ang - 1.2) * 10);
    g.closePath(); g.fill();
    g.beginPath(); g.arc(s.x1, s.y1, 9 * flash + 3, 0, Math.PI * 2); g.fill();
  }
  // 맞은 자리 파편
  g.globalAlpha = fade;
  if (!bigFlash) { g.restore(); return; }
  g.fillStyle = C.shot;
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + s.id;
    const r = 4 + k * 16;
    g.beginPath(); g.arc(s.x2 + Math.cos(a) * r, s.y2 + Math.sin(a) * r, 1.6 * fade + 0.4, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}
