// 소품 모양 판정(11.5) — 둥근 소품은 둥글게, 얇은 소품은 얇게 막는다.
// 칸 그리드에는 그대로 소품 칸('4')이지만, 여기 있는 종류는 칸 전체 대신 발자국 안의 볼록 다각형으로만 막는다.
// 서버 판정·클라 예측·그림(받침판)·봇이 같은 표를 쓴다. 그림과 크게 어긋나는 것만 넣는다 — 나머지는 칸 그대로.
// 값: 발자국(w×h 타일) 비율 [중심 x, 중심 y, 반지름 x, 반지름 y] — 타원.

export const PROP_SHAPES = Object.freeze({
  pond: [0.5, 0.5, 0.48, 0.45], // 온실 연못: 돌 테두리 타원
  reeds: [0.5, 0.56, 0.3, 0.42], // 연못가 갈대: 가는 줄기 다발
  mushroom: [0.5, 0.52, 0.42, 0.4], // 외계 버섯: 둥근 갓
  orepile: [0.5, 0.58, 0.45, 0.36], // 광석 더미
  goldpile: [0.5, 0.56, 0.44, 0.38], // 금화 더미
  pylon: [0.5, 0.62, 0.32, 0.3], // 케이블 지주
  barrel: [0.5, 0.5, 0.38, 0.4], // 드럼통
  tank: [0.5, 0.5, 0.46, 0.46], // 유리 탱크
  watertank: [0.5, 0.5, 0.46, 0.46], // 물탱크
  vat: [0.5, 0.5, 0.46, 0.46], // 배양 통
  coil: [0.5, 0.5, 0.46, 0.46], // 플라즈마 코일
  pillar: [0.5, 0.5, 0.45, 0.45], // 사암 기둥
  well: [0.5, 0.5, 0.46, 0.46], // 우물
  emergencyTable: [0.5, 0.53, 0.45, 0.43], // 긴급 회의 원탁
});

const SIDES = 24;

/** 소품 p({kind,x,y,w,h}, 타일 단위)의 막는 다각형(타일 단위 [[x,y],…], 볼록) — 표에 없으면 null(칸 전체) */
export function propPoly(p) {
  const s = PROP_SHAPES[p.kind];
  if (!s || !p.solid) return null;
  const cx = p.x + s[0] * p.w, cy = p.y + s[1] * p.h, rx = s[2] * p.w, ry = s[3] * p.h;
  const out = [];
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

/** 같은 모양의 타원 값(타일 단위) — 그림(받침판)용 */
export function propEllipse(p) {
  const s = PROP_SHAPES[p.kind];
  if (!s || !p.solid) return null;
  return { cx: p.x + s[0] * p.w, cy: p.y + s[1] * p.h, rx: s[2] * p.w, ry: s[3] * p.h };
}
