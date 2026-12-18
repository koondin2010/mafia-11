// 능력 화살표(장의사 추적 · 영매사 유령 위치 · 스토커) — 서버 스냅샷 self.pointers를 내 캐릭터 바로 옆의 큰 화살표로.
// 월드 좌표로 그린다(카메라·DPR 변환은 호출하는 쪽 applyCamera 그대로). 표시 전용(본인 정보만).
// 색은 능력마다(포인터 키): 추적 = --ptr-track, 교령 = --ptr-seance, 스토킹 = --ptr-stalk. 깜빡임 없음 — 앞뒤로 살짝 밀리는 움직임만(reduced-motion이면 정지).
const TILE = 32;
const COLOR_KEY = { track: 'ptrTrack', seance: 'ptrSeance', stalk: 'ptrStalk' };

/**
 * @param {CanvasRenderingContext2D} g  월드 좌표(applyCamera 적용 상태)
 * @param {{k:string,x:number,y:number,kind:'body'|'player'|'ghost'}[]} pointers
 */
export function drawPointers(g, selfX, selfY, pointers, C, time, still = false) {
  if (!pointers?.length) return;
  const cx = selfX, cy = selfY - 6; // 몸통 가운데쯤
  const L = TILE * 0.62; // 화살표 길이
  for (const p of pointers) {
    const dx = p.x - selfX, dy = p.y - selfY;
    if (Math.hypot(dx, dy) < TILE * 1.1) continue; // 거의 닿았으면 화살표 없이
    const a = Math.atan2(dy, dx);
    const bob = still ? 0 : Math.sin(time * 2 * Math.PI * 0.9) * 3;
    const R = TILE * 0.95 + bob; // 캐릭터 몸통(반지름 13) 바로 바깥
    g.save();
    g.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    g.rotate(a);
    g.beginPath();
    g.moveTo(L * 0.62, 0); // 뾰족한 끝
    g.lineTo(-L * 0.38, -L * 0.48);
    g.lineTo(-L * 0.16, 0);
    g.lineTo(-L * 0.38, L * 0.48);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 4;
    g.strokeStyle = C.ptrEdge;
    g.globalAlpha = 0.9;
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = C[COLOR_KEY[p.k]] || C.accent;
    g.fill();
    g.restore();
  }
}
