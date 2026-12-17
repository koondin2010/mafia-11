// 협곡 기지(파워팔레즈) 맵 레이아웃 — 사람이 직접 고치는 순수 데이터. (단위: 타일, 1타일 = 32px) 형식은 shipLayout.js 머리 주석과 같다.
//
//  보랏빛 외계 협곡이 맵을 반으로 가른다. 서쪽 절벽과 동쪽 절벽에 기지가 나뉘어 있고,
//  협곡 한가운데 솟은 메사(바위 기둥) 위에 관제소(허브)가 있다.
//   - 메사 ↔ 양쪽 절벽: 케이블카(cables) — 승강 지점에서 E, 곤돌라가 서버에서 건너간다(server/systems/cable.js)
//   - 서쪽 ↔ 동쪽: 북쪽 바위 속 터널(tunnel)로 걸어서도 간다
//   - 메사 ↔ 양쪽: 남쪽 아랫길(협곡 바닥으로 내려갔다 올라오는 굽은 길 + 메사 계단)로 걸어서도 간다 — 케이블이 멈추는 지진 때도 관제소에 갈 수 있게
//
//   착륙장 ─ 대원 숙소 ══════ 터널 ══════ 신호탑 ─ 천체 관측소
//     │         │                │           │
//   생체 연구실 ─ 식당          탐사 기록실 ─ 의무실
//     │           ╲               │            │
//   발전실 ─ 장비 창고 ─ [서쪽 승강장] ~케이블~ (메사 관제소) ~케이블~ [동쪽 승강장] ─ 드론 격납고
//     │         │          │       (협곡)                │                │
//     └──── 수정 동굴 ─────┘                          정제 플랜트 ── 시추 현장
//
// chasm: 협곡(낭떠러지) 사각형들(절대 좌표) — 빈 칸만 협곡이 된다(TILE_CODE.CHASM: 못 지나가지만 시야는 열림).
// cables: [{ id, a: [x, y], b: [x, y] }] 양 끝 승강 지점(절대 좌표, 바닥 칸).
// 고친 뒤 `npm run validate-map`.

export default {
  id: 'canyon',
  name: '협곡 기지',
  look: 'canyon',
  width: 150,
  height: 90,
  hubRoomId: 'cn_hub',
  emergency: { x: 75, y: 45 },
  emergencyTable: [73, 43, 4, 4],
  practiceRooms: ['cn_mess', 'cn_power', 'cn_lab', 'cn_med', 'cn_hangar', 'cn_drill'],

  rooms: [
    // 메사 관제소: 협곡 한가운데 둥근 바위 기둥 위 — 벽 없이 사방이 낭떠러지
    {
      id: 'cn_hub', rect: { x: 68, y: 39, w: 14, h: 12 }, shape: 'round', tint: '#9F7FD9',
      deco: { floor: 'mesa', wall: [], items: [['cables', 2, 5, 2], ['cables', 11, 5, 2], ['crate', 10, 9]] },
      props: [],
      stations: { 'cn_star_upload:1': [3, 9] },
    },

    /* ── 서쪽 절벽 ── */
    {
      id: 'cn_dock', rect: { x: 6, y: 4, w: 18, h: 14 }, cut: 2, tint: '#8A7FC9',
      deco: { floor: 'metalpad', edge: 'hazard', wall: ['lamp', 'sign', 'screen', 'lamp', 'extinguisher', 'board'], items: [['cone', 2, 11], ['cone', 5, 11], ['tape', 6, 10, 6], ['helmet', 14, 1], ['cart', 2, 6]] },
      props: [
        { kind: 'lander', x: 6, y: 2, w: 6, h: 5, solid: true },
        { kind: 'crate', x: 1, y: 1, w: 2, h: 2, solid: true, color: 'orange' },
        { kind: 'barrel', x: 16, y: 2, w: 1, h: 1, solid: true },
        { kind: 'tank', x: 15, y: 9, w: 2, h: 2, solid: true },
      ],
      stations: { 'cn_dock_fuel:0': [13, 5], 'cn_dock_lights:0': [3, 0] },
    },
    {
      id: 'cn_quarters', rect: { x: 30, y: 4, w: 14, h: 11 }, cut: 0, tint: '#B08AD1',
      deco: { floor: 'carpet', wall: ['poster', 'lamp', 'shelf', 'clock', 'lamp'], items: [['rug', 3, 6, 3, 2], ['boots', 1, 9], ['books', 10, 9], ['helmet', 7, 9]] },
      props: [
        { kind: 'bunk', x: 1, y: 1, w: 2, h: 3, solid: true },
        { kind: 'bunk', x: 4, y: 1, w: 2, h: 3, solid: true },
        { kind: 'bunk', x: 8, y: 1, w: 2, h: 3, solid: true },
        { kind: 'locker', x: 11, y: 9, w: 2, h: 1, solid: true },
      ],
      stations: { 'cn_bunk_air:0': [6, 7] },
    },
    {
      id: 'cn_mess', rect: { x: 28, y: 22, w: 15, h: 12 }, cut: 0, tint: '#C98AB0',
      deco: { floor: 'tile', wall: ['shelf', 'coffee', 'lamp', 'vending', 'clock'], items: [['chair', 2, 3], ['chair', 6, 3], ['chair', 8, 3], ['chair', 12, 3], ['chair', 2, 6], ['chair', 12, 6], ['bin', 1, 10], ['mug', 4, 10]] },
      props: [
        { kind: 'console', x: 11, y: 0, w: 3, h: 1, solid: true },
        { kind: 'table', x: 3, y: 4, w: 3, h: 2, solid: true },
        { kind: 'table', x: 9, y: 4, w: 3, h: 2, solid: true },
        { kind: 'vat', x: 12, y: 9, w: 2, h: 2, solid: true },
      ],
      stations: { 'cn_mess_food:0': [7, 8] },
    },
    {
      id: 'cn_lab', rect: { x: 6, y: 26, w: 15, h: 13 }, cut: 0, tint: '#6FC9B8',
      deco: { floor: 'tile', wall: ['screen', 'lamp', 'chart', 'shelf', 'firstaid'], items: [['bin', 13, 11], ['scale', 1, 11], ['papers', 6, 11]] },
      props: [
        { kind: 'specimen', x: 1, y: 1, w: 2, h: 2, solid: true },
        { kind: 'specimen', x: 4, y: 1, w: 2, h: 2, solid: true },
        { kind: 'table', x: 9, y: 6, w: 4, h: 2, solid: true },
        { kind: 'console', x: 11, y: 0, w: 3, h: 1, solid: true },
      ],
      stations: { 'cn_core_sample:1': [3, 8], 'cn_lab_culture:0': [10, 10] },
    },
    {
      id: 'cn_power', rect: { x: 6, y: 48, w: 16, h: 13 }, cut: 0, tint: '#D18AE8',
      deco: { floor: 'grate', edge: 'hazard', wall: ['gauge', 'cable', 'lamp', 'switch', 'extinguisher'], items: [['cables', 3, 11, 4], ['toolbox', 9, 11], ['cone', 15, 5]] },
      props: [
        { kind: 'coil', x: 2, y: 4, w: 3, h: 3, solid: true },
        { kind: 'coil', x: 10, y: 4, w: 3, h: 3, solid: true },
        { kind: 'barrel', x: 14, y: 10, w: 1, h: 1, solid: true },
      ],
      stations: { 'cn_plasma_feed:1': [7, 8], 'cn_power_grid:0': [3, 0] },
      sabotage: { cn_eclipse: [12, 0] }, // 일식 정전 수리(조명 중계기, 벽)
    },
    {
      id: 'cn_store', rect: { x: 28, y: 42, w: 13, h: 11 }, cut: 0, tint: '#9A8670',
      deco: { floor: 'lanes', wall: ['rack', 'lamp', 'clipboard', 'rack'], items: [['rope', 5, 1, 3, 1], ['pallet', 8, 8, 2, 2], ['cone', 11, 6]] },
      props: [
        { kind: 'crate', x: 1, y: 1, w: 2, h: 2, solid: true, color: 'blue' },
        { kind: 'crate', x: 9, y: 1, w: 3, h: 2, solid: true, color: 'green' },
        { kind: 'barrel', x: 11, y: 8, w: 1, h: 1, solid: true },
      ],
      stations: { 'cn_cargo_lift:0': [6, 5], 'cn_store_shelf:0': [3, 7] },
    },
    // 서쪽 케이블 승강장: 동쪽이 협곡으로 트여 있다 — 끝의 승강 지점에서 곤돌라를 탄다
    {
      id: 'cn_cable_w', rect: { x: 47, y: 39, w: 13, h: 13 }, cut: 0, tint: '#7F9FD1',
      deco: { floor: 'metalpad', edge: 'hazard', wall: ['sign', 'lamp', 'gauge', 'lamp'], items: [['tape', 9, 5, 1, 3], ['cone', 10, 2], ['cone', 10, 10]] },
      props: [
        { kind: 'winch', x: 7, y: 9, w: 3, h: 3, solid: true },
        { kind: 'pylon', x: 12, y: 3, w: 1, h: 1, solid: true },
        { kind: 'pylon', x: 12, y: 9, w: 1, h: 1, solid: true },
      ],
      stations: { 'cn_cable_w_oil:0': [3, 9] },
    },
    // 수정 동굴: 보랏빛 공명 수정이 자라는 낮은 동굴
    {
      id: 'cn_crystal', rect: { x: 22, y: 66, w: 20, h: 15 }, cut: 3, tint: '#B57FE8',
      deco: { floor: 'basalt', dark: true, wall: ['crystals', 'crystals', 'crystals'], items: [['shards', 9, 3, 2, 1], ['shards', 15, 8, 2, 1], ['helmet', 4, 4]] },
      props: [
        { kind: 'crystals', x: 2, y: 2, w: 3, h: 3, solid: true },
        { kind: 'crystals', x: 14, y: 3, w: 3, h: 2, solid: true },
        { kind: 'crystals', x: 8, y: 10, w: 2, h: 2, solid: true },
        { kind: 'crystals', x: 16, y: 11, w: 2, h: 2, solid: true },
      ],
      stations: { 'cn_crystal_send:0': [6, 6], 'cn_crystal_mine:0': [12, 7] },
      sabotage: { cn_quake: [3, 11] }, // 협곡 지진 수리(공명 수정 진정)
    },

    /* ── 동쪽 절벽 ── */
    {
      id: 'cn_beacon', rect: { x: 108, y: 3, w: 16, h: 13 }, cut: 0, tint: '#E8B84A',
      deco: { floor: 'plate', wall: ['screen', 'lamp', 'cable', 'gauge', 'lamp'], items: [['cables', 2, 6, 3], ['toolbox', 13, 11], ['helmet', 3, 11]] },
      props: [
        { kind: 'mast', x: 6, y: 3, w: 4, h: 4, solid: true },
        { kind: 'console', x: 12, y: 0, w: 3, h: 1, solid: true },
        { kind: 'crate', x: 1, y: 10, w: 2, h: 2, solid: true, color: 'orange' },
      ],
      stations: { 'cn_crystal_send:1': [11, 9], 'cn_beacon_reboot:0': [2, 0] },
    },
    // 천체 관측소: 둥근 관측 돔
    {
      id: 'cn_observ', rect: { x: 128, y: 5, w: 16, h: 14 }, shape: 'round', tint: '#6F8FD9',
      deco: { floor: 'plate', wall: [], items: [['papers', 10, 3], ['mug', 4, 4], ['chair', 11, 6]] },
      props: [
        { kind: 'telescope', x: 6, y: 4, w: 4, h: 4, solid: true },
      ],
      stations: { 'cn_star_upload:0': [3, 8], 'cn_observ_lens:0': [12, 9] },
    },
    {
      id: 'cn_archive', rect: { x: 94, y: 22, w: 14, h: 11 }, cut: 0, tint: '#A8A0D9',
      deco: { floor: 'circuit', wall: ['screen', 'lamp', 'shelf', 'clock'], items: [['books', 11, 8], ['papers', 2, 8], ['chair', 9, 5]] },
      props: [
        { kind: 'datarack', x: 1, y: 1, w: 2, h: 3, solid: true },
        { kind: 'datarack', x: 4, y: 1, w: 2, h: 3, solid: true },
        { kind: 'datarack', x: 7, y: 1, w: 2, h: 3, solid: true },
        { kind: 'table', x: 8, y: 6, w: 3, h: 2, solid: true },
      ],
      stations: { 'cn_archive_sort:0': [5, 8] },
    },
    {
      id: 'cn_med', rect: { x: 122, y: 24, w: 15, h: 12 }, cut: 0, tint: '#5FB8A6',
      deco: { floor: 'tile', wall: ['cross', 'screen', 'firstaid', 'lamp'], items: [['ivstand', 10, 3], ['bin', 1, 10], ['scale', 5, 10]] },
      props: [
        { kind: 'bed', x: 12, y: 4, w: 2, h: 3, solid: true },
        { kind: 'bed', x: 12, y: 8, w: 2, h: 3, solid: true },
        { kind: 'console', x: 7, y: 0, w: 3, h: 1, solid: true },
      ],
      stations: { 'cn_med_cells:0': [5, 6], 'cn_med_antidote:0': [9, 9] },
    },
    {
      id: 'cn_cable_e', rect: { x: 90, y: 39, w: 13, h: 13 }, cut: 0, tint: '#7F9FD1',
      deco: { floor: 'metalpad', edge: 'hazard', wall: ['lamp', 'gauge', 'sign', 'lamp'], items: [['tape', 3, 5, 1, 3], ['cone', 2, 2], ['cone', 2, 10]] },
      props: [
        { kind: 'pylon', x: 0, y: 3, w: 1, h: 1, solid: true },
        { kind: 'pylon', x: 0, y: 9, w: 1, h: 1, solid: true },
        { kind: 'winch', x: 3, y: 9, w: 3, h: 3, solid: true },
      ],
      stations: { 'cn_cargo_lift:1': [8, 3] },
    },
    {
      id: 'cn_hangar', rect: { x: 112, y: 42, w: 20, h: 14 }, cut: 0, tint: '#8A93A3',
      deco: { floor: 'lanes', edge: 'hazard', wall: ['tools', 'lamp', 'rack', 'sign', 'lamp'], items: [['spill', 10, 11], ['toolbox', 15, 2], ['tape', 7, 12, 5]] },
      props: [
        { kind: 'drone', x: 3, y: 3, w: 3, h: 3, solid: true },
        { kind: 'drone', x: 9, y: 3, w: 3, h: 3, solid: true },
        { kind: 'crate', x: 3, y: 10, w: 2, h: 2, solid: true, color: 'blue' },
        { kind: 'barrel', x: 18, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'cn_hangar_route:0': [7, 9], 'cn_hangar_pitch:0': [14, 6] },
    },
    {
      id: 'cn_reactor', rect: { x: 96, y: 62, w: 16, h: 13 }, cut: 0, tint: '#D96FA0',
      deco: { floor: 'grate', edge: 'hazard', wall: ['pipe', 'gauge', 'lamp', 'pipe'], items: [['hose', 2, 11], ['spill', 9, 11], ['bucket', 14, 6]] },
      props: [
        { kind: 'refinery', x: 6, y: 2, w: 4, h: 4, solid: true },
        { kind: 'tank', x: 12, y: 2, w: 2, h: 2, solid: true },
        { kind: 'pipe', x: 1, y: 7, w: 10, h: 1 },
      ],
      stations: { 'cn_plasma_feed:0': [4, 9], 'cn_reactor_cool:0': [12, 9] },
    },
    {
      id: 'cn_drill', rect: { x: 120, y: 64, w: 22, h: 16 }, cut: 2, tint: '#C9925A',
      deco: { floor: 'basalt', edge: 'hazard', wall: ['tools', 'lamp', 'gauge', 'lamp'], items: [['shards', 3, 3, 2, 1], ['cables', 13, 13, 4], ['helmet', 18, 13]] },
      props: [
        { kind: 'drillrig', x: 8, y: 5, w: 5, h: 5, solid: true },
        { kind: 'corerack', x: 16, y: 2, w: 3, h: 2, solid: true },
        { kind: 'barrel', x: 2, y: 13, w: 1, h: 1, solid: true },
      ],
      stations: { 'cn_core_sample:0': [5, 9], 'cn_drill_rod:0': [15, 10] },
    },
  ],

  vents: [
    { id: 'cv_dock', room: 'cn_dock', at: [15, 12], links: ['cv_lab', 'cv_power'] },
    { id: 'cv_lab', room: 'cn_lab', at: [1, 10], links: ['cv_dock', 'cv_power'] },
    { id: 'cv_power', room: 'cn_power', at: [14, 7], links: ['cv_dock', 'cv_lab'] },
    { id: 'cv_mess', room: 'cn_mess', at: [1, 9], links: ['cv_store', 'cv_crystal'] },
    { id: 'cv_store', room: 'cn_store', at: [11, 5], links: ['cv_mess', 'cv_crystal'] },
    { id: 'cv_crystal', room: 'cn_crystal', at: [17, 7], links: ['cv_mess', 'cv_store'] },
    { id: 'cv_observ', room: 'cn_observ', at: [12, 4], links: ['cv_archive', 'cv_med'] },
    { id: 'cv_archive', room: 'cn_archive', at: [1, 8], links: ['cv_observ', 'cv_med'] },
    { id: 'cv_med', room: 'cn_med', at: [2, 9], links: ['cv_observ', 'cv_archive'] },
    { id: 'cv_hangar', room: 'cn_hangar', at: [18, 5], links: ['cv_reactor', 'cv_drill'] },
    { id: 'cv_reactor', room: 'cn_reactor', at: [1, 10], links: ['cv_hangar', 'cv_drill'] },
    { id: 'cv_drill', room: 'cn_drill', at: [19, 12], links: ['cv_hangar', 'cv_reactor'] },
  ],

  doorRooms: ['cn_lab', 'cn_med', 'cn_store'],

  // 케이블카: 서쪽 승강장 끝 ↔ 메사 서쪽 / 메사 동쪽 ↔ 동쪽 승강장 끝
  cables: [
    { id: 'cw', a: [58, 45], b: [69, 45] },
    { id: 'ce', a: [80, 45], b: [91, 45] },
  ],

  // 협곡: 맵을 위아래로 끝까지 가르는 골짜기 + 들쭉날쭉한 가장자리. 북쪽 터널(y 7~10)만 바위 다리로 남는다
  chasm: [
    [60, 20, 30, 69],
    [64, 13, 22, 7], [62, 0, 26, 5], [61, 1, 1, 3], [88, 0, 2, 3],
    [58, 33, 2, 5], [91, 66, 2, 5],
    [57, 22, 3, 9], [90, 24, 3, 12],
    [57, 56, 3, 14], [90, 58, 4, 10],
    [58, 78, 2, 11], [90, 74, 3, 15],
  ],

  corridors: [
    // 서쪽
    { id: 'dock-quarters', x: 24, y: 9, w: 6, h: 3 },
    { id: 'tunnel', x: 44, y: 7, w: 64, h: 4 }, // 북쪽 바위 속 터널 — 협곡 위로 서쪽과 동쪽을 잇는다
    { id: 'dock-lab', x: 12, y: 18, w: 3, h: 8 },
    { id: 'quarters-mess', x: 35, y: 15, w: 3, h: 7 },
    { id: 'lab-mess', x: 21, y: 29, w: 7, h: 3 },
    { id: 'mess-east', x: 43, y: 27, w: 10, h: 3 },
    { id: 'mess-cable', x: 50, y: 30, w: 3, h: 9 },
    { id: 'store-cable', x: 41, y: 45, w: 6, h: 3 },
    { id: 'lab-power', x: 12, y: 39, w: 3, h: 9 },
    { id: 'power-store', x: 22, y: 50, w: 6, h: 3 },
    { id: 'power-crystal', x: 12, y: 61, w: 3, h: 12 },
    { id: 'power-crystal2', x: 15, y: 70, w: 7, h: 3 },
    { id: 'store-crystal', x: 33, y: 53, w: 3, h: 13 },
    { id: 'cable-south', x: 52, y: 52, w: 3, h: 23 },
    { id: 'crystal-east', x: 42, y: 72, w: 13, h: 3 },
    // 아랫길: 협곡 바닥 가까이 깎은 바위 길 — 케이블이 멈춰도(지진) 메사 관제소까지 걸어서 간다
    //   일자·T자가 되지 않게: 서쪽에서 짧게 나와 협곡 바닥으로 내려가 → 바닥을 따라 동쪽 → 다시 올라가 정제 플랜트 옆구리로.
    //   메사 가지는 허브 남쪽 왼편에서 내려와 한 번 꺾인 뒤 바닥 길과 만난다(가운데에서 비껴).
    { id: 'tunnel-low-w', x: 55, y: 72, w: 10, h: 3 }, // 수정 동굴 길에서 나옴
    { id: 'tunnel-dip', x: 62, y: 72, w: 3, h: 9 }, // 협곡 바닥으로 내려가는 비탈
    { id: 'tunnel-floor', x: 62, y: 78, w: 21, h: 3 }, // 협곡 바닥 길
    { id: 'tunnel-rise', x: 80, y: 66, w: 3, h: 15 }, // 동쪽 절벽을 타고 오르는 길
    { id: 'tunnel-low-e', x: 80, y: 66, w: 16, h: 3 }, // 정제 플랜트 서쪽 문으로
    { id: 'tunnel-mesa', x: 71, y: 49, w: 3, h: 8 }, // 메사 남쪽 계단(가운데보다 왼편)
    { id: 'tunnel-mesa-jog', x: 71, y: 54, w: 7, h: 3 }, // 바위 턱을 따라 한 번 꺾임
    { id: 'tunnel-mesa-down', x: 75, y: 54, w: 3, h: 25 }, // 바닥 길까지 내려감
    // 동쪽
    { id: 'tunnel-archive', x: 104, y: 11, w: 3, h: 11 },
    { id: 'beacon-observ', x: 124, y: 9, w: 4, h: 3 },
    { id: 'observ-med', x: 134, y: 19, w: 3, h: 5 },
    { id: 'archive-med', x: 108, y: 27, w: 14, h: 3 },
    { id: 'archive-cable', x: 97, y: 33, w: 3, h: 6 },
    { id: 'cable-hangar', x: 103, y: 46, w: 9, h: 3 },
    { id: 'med-hangar', x: 126, y: 36, w: 3, h: 6 },
    { id: 'hangar-drill', x: 128, y: 56, w: 3, h: 8 },
    { id: 'cable-reactor', x: 97, y: 52, w: 3, h: 10 },
    { id: 'reactor-drill', x: 112, y: 68, w: 8, h: 3 },
  ],
};
