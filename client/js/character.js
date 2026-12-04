// 오리지널 캐릭터 도형: 둥근 물방울 몸통 + 큰 외눈 + 안테나.
// 에셋 파일 없이 Canvas로만 그린다.
import { COLORS } from '/shared/constants.js';

export function colorHex(colorId) {
  return COLORS.find((c) => c.id === colorId)?.hex ?? '#999999';
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v + amt)));
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

/** size px 정사각형 캔버스를 만들어 캐릭터를 그린다. */
export function characterCanvas(colorId, size = 40) {
  const dpr = window.devicePixelRatio || 1;
  const cv = document.createElement('canvas');
  cv.width = size * dpr;
  cv.height = size * dpr;
  cv.style.width = `${size}px`;
  cv.style.height = `${size}px`;
  const g = cv.getContext('2d');
  g.scale(dpr, dpr);
  drawCharacter(g, size / 2, size / 2 + size * 0.06, size * 0.36, colorHex(colorId));
  return cv;
}

/** (cx, cy) 중심, r 반지름 기준으로 그린다. 2단계 맵 렌더링에서도 재사용. */
export function drawCharacter(g, cx, cy, r, hex) {
  // 안테나
  g.strokeStyle = shade(hex, -60);
  g.lineWidth = Math.max(1, r * 0.12);
  g.beginPath();
  g.moveTo(cx + r * 0.2, cy - r * 0.85);
  g.quadraticCurveTo(cx + r * 0.45, cy - r * 1.25, cx + r * 0.25, cy - r * 1.35);
  g.stroke();
  g.fillStyle = '#ffd84d';
  g.beginPath();
  g.arc(cx + r * 0.25, cy - r * 1.35, r * 0.16, 0, Math.PI * 2);
  g.fill();

  // 물방울 몸통 (아래가 넓은 형태)
  const grad = g.createLinearGradient(cx, cy - r, cx, cy + r);
  grad.addColorStop(0, shade(hex, 30));
  grad.addColorStop(1, shade(hex, -35));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.bezierCurveTo(cx + r * 0.75, cy - r, cx + r * 1.05, cy + r * 0.2, cx + r * 0.85, cy + r * 0.8);
  g.quadraticCurveTo(cx, cy + r * 1.1, cx - r * 0.85, cy + r * 0.8);
  g.bezierCurveTo(cx - r * 1.05, cy + r * 0.2, cx - r * 0.75, cy - r, cx, cy - r);
  g.fill();
  g.strokeStyle = shade(hex, -80);
  g.lineWidth = Math.max(1, r * 0.08);
  g.stroke();

  // 외눈
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(cx, cy - r * 0.05, r * 0.38, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#141a33';
  g.beginPath();
  g.arc(cx + r * 0.08, cy - r * 0.02, r * 0.18, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(cx + r * 0.14, cy - r * 0.1, r * 0.06, 0, Math.PI * 2);
  g.fill();
}
