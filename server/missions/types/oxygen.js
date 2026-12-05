// oxygen — 산소 생성실 전용: ① 막힌 필터 카트리지를 뽑고 ② 펌프를 눌러 압력계 바늘을 초록 구간에 맞춰 멈춘다.
// params { slots: 6~8, clogged: 2~4, band: [lo, hi] } · 퍼즐 { slots, clogged[idx], band }
// 답 { removed: [idx], pressure: 0~100 } — 뽑은 칸이 막힌 칸과 정확히 같고, 압력이 구간 안.
import { MISSION } from '../../../shared/constants.js';

export default {
  id: 'oxygen',
  generate(params, rand) {
    const idx = Array.from({ length: params.slots }, (_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = rand(i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const clogged = idx.slice(0, params.clogged).sort((a, b) => a - b);
    return { publicPuzzle: { slots: params.slots, clogged, band: params.band }, secret: { clogged, band: params.band } };
  },
  minMs(params) {
    return MISSION.MIN_MS.oxygenBase + MISSION.MIN_MS.oxygenPer * params.clogged;
  },
  check(secret, answer) {
    const r = answer?.removed, p = answer?.pressure;
    if (!Array.isArray(r) || r.length !== secret.clogged.length) return false;
    const set = new Set(r);
    if (set.size !== r.length || !secret.clogged.every((i) => set.has(i))) return false;
    return typeof p === 'number' && p >= secret.band[0] && p <= secret.band[1];
  },
  verify(secret, answer, elapsedMs, params) {
    return this.check(secret, answer) && elapsedMs >= this.minMs(params);
  },
};
