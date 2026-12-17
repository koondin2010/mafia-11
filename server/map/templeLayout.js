// 고대 사원(MINDS) 맵 레이아웃 — 사람이 직접 고치는 순수 데이터. (단위: 타일, 1타일 = 32px) 형식은 shipLayout.js 머리 주석과 같다.
//
//  노란 사암 사원. 가운데 태양 제단(허브)을 돌 신전이 감싸고, 서쪽은 풀·덩굴에 덮인 폐허, 동쪽은 발굴대의 첨단 장비 구역.
//  맵 가장자리를 도는 긴 돌 회랑 네 줄(북쪽 회랑 · 서쪽 경사로 · 동쪽 경사로 · 남쪽 회랑)은 '굴러오는 돌' 길이다:
//  마피아팀이 돌 굴리기 사보타주를 쓰면 그 길 시작점의 돌문이 열리고 큰 돌이 길을 따라 끝까지 굴러간다 — 길 위에서 치이면
//  시체 없이 가루가 된다(server/systems/boulders.js). 길은 방을 관통하기도 하니(정원·우물·사당·묘실·보물고·레이더실) 옆으로 비켜서야 한다.
//
//   무너진 숙소    별 관측탑      대신전(기둥)           발굴 본부
//      │            │              │                      │
//   ═══╪════ 북쪽 회랑(돌 길) ══════╪══════════════════════╪═══ 유물 분석실
//      ║                            │                                ║
//   이끼 정원 ─ 석상 회랑 ─────── (태양 제단) ──────── 발전기실 ─────╢
//      ║           │                │                                ║
//   덩굴 우물 ─── 수로              │                           지하 레이더실
//      ║           │                │                                ║
//   ═══╪════ 뿌리 사당 ═══ 남쪽 회랑 ═ 왕의 묘실 ═════════ 보물고 ═══╝
//
// boulders: [{ id, name, path: [[x, y], …] }] — 돌 길(절대 타일, 꺾이는 점). 첫 점 = 돌문(돌이 나오는 곳), 끝 점 = 돌이 부서지는 곳.
// 고친 뒤 `npm run validate-map`.

export default {
  id: 'temple',
  name: '고대 사원',
  look: 'temple',
  width: 140,
  height: 90,
  hubRoomId: 'tp_hub',
  emergency: { x: 70, y: 45 },
  emergencyTable: [68, 43, 4, 4],
  practiceRooms: ['tp_garden', 'tp_statue', 'tp_aqueduct', 'tp_gen', 'tp_camp', 'tp_tomb', 'tp_oracle'],

  rooms: [
    // 태양 제단: 둥근 마당, 가운데 태양 원반 제단(긴급 징)
    {
      id: 'tp_hub', rect: { x: 60, y: 35, w: 21, h: 19 }, shape: 'round', tint: '#E8B84A',
      deco: { floor: 'sunmosaic', wall: [], items: [['urn', 4, 4], ['urn', 16, 4], ['urn', 4, 14], ['urn', 16, 14]] },
      props: [
        { kind: 'brazier', x: 3, y: 9, w: 1, h: 1, solid: true },
        { kind: 'brazier', x: 17, y: 9, w: 1, h: 1, solid: true },
      ],
      stations: { 'tp_hub_incense:0': [10, 14] },
    },

    /* ── 북쪽 돌 신전 ── */
    {
      id: 'tp_hall', rect: { x: 52, y: 3, w: 34, h: 16 }, cut: 0, tint: '#D9A441',
      deco: { floor: 'flagstone', wall: ['torch', 'relief', 'glyphs', 'torch', 'relief', 'glyphs', 'torch', 'relief', 'torch'], items: [['rubble', 3, 13], ['urn', 30, 2], ['urn', 3, 2], ['rug', 14, 6, 6, 8]] },
      props: [
        { kind: 'pillar', x: 6, y: 4, w: 2, h: 2, solid: true },
        { kind: 'pillar', x: 6, y: 10, w: 2, h: 2, solid: true },
        { kind: 'pillar', x: 26, y: 4, w: 2, h: 2, solid: true },
        { kind: 'pillar', x: 26, y: 10, w: 2, h: 2, solid: true },
        { kind: 'idol', x: 15, y: 1, w: 4, h: 2, solid: true },
      ],
      stations: { 'tp_map_read:0': [11, 0], 'tp_hall_torch:0': [30, 8] },
      sabotage: { tp_dark: [22, 3] }, // 횃불 소등 수리(태양 원반)
    },
    // 별 관측탑: 둥근 탑, 가운데 청동 천구의
    {
      id: 'tp_tower', rect: { x: 29, y: 3, w: 14, h: 14 }, shape: 'round', tint: '#C9A45A',
      deco: { floor: 'starfloor', wall: [], items: [['scroll', 9, 3], ['urn', 3, 9]] },
      props: [
        { kind: 'orrery', x: 5, y: 4, w: 4, h: 4, solid: true },
      ],
      stations: { 'tp_star_record:0': [3, 6], 'tp_tower_mirror:0': [10, 9] },
    },

    /* ── 서쪽: 풀에 덮인 폐허 ── */
    {
      id: 'tp_ruins', rect: { x: 5, y: 4, w: 16, h: 12 }, cut: 2, tint: '#9CB04A',
      deco: { floor: 'mossy', wall: ['vine', 'cracked', 'vine', 'cracked'], items: [['rubble', 2, 3], ['rubble', 12, 8], ['fern', 3, 9], ['fern', 13, 3], ['grass', 6, 8, 3, 2], ['bones', 9, 2]] },
      props: [
        { kind: 'fallen', x: 9, y: 4, w: 4, h: 2, solid: true },
        { kind: 'bed', x: 1, y: 1, w: 2, h: 3, solid: true },
      ],
      stations: { 'tp_ruins_dig:0': [4, 6] },
    },
    {
      id: 'tp_garden', rect: { x: 4, y: 30, w: 20, h: 15 }, cut: 3, tint: '#8FB04A',
      deco: { floor: 'mossy', wall: ['vine', 'vine', 'cracked', 'vine'], items: [['grass', 2, 4, 4, 3], ['grass', 14, 9, 3, 3], ['fern', 4, 11], ['fern', 16, 4], ['flowers', 2, 8], ['flowers', 17, 11], ['mosspatch', 5, 2, 3, 1]] },
      props: [
        { kind: 'tree', x: 2, y: 5, w: 3, h: 3, solid: true },
        { kind: 'tree', x: 15, y: 6, w: 3, h: 3, solid: true },
        { kind: 'statuette', x: 5, y: 11, w: 1, h: 1, solid: true },
      ],
      stations: { 'tp_garden_moss:0': [4, 2], 'tp_garden_steps:0': [16, 11] },
    },
    // 덩굴 우물: 둥근 마당 가운데 깊은 우물(우물은 길에서 비켜 서쪽)
    {
      id: 'tp_well', rect: { x: 7, y: 55, w: 15, h: 12 }, shape: 'round', tint: '#7FA65A',
      deco: { floor: 'mossy', wall: [], items: [['grass', 1, 4, 2, 3], ['fern', 11, 2], ['fern', 2, 8], ['flowers', 12, 8]] },
      props: [
        { kind: 'well', x: 1, y: 4, w: 3, h: 3, solid: true },
      ],
      stations: { 'tp_water:1': [10, 5], 'tp_well_lock:0': [3, 9] },
    },
    // 뿌리 사당: 거대한 나무뿌리가 감싼 사당 — 남쪽 회랑이 가운데를 지난다
    {
      id: 'tp_shrine', rect: { x: 26, y: 72, w: 18, h: 13 }, cut: 2, tint: '#A6A04A',
      deco: { floor: 'mossy', wall: ['rootwall', 'vine', 'rootwall', 'vine'], items: [['grass', 2, 9, 3, 2], ['fern', 14, 10], ['flowers', 2, 2], ['mosspatch', 11, 1, 3, 1]] },
      props: [
        { kind: 'roots', x: 1, y: 1, w: 3, h: 3, solid: true },
        { kind: 'shrine', x: 13, y: 1, w: 3, h: 2, solid: true },
        { kind: 'roots', x: 14, y: 9, w: 3, h: 3, solid: true },
      ],
      stations: { 'tp_star_record:1': [9, 2], 'tp_shrine_plates:0': [6, 10] },
    },

    /* ── 가운데·남쪽 돌 신전 ── */
    // 두루마리 서고: 북쪽 회랑과 석상 회랑 길 사이에 끼인 좁은 돌 서고(10.21)
    {
      id: 'tp_library', rect: { x: 46, y: 26, w: 11, h: 11 }, cut: 2, tint: '#C9A45A',
      deco: { floor: 'flagstone', wall: ['relief', 'torch', 'glyphs'], items: [['scroll', 2, 8], ['scroll', 8, 2], ['urn', 8, 8], ['rubble', 1, 2]] },
      props: [
        { kind: 'chest', x: 1, y: 4, w: 2, h: 1, solid: true },
        { kind: 'statuette', x: 8, y: 5, w: 1, h: 1, solid: true },
      ],
      stations: { 'tp_library_scroll:0': [5, 0], 'tp_prophecy:0': [3, 8] },
    },
    // 성수 연못: 수로 아래 둥근 연못 마당 — 수로·묘실 길로 이어진다(10.21)
    {
      id: 'tp_pool', rect: { x: 46, y: 64, w: 12, h: 11 }, shape: 'round', tint: '#5FA6B8',
      deco: { floor: 'mossy', wall: [], items: [['flowers', 2, 3], ['fern', 9, 2], ['grass', 8, 7, 2, 2], ['mosspatch', 2, 7, 2, 1]] },
      props: [
        { kind: 'well', x: 5, y: 4, w: 2, h: 2, solid: true },
      ],
      stations: { 'tp_holy_water:0': [3, 5], 'tp_pool_lotus:0': [8, 5] },
    },
    {
      id: 'tp_statue', rect: { x: 30, y: 31, w: 14, h: 13 }, cut: 0, tint: '#D9B05A',
      deco: { floor: 'flagstone', wall: ['torch', 'relief', 'torch'], items: [['urn', 6, 6], ['rubble', 10, 11]] },
      props: [
        { kind: 'guardian', x: 1, y: 1, w: 2, h: 2, solid: true },
        { kind: 'guardian', x: 11, y: 1, w: 2, h: 2, solid: true },
        { kind: 'guardian', x: 1, y: 9, w: 2, h: 2, solid: true },
      ],
      stations: { 'tp_statue_eyes:0': [6, 3], 'tp_statue_clean:0': [9, 8] },
    },
    {
      id: 'tp_aqueduct', rect: { x: 32, y: 52, w: 17, h: 11 }, cut: 0, tint: '#5FA6B8',
      deco: { floor: 'flagstone', wall: ['glyphs', 'spout', 'torch', 'spout'], items: [['mosspatch', 2, 8, 3, 1], ['urn', 14, 8]] },
      props: [
        { kind: 'channel', x: 1, y: 2, w: 15, h: 2 },
        { kind: 'sluice', x: 12, y: 1, w: 2, h: 1, solid: true },
      ],
      stations: { 'tp_water:0': [3, 6], 'tp_aqueduct_gate:0': [5, 0] },
    },
    // 왕의 묘실: 가운데 황금 관 — 남쪽 회랑이 관 아래를 지난다
    {
      id: 'tp_tomb', rect: { x: 60, y: 70, w: 21, h: 15 }, cut: 0, tint: '#C99A3A',
      deco: { floor: 'tombstone', dark: true, wall: ['torch', 'relief', 'glyphs', 'relief', 'torch'], items: [['bones', 2, 12], ['urn', 17, 2], ['urn', 2, 2], ['rubble', 17, 12]] },
      props: [
        { kind: 'sarcophagus', x: 8, y: 2, w: 5, h: 3, solid: true },
      ],
      stations: { 'tp_relic:0': [4, 4], 'tp_tomb_trap:0': [16, 4] },
    },
    {
      id: 'tp_vault', rect: { x: 96, y: 72, w: 17, h: 13 }, cut: 0, tint: '#F2C94C',
      deco: { floor: 'tombstone', wall: ['relief', 'torch', 'relief'], items: [['coins', 3, 10, 3, 1], ['coins', 11, 2, 2, 1], ['urn', 15, 10]] },
      props: [
        { kind: 'chest', x: 2, y: 1, w: 2, h: 1, solid: true },
        { kind: 'chest', x: 6, y: 1, w: 2, h: 1, solid: true },
        { kind: 'goldpile', x: 13, y: 9, w: 2, h: 2, solid: true },
      ],
      stations: { 'tp_vault_lock:0': [10, 0], 'tp_vault_disc:0': [8, 10] },
    },

    /* ── 동쪽: 발굴대의 첨단 장비 ── */
    // 통신 천막: 대신전 동쪽 처마 밑 — 북쪽 회랑과 발전기 길 사이(10.21)
    {
      id: 'tp_signal', rect: { x: 87, y: 26, w: 10, h: 9 }, cut: 0, tint: '#5FB8D9',
      deco: { floor: 'techmat', wall: ['screen', 'lamp'], items: [['cables', 1, 7, 4, 1], ['case', 8, 7]] },
      props: [
        { kind: 'server', x: 7, y: 1, w: 2, h: 2, solid: true },
        { kind: 'floodlight', x: 1, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'tp_signal_antenna:0': [4, 0], 'tp_signal_relay:0': [3, 5] },
    },
    // 신탁의 방: 제단 남동쪽 둥근 돌방 — 발전기 길·레이더실·남쪽 회랑으로 갈래가 난다(10.21)
    {
      id: 'tp_oracle', rect: { x: 88, y: 52, w: 15, h: 13 }, shape: 'round', tint: '#D9B05A',
      deco: { floor: 'sunmosaic', wall: [], items: [['urn', 3, 3], ['urn', 11, 9], ['scroll', 3, 9]] },
      props: [
        { kind: 'brazier', x: 7, y: 6, w: 1, h: 1, solid: true },
        { kind: 'idol', x: 10, y: 2, w: 2, h: 1, solid: true },
      ],
      stations: { 'tp_prophecy:1': [4, 6], 'tp_oracle_flame:0': [10, 6] },
    },
    {
      id: 'tp_camp', rect: { x: 97, y: 4, w: 20, h: 13 }, cut: 0, tint: '#5FB8D9',
      deco: { floor: 'techmat', wall: ['screen', 'lamp', 'board', 'screen', 'lamp'], items: [['cables', 3, 9, 6, 1], ['case', 15, 10], ['case', 17, 10], ['mug', 9, 3]] },
      props: [
        { kind: 'console', x: 2, y: 1, w: 3, h: 1, solid: true },
        { kind: 'holotable', x: 8, y: 4, w: 4, h: 3, solid: true },
        { kind: 'server', x: 16, y: 1, w: 2, h: 3, solid: true },
      ],
      stations: { 'tp_power_line:1': [5, 0], 'tp_camp_drone:0': [14, 7] },
    },
    {
      id: 'tp_lab', rect: { x: 120, y: 18, w: 15, h: 14 }, cut: 0, tint: '#6FC9B8',
      deco: { floor: 'techmat', wall: ['screen', 'lamp', 'screen'], items: [['case', 2, 11], ['cables', 9, 11, 4, 1]] },
      props: [
        { kind: 'scanbed', x: 9, y: 8, w: 4, h: 2, solid: true },
        { kind: 'server', x: 12, y: 1, w: 2, h: 2, solid: true },
      ],
      stations: { 'tp_relic:1': [2, 8], 'tp_lab_sort:0': [10, 12], 'tp_holy_water:1': [5, 3] },
    },
    {
      id: 'tp_gen', rect: { x: 99, y: 35, w: 16, h: 12 }, cut: 0, tint: '#E8A23A',
      deco: { floor: 'techmat', edge: 'hazard', wall: ['lamp', 'gauge', 'lamp'], items: [['cables', 2, 10, 5, 1], ['jerrycan', 13, 10], ['jerrycan', 14, 10]] },
      props: [
        { kind: 'generator', x: 2, y: 2, w: 3, h: 2, solid: true },
        { kind: 'generator', x: 9, y: 2, w: 3, h: 2, solid: true },
        { kind: 'floodlight', x: 14, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'tp_power_line:0': [7, 7], 'tp_gen_fuel:0': [3, 8] },
    },
    // 지하 레이더실: 동쪽 경사로가 방을 지난다
    {
      id: 'tp_scan', rect: { x: 117, y: 50, w: 17, h: 13 }, cut: 0, tint: '#4AA6D9',
      deco: { floor: 'techmat', wall: ['screen', 'lamp', 'screen', 'gauge'], items: [['cables', 2, 11, 4, 1], ['case', 14, 11]] },
      props: [
        { kind: 'radar', x: 2, y: 2, w: 3, h: 3, solid: true },
        { kind: 'server', x: 14, y: 1, w: 2, h: 3, solid: true },
      ],
      stations: { 'tp_map_read:1': [3, 8], 'tp_scan_cave:0': [13, 8] },
    },
  ],

  vents: [
    // 서쪽 폐허: 무너진 땅굴
    { id: 'tv_ruins', room: 'tp_ruins', at: [14, 10], links: ['tv_garden', 'tv_well'] },
    { id: 'tv_garden', room: 'tp_garden', at: [3, 11], links: ['tv_ruins', 'tv_well'] },
    { id: 'tv_well', room: 'tp_well', at: [11, 9], links: ['tv_ruins', 'tv_garden'] },
    // 돌 신전: 비밀 통로
    { id: 'tv_statue', room: 'tp_statue', at: [12, 11], links: ['tv_aqueduct', 'tv_shrine'] },
    { id: 'tv_aqueduct', room: 'tp_aqueduct', at: [15, 9], links: ['tv_statue', 'tv_shrine'] },
    { id: 'tv_shrine', room: 'tp_shrine', at: [16, 4], links: ['tv_statue', 'tv_aqueduct'] },
    // 동쪽 장비: 케이블 덕트
    { id: 'tv_camp', room: 'tp_camp', at: [1, 10], links: ['tv_lab', 'tv_gen'] },
    { id: 'tv_lab', room: 'tp_lab', at: [13, 11], links: ['tv_camp', 'tv_gen'] },
    { id: 'tv_gen', room: 'tp_gen', at: [13, 6], links: ['tv_camp', 'tv_lab'] },
    // 남쪽: 도굴꾼 땅굴
    { id: 'tv_tomb', room: 'tp_tomb', at: [18, 3], links: ['tv_vault', 'tv_scan'] },
    { id: 'tv_vault', room: 'tp_vault', at: [2, 10], links: ['tv_tomb', 'tv_scan'] },
    { id: 'tv_scan', room: 'tp_scan', at: [3, 11], links: ['tv_tomb', 'tv_vault'] },
  ],

  // 문 닫기는 두 방만(사원 돌문이 몇 개 남지 않았다)
  doorRooms: ['tp_tower', 'tp_statue'],

  // 굴러오는 돌 길 — 첫 점 = 돌문, 끝 점 = 돌이 부서지는 곳. 길은 3칸 폭 회랑 한가운데
  boulders: [
    { id: 'north', name: '북쪽 회랑', path: [[127, 22], [13, 22]] },
    { id: 'west', name: '서쪽 경사로', path: [[13, 17], [13, 76]] },
    { id: 'east', name: '동쪽 경사로', path: [[126, 32], [126, 76]] },
    { id: 'south', name: '남쪽 회랑', path: [[127, 78], [13, 78]] },
  ],

  corridors: [
    { id: 'gallery-n', x: 12, y: 21, w: 117, h: 3 }, // 북쪽 회랑(돌 길)
    { id: 'ramp-w', x: 12, y: 16, w: 3, h: 64 }, // 서쪽 경사로(돌 길)
    { id: 'gallery-s', x: 12, y: 77, w: 116, h: 3 }, // 남쪽 회랑(돌 길)
    { id: 'ramp-e', x: 125, y: 32, w: 3, h: 48 }, // 동쪽 경사로(돌 길)
    { id: 'tower-n', x: 35, y: 17, w: 3, h: 4 },
    { id: 'hall-hub', x: 69, y: 19, w: 3, h: 16 },
    { id: 'camp-n', x: 105, y: 17, w: 3, h: 4 },
    { id: 'hub-tomb', x: 69, y: 54, w: 3, h: 16 },
    { id: 'statue-hub', x: 44, y: 41, w: 16, h: 3 },
    { id: 'hub-gen', x: 81, y: 41, w: 18, h: 3 },
    { id: 'gen-ramp', x: 115, y: 38, w: 10, h: 3 },
    { id: 'statue-aq', x: 38, y: 44, w: 3, h: 8 },
    { id: 'aq-shrine', x: 38, y: 63, w: 3, h: 9 },
    { id: 'well-aq', x: 22, y: 58, w: 10, h: 3 },
    { id: 'garden-statue', x: 24, y: 36, w: 6, h: 3 },
    // 10.21 — 새 방 네 곳과 갈래 길(곧게 대칭이 되지 않게 엇갈려 붙인다)
    { id: 'library-n', x: 49, y: 23, w: 3, h: 3 }, // 북쪽 회랑 → 서고
    { id: 'library-s', x: 52, y: 37, w: 3, h: 4 }, // 서고 → 석상 회랑 길
    { id: 'signal-n', x: 91, y: 23, w: 3, h: 3 }, // 북쪽 회랑 → 통신 천막
    { id: 'signal-s', x: 89, y: 35, w: 3, h: 6 }, // 통신 천막 → 발전기 길
    { id: 'oracle-n', x: 94, y: 44, w: 3, h: 8 }, // 발전기 길 → 신탁의 방
    { id: 'oracle-e', x: 103, y: 56, w: 14, h: 3 }, // 신탁의 방 → 지하 레이더실
    { id: 'oracle-s', x: 91, y: 65, w: 3, h: 12 }, // 신탁의 방 → 남쪽 회랑
    { id: 'pool-w', x: 41, y: 67, w: 5, h: 3 }, // 사당 길 → 성수 연못
    { id: 'pool-e', x: 58, y: 65, w: 11, h: 3 }, // 성수 연못 → 묘실 길
  ],
};
