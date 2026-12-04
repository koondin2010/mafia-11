// 우주선 맵 레이아웃 — 사람이 직접 고치는 순수 데이터. (단위: 타일, 1타일 = 32px)
//
//          선미(좌) ─────────────────────────────▶ 선수(우)
//   위 :  반응로      전력실       승무원 식당    의무실      관측 라운지
//   중 :  엔진룸      보안실       [중앙 허브]    통신실      함교
//   아래:  연료 저장고  산소 생성실   화물칸        무기고      에어록
//
// 수정 방법
//  - rooms[].rect: 방 바닥 직사각형 {x, y, w, h}. cut = 모서리 깎기(타일 수)
//  - rooms[].pillars: 방 안 기둥(벽) — 방 기준 상대 좌표 [x, y, w, h]
//  - rooms[].props: 소품 — 방 기준 상대 좌표. solid: true면 통과 불가(시야는 통과)
//  - rooms[].missionSpots: 미션 지점(방 기준 상대 타일). theme.js에서 이 방에 속한 미션이 순서대로 배치된다
//  - corridors: 복도 직사각형(절대 좌표). 방과 겹치게 그어 연결한다. 폭은 최소 3
//  - 고친 뒤 `npm run validate-map` 으로 검증 (도달 가능성, 벽 위 오브젝트, 통로 폭 등)

export default {
  id: 'ship',
  name: '우주선',
  width: 120,
  height: 80,
  hubRoomId: 'hub',
  emergency: { x: 60, y: 40 }, // 긴급 버튼(원형 테이블 중심). 맵 정중앙
  emergencyTable: [58, 38, 4, 4], // 테이블 충돌 영역 [x, y, w, h]

  rooms: [
    /* ── 위 ── */
    {
      id: 'reactor', rect: { x: 3, y: 4, w: 18, h: 18 }, cut: 3, tint: '#6E5A3C',
      pillars: [],
      props: [
        { kind: 'reactor', x: 7, y: 6, w: 4, h: 4, solid: true },
        { kind: 'console', x: 4, y: 1, w: 3, h: 1, solid: true },
        { kind: 'console', x: 11, y: 1, w: 3, h: 1, solid: true },
        { kind: 'pipe', x: 2, y: 13, w: 14, h: 1 },
        { kind: 'pipe', x: 9, y: 10, w: 1, h: 3 },
      ],
      missionSpots: [[4, 15], [13, 15]],
    },
    {
      id: 'power', rect: { x: 27, y: 5, w: 18, h: 16 }, cut: 2, tint: '#5E6B3C',
      props: [
        { kind: 'locker', x: 2, y: 0, w: 4, h: 1, solid: true },
        { kind: 'locker', x: 8, y: 0, w: 3, h: 1, solid: true },
        { kind: 'locker', x: 13, y: 0, w: 3, h: 1, solid: true },
        { kind: 'tank', x: 3, y: 11, w: 3, h: 3, solid: true },
        { kind: 'tank', x: 12, y: 11, w: 3, h: 3, solid: true },
        { kind: 'pipe', x: 6, y: 12, w: 6, h: 1 },
      ],
      missionSpots: [[8, 3]],
    },
    {
      id: 'galley', rect: { x: 51, y: 4, w: 18, h: 17 }, cut: 2, tint: '#6B4E3C',
      props: [
        { kind: 'console', x: 6, y: 0, w: 6, h: 1, solid: true },
        { kind: 'table', x: 2, y: 3, w: 3, h: 2, solid: true },
        { kind: 'table', x: 13, y: 3, w: 3, h: 2, solid: true },
        { kind: 'table', x: 2, y: 11, w: 3, h: 2, solid: true },
        { kind: 'table', x: 13, y: 11, w: 3, h: 2, solid: true },
      ],
      missionSpots: [[8, 4]],
    },
    {
      id: 'medbay', rect: { x: 75, y: 5, w: 18, h: 16 }, cut: 2, tint: '#3C6B63',
      props: [
        { kind: 'bed', x: 2, y: 1, w: 2, h: 4, solid: true },
        { kind: 'bed', x: 5, y: 1, w: 2, h: 4, solid: true },
        { kind: 'bed', x: 14, y: 1, w: 2, h: 4, solid: true },
        { kind: 'console', x: 13, y: 10, w: 3, h: 3, solid: true },
      ],
      missionSpots: [[10, 3]],
    },
    {
      id: 'lounge', rect: { x: 99, y: 4, w: 18, h: 18 }, cut: 4, tint: '#3C4E6B',
      props: [
        { kind: 'bench', x: 3, y: 6, w: 1, h: 6, solid: true },
        { kind: 'bench', x: 14, y: 6, w: 1, h: 6, solid: true },
        { kind: 'screen', x: 7, y: 3, w: 4, h: 3, solid: true },
        { kind: 'window', x: 5, y: 0, w: 8, h: 1 },
      ],
      missionSpots: [[9, 9]],
    },

    /* ── 가운데 ── */
    {
      id: 'engine', rect: { x: 3, y: 31, w: 18, h: 18 }, cut: 2, tint: '#6B3C3C',
      props: [
        { kind: 'engine', x: 1, y: 3, w: 4, h: 5, solid: true },
        { kind: 'engine', x: 1, y: 10, w: 4, h: 5, solid: true },
        { kind: 'pipe', x: 5, y: 5, w: 9, h: 1 },
        { kind: 'pipe', x: 5, y: 12, w: 9, h: 1 },
      ],
      missionSpots: [[13, 4]],
    },
    {
      id: 'security', rect: { x: 28, y: 32, w: 16, h: 16 }, cut: 2, tint: '#4E3C6B',
      props: [
        { kind: 'screen', x: 3, y: 0, w: 10, h: 1, solid: true },
        { kind: 'table', x: 5, y: 3, w: 6, h: 2, solid: true },
        { kind: 'locker', x: 3, y: 15, w: 3, h: 1, solid: true },
        { kind: 'locker', x: 10, y: 15, w: 3, h: 1, solid: true },
      ],
      missionSpots: [[8, 12]],
    },
    {
      id: 'hub', rect: { x: 49, y: 31, w: 22, h: 18 }, cut: 3, tint: '#6B5A3C',
      pillars: [[3, 3, 1, 1], [18, 3, 1, 1], [3, 14, 1, 1], [18, 14, 1, 1]],
      props: [
        { kind: 'console', x: 5, y: 0, w: 3, h: 1, solid: true },
        { kind: 'console', x: 14, y: 0, w: 3, h: 1, solid: true },
        { kind: 'console', x: 5, y: 17, w: 3, h: 1, solid: true },
        { kind: 'console', x: 14, y: 17, w: 3, h: 1, solid: true },
      ],
      missionSpots: [[16, 4]],
    },
    {
      id: 'comms', rect: { x: 76, y: 32, w: 16, h: 16 }, cut: 2, tint: '#3C5E6B',
      props: [
        { kind: 'antenna', x: 1, y: 1, w: 3, h: 2, solid: true },
        { kind: 'antenna', x: 12, y: 1, w: 3, h: 2, solid: true },
        { kind: 'console', x: 1, y: 13, w: 3, h: 2, solid: true },
        { kind: 'console', x: 12, y: 13, w: 3, h: 2, solid: true },
      ],
      missionSpots: [[3, 11]],
    },
    {
      id: 'bridge', rect: { x: 99, y: 31, w: 18, h: 18 }, cut: 4, tint: '#3C576B',
      props: [
        { kind: 'console', x: 15, y: 5, w: 1, h: 8, solid: true },
        { kind: 'table', x: 9, y: 8, w: 2, h: 2, solid: true },
        { kind: 'console', x: 3, y: 15, w: 4, h: 1, solid: true },
        { kind: 'console', x: 11, y: 15, w: 3, h: 1, solid: true },
        { kind: 'window', x: 17, y: 6, w: 1, h: 6 },
      ],
      missionSpots: [[12, 3], [12, 13]],
    },

    /* ── 아래 ── */
    {
      id: 'fuel', rect: { x: 3, y: 59, w: 18, h: 17 }, cut: 3, tint: '#6B623C',
      props: [
        { kind: 'tank', x: 2, y: 6, w: 3, h: 3, solid: true },
        { kind: 'tank', x: 2, y: 10, w: 3, h: 3, solid: true },
        { kind: 'tank', x: 13, y: 2, w: 3, h: 3, solid: true },
        { kind: 'pipe', x: 5, y: 4, w: 8, h: 1 },
      ],
      missionSpots: [[7, 3], [12, 12]],
    },
    {
      id: 'oxygen', rect: { x: 27, y: 60, w: 18, h: 16 }, cut: 2, tint: '#3C6B4A',
      props: [
        { kind: 'tank', x: 3, y: 1, w: 3, h: 3, solid: true },
        { kind: 'tank', x: 12, y: 1, w: 3, h: 3, solid: true },
        { kind: 'planter', x: 3, y: 12, w: 4, h: 2, solid: true },
        { kind: 'planter', x: 11, y: 12, w: 4, h: 2, solid: true },
      ],
      missionSpots: [[8, 3]],
    },
    {
      id: 'cargo', rect: { x: 50, y: 59, w: 20, h: 18 }, cut: 2, tint: '#5A4E3C',
      props: [
        { kind: 'crate', x: 2, y: 2, w: 2, h: 2, solid: true },
        { kind: 'crate', x: 4, y: 2, w: 2, h: 2, solid: true },
        { kind: 'crate', x: 2, y: 12, w: 3, h: 3, solid: true },
        { kind: 'crate', x: 14, y: 2, w: 3, h: 2, solid: true },
        { kind: 'crate', x: 15, y: 12, w: 2, h: 3, solid: true },
        { kind: 'crate', x: 8, y: 13, w: 4, h: 2, solid: true },
      ],
      missionSpots: [[12, 5]],
    },
    {
      id: 'armory', rect: { x: 75, y: 60, w: 18, h: 16 }, cut: 2, tint: '#6B3C4E',
      props: [
        { kind: 'locker', x: 1, y: 1, w: 4, h: 1, solid: true },
        { kind: 'locker', x: 12, y: 1, w: 4, h: 1, solid: true },
        { kind: 'shield', x: 7, y: 11, w: 4, h: 3, solid: true },
      ],
      missionSpots: [[4, 12]],
    },
    {
      id: 'airlock', rect: { x: 99, y: 59, w: 18, h: 17 }, cut: 3, tint: '#4A4E57',
      props: [
        { kind: 'locker', x: 3, y: 1, w: 4, h: 1, solid: true },
        { kind: 'locker', x: 3, y: 15, w: 4, h: 1, solid: true },
        { kind: 'door', x: 17, y: 5, w: 1, h: 7 },
        { kind: 'pipe', x: 13, y: 3, w: 1, h: 11 },
      ],
      missionSpots: [[10, 8]],
    },
  ],

  // 복도 (절대 좌표). wide = 4~5, narrow = 3
  corridors: [
    // 허브 직결
    { id: 'hub-galley', x: 58, y: 20, w: 4, h: 12 },
    { id: 'hub-cargo', x: 58, y: 48, w: 4, h: 12 },
    { id: 'hub-security', x: 43, y: 38, w: 7, h: 4 },
    { id: 'hub-comms', x: 70, y: 38, w: 7, h: 4 },
    // 위 줄
    { id: 'reactor-power', x: 20, y: 6, w: 8, h: 4 },
    { id: 'power-galley', x: 44, y: 12, w: 8, h: 3 }, // 좁음
    { id: 'galley-medbay', x: 68, y: 11, w: 8, h: 4 },
    // 오른쪽
    { id: 'medbay-comms', x: 82, y: 20, w: 4, h: 13 },
    { id: 'comms-armory', x: 82, y: 47, w: 3, h: 14 }, // 좁음
    { id: 'comms-bridge', x: 91, y: 38, w: 9, h: 5 },
    { id: 'lounge-bridge', x: 111, y: 21, w: 4, h: 11 }, // 관측 라운지: 막다른 방
    { id: 'armory-airlock', x: 92, y: 70, w: 8, h: 4 }, // 에어록: 막다른 방
    // 아래 줄
    { id: 'fuel-oxygen', x: 20, y: 70, w: 8, h: 4 },
    { id: 'oxygen-cargo', x: 44, y: 66, w: 7, h: 3 }, // 좁음
    { id: 'cargo-armory', x: 69, y: 66, w: 7, h: 4 },
    // 왼쪽
    { id: 'reactor-engine', x: 5, y: 21, w: 4, h: 11 },
    { id: 'engine-fuel', x: 5, y: 48, w: 3, h: 12 }, // 좁음
    { id: 'engine-security', x: 20, y: 39, w: 9, h: 5 },
  ],
};
