// 바늘 맞추기(calibrate) 미니게임의 바늘 위치 — 서버 판정과 클라 그림이 같은 식을 쓴다.
/** t(ms) 시각의 바늘 위치 0~100 (삼각파로 왕복) */
export function needleAt(t, periodMs, phase) {
  const p = (((t / periodMs + phase) % 1) + 1) % 1;
  return p < 0.5 ? p * 200 : (1 - p) * 200;
}
