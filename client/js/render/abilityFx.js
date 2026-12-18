// 능력 사용 연출(본인 화면에만) — 서버가 본인에게 보낸 abilityResult로만 띄운다(정보 누설 없음).
//   lock  스토커 추적: 네 귀퉁이 괄호가 대상에게 조여 듦
//   scan  탐정 조사·장의사 조사: 대상 둘레 원 + 한 바퀴 도는 탐색 선
//   burst 휘슬: 대상 발밑에서 파란 원 두 겹이 퍼짐
//   wave  영매사 교령·장의사 추적: 내 둘레로 파동 한 번
// 월드 좌표(applyCamera 상태). 한 번만 재생, 깜빡임 없음. reduced-motion이면 움직임 없이 옅어지기만.
const TILE = 32;
export const ABILITY_FX_MS = { lock: 650, scan: 750, burst: 700, wave: 950 };

const ease = (t) => 1 - (1 - t) ** 3;

/** @param {{kind:string, color:string}} f  @param {number} t 0~1 */
export function drawAbilityFx(g, f, x, y, t, still) {
  const a = 1 - t;
  const k = still ? 1 : ease(t);
  g.save();
  g.strokeStyle = f.color;
  g.fillStyle = f.color;
  g.lineCap = 'round';
  if (f.kind === 'lock') {
    const cy = y - 6;
    const r = TILE * (1.7 - 0.8 * k), arm = TILE * 0.32;
    g.globalAlpha = Math.min(1, a * 1.6);
    g.lineWidth = 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const px = x + sx * r, py = cy + sy * r;
      g.beginPath();
      g.moveTo(px, py - sy * arm); g.lineTo(px, py); g.lineTo(px - sx * arm, py);
      g.stroke();
    }
  } else if (f.kind === 'scan') {
    const cy = y - 4, r = TILE * 0.85;
    g.globalAlpha = Math.min(1, a * 1.5) * 0.9;
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(x, cy, r, 0, Math.PI * 2); g.stroke();
    if (!still) {
      const ang = -Math.PI / 2 + k * Math.PI * 2;
      g.globalAlpha *= 0.35;
      g.beginPath(); g.moveTo(x, cy); g.arc(x, cy, r, ang - 0.7, ang); g.closePath(); g.fill();
    }
  } else if (f.kind === 'burst') {
    const cy = y + 12;
    for (const lag of [0, 0.22]) {
      const tt = Math.max(0, Math.min(1, (t - lag) / (1 - lag)));
      if (tt <= 0) continue;
      const kk = still ? 1 : ease(tt);
      g.globalAlpha = (1 - tt) * 0.9;
      g.lineWidth = 3;
      g.beginPath(); g.ellipse(x, cy, 14 + kk * 30, 5.5 + kk * 11, 0, 0, Math.PI * 2); g.stroke();
    }
  } else if (f.kind === 'wave') {
    const r = TILE * (0.6 + 2.6 * k);
    g.globalAlpha = a * 0.7;
    g.lineWidth = 3;
    g.beginPath(); g.arc(x, y - 4, r, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = a * 0.12;
    g.fill();
  }
  g.restore();
}
