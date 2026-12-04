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

/** 시체: 쓰러진 자세. 이름·직업 없이 색만 (서버도 색만 보낸다) */
export function drawBody(g, x, y, colorId) {
  drawCharacterPose(g, x, y - 4, BODY_R, colorHex(colorId), 1, false, 0, 'dead');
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
