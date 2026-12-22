// 외계 온실 맵 레이아웃 — 사람이 직접 고치는 순수 데이터. (단위: 타일, 1타일 = 32px) 형식은 shipLayout.js 머리 주석과 같다.
//
//  외계 행성 위의 거대한 유리 온실 단지. 가운데 둥근 유리 돔(분수 + 긴급 버튼)에서 덩굴처럼 갈라진 길로 방들이 이어진다.
//  위는 높은 나무 데크·꽃 정원·실험실·종자 금고, 가운데는 묘목장·수경 재배실·연못·식충 식물원, 아래는 균류 동굴·퇴비장·창고·공조실.
//
//    수관 전망대 ─ 꽃가루 정원 ─ 조명 ─ 유전자 실험실 ─ 종자 금고
//        │                       │                         │
//     묘목장 ─ 수경 재배실 ─ [ 중앙 돔 ] ─ 연못 정원 ─ 식충 식물원
//        │          │              │          │
//     균류 동굴 ─ 퇴비장 ─ 농기구 창고 ─ 공조실 ┘
//
// 꾸밈(deco.floor): 'soil'(흙) · 'moss'(이끼 돌) · 'deck'(나무 데크) · 'stone'(판석) · 'tile' 등, 소품 kind는 mapRender.js drawProp.
// 고친 뒤 `npm run validate-map`.

export default {
  id: 'greenhouse',
  name: '외계 온실',
  look: 'greenhouse',
  width: 108,
  height: 70,
  hubRoomId: 'gh_atrium',
  emergency: { x: 54, y: 35 },
  emergencyTable: [52, 33, 4, 4],
  practiceRooms: ['gh_nursery', 'gh_pond', 'gh_lab', 'gh_fungi', 'gh_canopy', 'gh_shed'],

  // 유리 온실 외곽(시계 방향) — 둥근 돔들이 이어진 모양. 안쪽 빈 공간은 유리벽·화단 테두리(벽)
  hull: [
    [27, 1], [47, 1], [50, 5], [62, 5], [64, 2], [80, 2], [99, 3], [106, 20], [106, 43], [98, 45], [90, 45], [87, 63],
    [60, 64], [42, 64], [26, 63], [6, 63], [2, 45], [2, 22], [5, 3],
  ],

  rooms: [
    /* ── 위 ── */
    {
      id: 'gh_canopy', rect: { x: 7, y: 5, w: 18, h: 14 }, shape: 'round', cut: 0, tint: '#6FA35A',
      deco: { floor: 'deck', wall: ['vine', 'lamp', 'window', 'vine', 'board'], items: [['leaves', 3, 10, 3, 2], ['basket', 13, 10], ['rope', 4, 4, 1, 3], ['stool', 14, 5]] },
      props: [
        { kind: 'tree', x: 7, y: 4, w: 4, h: 4, solid: true },
        { kind: 'bench', x: 2, y: 7, w: 1, h: 3, solid: true },
        { kind: 'flowerbed', x: 12, y: 2, w: 3, h: 1, solid: true, color: 'violet' },
        { kind: 'plant', x: 15, y: 9, w: 1, h: 1, solid: true },
      ],
      stations: { 'gh_canopy_prune:0': [9, 10] },
    },
    {
      id: 'gh_pollen', rect: { x: 30, y: 3, w: 16, h: 13 }, shape: 'round', cut: 0, tint: '#D68FC4',
      deco: { floor: 'moss', wall: ['vine', 'lamp', 'hive', 'vine', 'sign'], items: [['petals', 6, 9, 3, 2], ['petals', 11, 3, 2, 2], ['watercan', 2, 10], ['basket', 13, 9]] },
      props: [
        { kind: 'flowerbed', x: 2, y: 2, w: 4, h: 2, solid: true, color: 'pink' },
        { kind: 'flowerbed', x: 9, y: 6, w: 4, h: 2, solid: true, color: 'gold' },
        { kind: 'flowerbed', x: 5, y: 9, w: 3, h: 2, solid: true, color: 'violet' },
        { kind: 'drone', x: 12, y: 2, w: 1, h: 1, solid: true },
      ],
      stations: { 'gh_pollen_study:0': [7, 3], 'gh_pollen_dance:0': [8, 10] },
    },
    {
      id: 'gh_lights', rect: { x: 50, y: 8, w: 11, h: 9 }, shape: 'round', cut: 0, tint: '#E3C24F',
      deco: { floor: 'tile', wall: ['screen', 'lamp', 'switch', 'cable', 'chart'], items: [['cables', 2, 6, 3], ['stool', 7, 5], ['bulbbox', 8, 6]] },
      props: [
        { kind: 'console', x: 3, y: 0, w: 3, h: 1, solid: true },
        { kind: 'growlamp', x: 8, y: 5, w: 2, h: 2, solid: true },
      ],
      stations: { 'gh_grow_lamp:0': [5, 3] },
      sabotage: { gh_lights: [2, 5] }, // 조명 차단 수리(스위치)
    },
    {
      id: 'gh_lab', rect: { x: 64, y: 4, w: 14, h: 12 }, shape: 'round', cut: 0, tint: '#5FB6C9',
      deco: { floor: 'tile', wall: ['screen', 'shelf', 'lamp', 'firstaid', 'clipboard', 'clock'], items: [['stool', 3, 5], ['stool', 9, 5], ['papers', 6, 9], ['bin', 12, 2], ['bottles', 1, 8]] },
      props: [
        { kind: 'labbench', x: 2, y: 2, w: 4, h: 2, solid: true },
        { kind: 'labbench', x: 7, y: 2, w: 4, h: 2, solid: true },
        { kind: 'tank', x: 11, y: 8, w: 2, h: 2, solid: true },
        { kind: 'plant', x: 1, y: 6, w: 1, h: 1, solid: true },
      ],
      stations: { 'gh_lab_scope:0': [6, 0], 'gh_pollen_study:1': [4, 9] },
    },
    {
      id: 'gh_vault', rect: { x: 84, y: 6, w: 12, h: 11 }, shape: 'round', cut: 0, tint: '#8FB4D9',
      deco: { floor: 'plate', edge: 'hazard', wall: ['drawers', 'lamp', 'gauge', 'drawers', 'sign'], items: [['frost', 3, 6, 4, 2], ['tray', 8, 8], ['papers', 2, 9]] },
      props: [
        { kind: 'drawers', x: 3, y: 1, w: 3, h: 1, solid: true },
        { kind: 'drawers', x: 7, y: 1, w: 3, h: 1, solid: true },
        { kind: 'drawers', x: 10, y: 4, w: 1, h: 4, solid: true },
        { kind: 'crate', x: 1, y: 8, w: 1, h: 1, solid: true, color: 'blue' },
      ],
      stations: { 'gh_seed_plant:0': [5, 4], 'gh_vault_sort:0': [4, 8] },
    },

    /* ── 가운데 ── */
    {
      id: 'gh_nursery', rect: { x: 4, y: 26, w: 14, h: 15 }, shape: 'round', cut: 0, tint: '#8CC063',
      deco: { floor: 'soil', wall: ['vine', 'shelf', 'lamp', 'shelf', 'board'], items: [['watercan', 11, 3], ['sack', 2, 12], ['leaves', 6, 6, 2, 2], ['bucket', 11, 12]] },
      props: [
        { kind: 'seedtray', x: 2, y: 2, w: 3, h: 2, solid: true },
        { kind: 'seedtray', x: 9, y: 2, w: 2, h: 2, solid: true }, // 입구(복도) 아래 3칸 길 — 곡선 벽 안쪽에 맞춤
        { kind: 'seedtray', x: 2, y: 8, w: 3, h: 2, solid: true },
        { kind: 'planter', x: 8, y: 9, w: 3, h: 2, solid: true },
      ],
      stations: { 'gh_seed_plant:1': [6, 5], 'gh_nursery_trim:0': [6, 12] },
    },
    {
      id: 'gh_hydro', rect: { x: 24, y: 24, w: 14, h: 13 }, shape: 'round', cut: 0, tint: '#4FA3D1',
      deco: { floor: 'grate', wall: ['pipe', 'gauge', 'lamp', 'pipe', 'switch'], items: [['hose', 2, 10], ['spill', 6, 10], ['bucket', 12, 10]] },
      props: [
        { kind: 'channel', x: 2, y: 2, w: 8, h: 1, solid: true },
        { kind: 'channel', x: 1, y: 4, w: 9, h: 1, solid: true },
        { kind: 'channel', x: 3, y: 10, w: 5, h: 1, solid: true },
        { kind: 'tank', x: 10, y: 2, w: 2, h: 2, solid: true },
      ],
      stations: { 'gh_compost_feed:1': [11, 5], 'gh_hydro_level:0': [4, 8] },
    },
    {
      id: 'gh_atrium', rect: { x: 44, y: 26, w: 20, h: 18 }, shape: 'round', cut: 0, tint: '#7FC9A0',
      deco: { floor: 'stone', wall: ['vine', 'lamp', 'window', 'vine', 'board', 'lamp'], items: [['petals', 4, 6, 2, 2], ['leaves', 14, 13, 2, 1], ['watercan', 15, 5], ['basket', 3, 12]] },
      props: [
        { kind: 'flowerbed', x: 5, y: 2, w: 3, h: 1, solid: true, color: 'gold' },
        { kind: 'flowerbed', x: 12, y: 15, w: 3, h: 1, solid: true, color: 'pink' },
        { kind: 'plant', x: 15, y: 3, w: 1, h: 1, solid: true },
        { kind: 'plant', x: 3, y: 13, w: 1, h: 1, solid: true },
        { kind: 'bench', x: 17, y: 10, w: 1, h: 3, solid: true },
      ],
      stations: { 'gh_fountain:0': [11, 2] },
    },
    {
      id: 'gh_pond', rect: { x: 70, y: 24, w: 15, h: 16 }, shape: 'round', cut: 0, tint: '#4FB8B0',
      deco: { floor: 'moss', wall: ['vine', 'lamp', 'window', 'vine'], items: [['stones', 2, 12, 3, 1], ['frog', 11, 12], ['leaves', 11, 4, 2, 1]] },
      props: [
        { kind: 'pond', x: 5, y: 2, w: 5, h: 4, solid: true },
        { kind: 'reeds', x: 10, y: 3, w: 1, h: 3, solid: true },
        { kind: 'bench', x: 5, y: 13, w: 3, h: 1, solid: true },
      ],
      stations: { 'gh_pond_level:0': [7, 9] },
    },
    {
      id: 'gh_carniv', rect: { x: 90, y: 26, w: 14, h: 14 }, shape: 'round', cut: 0, tint: '#B5534A',
      deco: { floor: 'soil', edge: 'hazard', wall: ['vine', 'sign', 'lamp', 'vine', 'firstaid'], items: [['bones', 6, 11], ['leaves', 3, 4, 2, 2], ['bucket', 11, 10]] },
      props: [
        { kind: 'flytrap', x: 3, y: 8, w: 3, h: 3, solid: true },
        { kind: 'flytrap', x: 9, y: 2, w: 3, h: 3, solid: true },
        { kind: 'flytrap', x: 9, y: 8, w: 2, h: 2, solid: true },
      ],
      stations: { 'gh_carniv_feed:0': [6, 4], 'gh_carniv_trim:0': [8, 11] },
    },

    /* ── 아래 ── */
    {
      id: 'gh_fungi', rect: { x: 7, y: 48, w: 16, h: 13 }, shape: 'round', cut: 0, tint: '#9A6FD1',
      deco: { floor: 'moss', dark: true, wall: ['rootwall', 'lamp', 'rootwall', 'sign'], items: [['spores', 4, 3, 3, 2], ['stones', 10, 10, 2, 1], ['basket', 13, 6]] },
      props: [
        { kind: 'mushroom', x: 3, y: 6, w: 2, h: 2, solid: true },
        { kind: 'mushroom', x: 11, y: 2, w: 2, h: 2, solid: true },
        { kind: 'mushroom', x: 9, y: 7, w: 1, h: 1, solid: true },
        { kind: 'log', x: 4, y: 10, w: 4, h: 1, solid: true },
      ],
      stations: { 'gh_fungi_prune:0': [7, 4] },
    },
    {
      id: 'gh_compost', rect: { x: 28, y: 50, w: 12, h: 10 }, shape: 'round', cut: 0, tint: '#8F6A45',
      deco: { floor: 'soil', wall: ['shelf', 'lamp', 'tools', 'sign'], items: [['sack', 2, 7], ['spill', 6, 7], ['watercan', 9, 2]] },
      props: [
        { kind: 'compost', x: 1, y: 1, w: 2, h: 2, solid: true },
        { kind: 'compost', x: 8, y: 1, w: 3, h: 2, solid: true },
        { kind: 'barrel', x: 1, y: 7, w: 1, h: 1, solid: true },
      ],
      stations: { 'gh_compost_feed:0': [5, 5] },
    },
    {
      id: 'gh_shed', rect: { x: 44, y: 52, w: 12, h: 10 }, shape: 'round', cut: 0, tint: '#B08A5A',
      deco: { floor: 'deck', wall: ['tools', 'shelf', 'lamp', 'tools', 'clipboard'], items: [['sack', 1, 7], ['sack', 2, 8], ['hose', 7, 7], ['boots', 10, 4], ['bucket', 4, 4]] },
      props: [
        { kind: 'locker', x: 2, y: 1, w: 3, h: 1, solid: true },
        { kind: 'crate', x: 9, y: 7, w: 2, h: 2, solid: true, color: 'green' },
        { kind: 'cart', x: 9, y: 1, w: 2, h: 1, solid: true },
      ],
      stations: { 'gh_shed_sort:0': [5, 2], 'gh_shed_hose:0': [6, 7] },
    },
    {
      id: 'gh_air', rect: { x: 62, y: 49, w: 13, h: 12 }, shape: 'round', cut: 0, tint: '#8FA3B5',
      deco: { floor: 'grate', edge: 'hazard', wall: ['vent', 'gauge', 'lamp', 'pipe', 'vent'], items: [['cables', 2, 9, 4], ['cone', 10, 9], ['spores', 7, 9, 2, 1]] },
      props: [
        { kind: 'fan', x: 2, y: 2, w: 3, h: 3, solid: true },
        { kind: 'fan', x: 9, y: 6, w: 3, h: 3, solid: true },
        { kind: 'pipe', x: 1, y: 6, w: 6, h: 1 },
      ],
      stations: { 'gh_air_purge:0': [6, 3] },
      sabotage: { gh_spores: [6, 8] }, // 포자 위기 수리(덕트 배관)
    },
  ],

  vents: [
    { id: 'gv_canopy', room: 'gh_canopy', at: [4, 4], links: ['gv_nursery', 'gv_fungi'] },
    { id: 'gv_nursery', room: 'gh_nursery', at: [10, 6], links: ['gv_canopy', 'gv_fungi'] },
    { id: 'gv_fungi', room: 'gh_fungi', at: [12, 9], links: ['gv_canopy', 'gv_nursery'] },
    { id: 'gv_pollen', room: 'gh_pollen', at: [12, 9], links: ['gv_lab', 'gv_vault'] },
    { id: 'gv_lab', room: 'gh_lab', at: [9, 9], links: ['gv_pollen', 'gv_vault'] },
    { id: 'gv_vault', room: 'gh_vault', at: [7, 8], links: ['gv_pollen', 'gv_lab'] },
    { id: 'gv_pond', room: 'gh_pond', at: [11, 11], links: ['gv_carniv', 'gv_air'] },
    { id: 'gv_carniv', room: 'gh_carniv', at: [6, 7], links: ['gv_pond', 'gv_air'] },
    { id: 'gv_air', room: 'gh_air', at: [10, 2], links: ['gv_pond', 'gv_carniv'] },
    { id: 'gv_hydro', room: 'gh_hydro', at: [2, 6], links: ['gv_compost'] },
    { id: 'gv_compost', room: 'gh_compost', at: [2, 5], links: ['gv_hydro'] },
  ],

  doorRooms: ['gh_lab', 'gh_vault', 'gh_fungi'],

  corridors: [
    // 중앙 돔에서
    { id: 'atrium-lights', x: 53, y: 16, w: 4, h: 11 },
    { id: 'atrium-hydro', x: 37, y: 31, w: 8, h: 4 },
    { id: 'atrium-pond', x: 63, y: 31, w: 8, h: 4 },
    { id: 'atrium-shed', x: 49, y: 43, w: 4, h: 10 },
    // 위
    { id: 'canopy-pollen', x: 24, y: 9, w: 7, h: 3 },
    { id: 'pollen-lights', x: 45, y: 10, w: 6, h: 3 },
    { id: 'lights-lab', x: 60, y: 10, w: 5, h: 3 },
    { id: 'lab-vault', x: 77, y: 9, w: 8, h: 3 },
    { id: 'vault-carniv', x: 91, y: 16, w: 3, h: 12 },
    // 왼쪽
    { id: 'canopy-nursery', x: 13, y: 18, w: 3, h: 5 },
    { id: 'canopy-nursery-b', x: 10, y: 20, w: 4, h: 7 },
    { id: 'nursery-hydro', x: 17, y: 30, w: 8, h: 4 },
    { id: 'nursery-fungi', x: 10, y: 40, w: 3, h: 5 },
    { id: 'nursery-fungi-b', x: 12, y: 43, w: 3, h: 6 },
    { id: 'hydro-compost', x: 31, y: 36, w: 3, h: 8 },
    { id: 'hydro-compost-b', x: 33, y: 41, w: 3, h: 10 }, // 덩굴처럼 한 번 휘는 흙길
    // 오른쪽
    { id: 'pond-carniv', x: 84, y: 30, w: 7, h: 3 },
    { id: 'pond-south', x: 76, y: 39, w: 3, h: 8 },
    { id: 'air-link', x: 70, y: 44, w: 9, h: 3 },
    { id: 'air-north', x: 70, y: 44, w: 3, h: 6 },
    // 아래
    { id: 'fungi-compost', x: 22, y: 53, w: 7, h: 3 },
    { id: 'compost-shed', x: 39, y: 54, w: 6, h: 3 },
    { id: 'shed-air', x: 55, y: 54, w: 8, h: 3 },
  ],
};
