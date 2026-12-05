// 플레이어 색: 한 방에서 겹치지 않고(서버 검증), 팔레트끼리도 눈으로 구분된다(색 차이 ΔE).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLORS } from '../shared/constants.js';

/** sRGB hex → CIE Lab */
function lab(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const [r, g, b] = [lin(n >> 16), lin((n >> 8) & 255), lin(n & 255)];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

test('팔레트: 15색, id 중복 없음, 모든 쌍의 색 차이 ΔE ≥ 20', () => {
  assert.equal(COLORS.length, 15);
  assert.equal(new Set(COLORS.map((c) => c.id)).size, COLORS.length);
  for (let i = 0; i < COLORS.length; i++) {
    for (let j = i + 1; j < COLORS.length; j++) {
      const [a, b] = [lab(COLORS[i].hex), lab(COLORS[j].hex)];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      assert.ok(d >= 20, `${COLORS[i].name}·${COLORS[j].name} 너무 비슷함 (ΔE ${d.toFixed(1)})`);
    }
  }
});
