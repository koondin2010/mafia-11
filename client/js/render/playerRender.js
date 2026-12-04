// 플레이어 그리기 — 캐릭터 모양은 character.js 그대로, 인게임은 좌우 반전 + 걷기 바운스만.
import { colorHex, drawCharacterPose } from './character.js';
import { colors } from './palette.js';

const BODY_R = 13; // 캐릭터 몸통 반지름(월드 px). 충돌 반지름(10)보다 살짝 크게 그린다

/** 카메라 변환이 적용된 ctx에 그린다 */
export function drawPlayer(g, x, y, colorId, facing, moving, walk, name) {
  const C = colors();
  // 바닥 그림자 대신 얇은 발판 타원(평평한 단색)
  g.fillStyle = C.mapPropDark;
  g.beginPath(); g.ellipse(x, y + BODY_R * 0.95, BODY_R * 0.75, BODY_R * 0.25, 0, 0, Math.PI * 2); g.fill();
  drawCharacterPose(g, x, y - 2, BODY_R, colorHex(colorId), facing, moving, walk);
  if (name) {
    g.font = `600 10px ${C.font}`;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
    g.fillStyle = C.text1;
    g.fillText(name, x, y - BODY_R * 1.85);
    g.textAlign = 'start';
  }
}
