// 사막 기지 맵 레이아웃 — 사람이 직접 고치는 순수 데이터. (단위: 타일, 1타일 = 32px) 형식은 shipLayout.js 머리 주석과 같다.
//
//  붉은 모래 행성의 전초기지. 왼쪽 위 = 기지 건물(hull 안 — 공기 있음), 오른쪽과 아래 = 바깥 모래밭(hull 밖 — 산소통 시간 제한).
//  밖으로 걸어 나가는 문은 없다: 산소 장비실의 에어록(airlocks)에서 산소통을 끼우면(미니게임) 해치로 나가고,
//  바깥 해치 앞에서 짧은 작업을 해야 다시 들어온다(server/systems/air.js). 바깥 장소 6곳은 모래밭 위 작업장이다.
//
//   숙소 ─ 식당 ─ 의무실 ─ [산소 장비실] ═해치═▶ 펌프장   태양광 단지
//    │             │                 (모래밭)
//   발전실 ─ 정수 ─ [관제 센터]                      기상 레이더
//    │                        ~~~~~~~~~~~~~~~~
//   탐사차 차고              채굴장     추락선 잔해      발굴 현장
//
// 바깥: outdoorOutsideHull = true → hull 밖 바닥이 전부 바깥(공기 없음). sand = 넓은 모래밭(복도와 같은 HALL),
// rocks = 모래밭의 바위·절벽(벽). 바깥 장소는 theme(themeDesert.js)의 outdoor: true.
// airlocks: [{ id, room, station: [방 기준 x, y] 산소통 끼우는 곳, hatch: [방 기준 x, y, h] 안쪽 해치(동쪽 벽에 붙은 고체 소품),
//   outside: [x, y] 바깥 해치 앞(절대, 다시 들어가는 작업 지점), outHatch: [x, y, h] 바깥 해치(절대, 선체 벽 바깥 면) }]
// 고친 뒤 `npm run validate-map`.

export default {
  id: 'desert',
  name: '사막 기지',
  look: 'desert',
  width: 124,
  height: 78,
  hubRoomId: 'ds_hub',
  emergency: { x: 62, y: 39 },
  emergencyTable: [60, 37, 4, 4],
  outdoorOutsideHull: true,
  practiceRooms: ['ds_mess', 'ds_power', 'ds_garage', 'ds_solar', 'ds_wreck', 'ds_mine'],

  // 기지 건물 외곽(시계 방향). 밖은 모래밭
  hull: [
    [3, 4], [26, 4], [27, 6], [45, 6], [46, 8], [63, 8], [65, 12], [73, 12], [73, 48], [38, 48], [38, 71], [3, 71],
  ],

  rooms: [
    /* ── 기지 ── */
    {
      id: 'ds_quarters', rect: { x: 6, y: 6, w: 16, h: 12 }, cut: 0, tint: '#C99A6B',
      deco: { floor: 'carpet', wall: ['poster', 'lamp', 'shelf', 'clock', 'lamp', 'calendar'], items: [['boots', 6, 9], ['rug', 6, 4, 3, 2], ['helmet', 13, 9], ['books', 2, 9]] },
      props: [
        { kind: 'bunk', x: 1, y: 1, w: 2, h: 3, solid: true },
        { kind: 'bunk', x: 4, y: 1, w: 2, h: 3, solid: true },
        { kind: 'bunk', x: 10, y: 1, w: 2, h: 3, solid: true },
        { kind: 'locker', x: 12, y: 8, w: 3, h: 1, solid: true },
        { kind: 'plant', x: 14, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'ds_bunk_vent:0': [8, 6] },
    },
    {
      id: 'ds_mess', rect: { x: 28, y: 8, w: 15, h: 12 }, cut: 0, tint: '#D08A4E',
      deco: { floor: 'tile', wall: ['shelf', 'coffee', 'lamp', 'vending', 'clock', 'poster'], items: [['chair', 2, 3], ['chair', 6, 3], ['chair', 9, 3], ['chair', 13, 3], ['chair', 2, 6], ['chair', 6, 6], ['chair', 9, 6], ['bin', 1, 10], ['mug', 4, 10]] },
      props: [
        { kind: 'console', x: 6, y: 0, w: 5, h: 1, solid: true },
        { kind: 'table', x: 3, y: 4, w: 3, h: 2, solid: true },
        { kind: 'table', x: 10, y: 4, w: 3, h: 2, solid: true },
        { kind: 'watertank', x: 12, y: 9, w: 2, h: 2, solid: true },
      ],
      stations: { 'ds_ration:0': [7, 7] },
    },
    {
      id: 'ds_med', rect: { x: 48, y: 10, w: 12, h: 10 }, cut: 0, tint: '#5FB8A6',
      deco: { floor: 'tile', wall: ['cross', 'screen', 'firstaid', 'lamp', 'shelf'], items: [['ivstand', 3, 4], ['scale', 9, 7], ['bin', 1, 7]] },
      props: [
        { kind: 'bed', x: 1, y: 1, w: 2, h: 3, solid: true },
        { kind: 'bed', x: 4, y: 1, w: 2, h: 3, solid: true },
        { kind: 'console', x: 9, y: 2, w: 2, h: 2, solid: true },
      ],
      stations: { 'ds_med_spin:0': [6, 6] },
    },
    {
      id: 'ds_power', rect: { x: 6, y: 30, w: 14, h: 14 }, cut: 0, tint: '#C2B04A',
      deco: { floor: 'grate', edge: 'hazard', wall: ['gauge', 'cable', 'lamp', 'switch', 'extinguisher'], items: [['cables', 3, 10, 4], ['toolbox', 9, 10], ['cone', 11, 6]] },
      props: [
        { kind: 'generator', x: 2, y: 6, w: 4, h: 3, solid: true },
        { kind: 'generator', x: 8, y: 6, w: 3, h: 3, solid: true },
        { kind: 'barrel', x: 1, y: 10, w: 1, h: 1, solid: true },
      ],
      stations: { 'ds_power_fuse:0': [3, 0], 'ds_solar_link:1': [7, 11] },
      sabotage: { ds_blackout: [9, 0] }, // 기지 정전 수리(퓨즈함, 벽)
    },
    {
      id: 'ds_water', rect: { x: 27, y: 33, w: 13, h: 12 }, cut: 0, tint: '#4F9BD1',
      deco: { floor: 'grate', wall: ['pipe', 'gauge', 'lamp', 'pipe', 'clipboard'], items: [['hose', 3, 9], ['spill', 7, 9], ['bucket', 10, 3]] },
      props: [
        { kind: 'watertank', x: 1, y: 1, w: 3, h: 3, solid: true },
        { kind: 'watertank', x: 8, y: 1, w: 3, h: 3, solid: true },
        { kind: 'pipe', x: 1, y: 6, w: 10, h: 1 },
      ],
      stations: { 'ds_water_crank:0': [5, 3] },
    },
    {
      id: 'ds_hub', rect: { x: 53, y: 32, w: 18, h: 14 }, cut: 3, tint: '#C98A55',
      deco: { floor: 'plate', wall: ['window', 'screen', 'lamp', 'screen', 'window', 'board'], items: [['mat', 15, 6, 2, 2], ['bin', 2, 4], ['papers', 3, 10], ['helmet', 15, 11]] },
      pillars: [[2, 10, 1, 1]],
      props: [
        { kind: 'console', x: 6, y: 0, w: 4, h: 1, solid: true },
        { kind: 'radio', x: 14, y: 1, w: 2, h: 1, solid: true },
        { kind: 'crate', x: 1, y: 10, w: 1, h: 1, solid: true, color: 'orange' },
      ],
      stations: { 'ds_hub_signal:0': [11, 2], 'ds_wreck_data:1': [5, 11] },
    },
    {
      id: 'ds_garage', rect: { x: 14, y: 54, w: 20, h: 14 }, cut: 0, tint: '#B07A50',
      deco: { floor: 'lanes', edge: 'hazard', wall: ['tools', 'lamp', 'rack', 'sign', 'tools', 'extinguisher'], items: [['spill', 9, 10], ['toolbox', 15, 3], ['tape', 3, 11, 5], ['tire', 17, 10], ['cone', 2, 4]] },
      props: [
        { kind: 'rover', x: 5, y: 3, w: 5, h: 4, solid: true },
        { kind: 'crate', x: 17, y: 10, w: 2, h: 2, solid: true, color: 'orange' },
        { kind: 'barrel', x: 1, y: 8, w: 1, h: 1, solid: true },
      ],
      stations: { 'ds_rover_route:0': [12, 2], 'ds_ore_haul:1': [10, 10] },
    },

    {
      id: 'ds_suit', rect: { x: 62, y: 17, w: 10, h: 10 }, cut: 0, tint: '#6FA8C9',
      deco: { floor: 'grate', edge: 'hazard', wall: ['suits', 'gauge', 'lamp', 'suits', 'sign'], items: [['helmet', 1, 8], ['boots', 3, 8], ['hose', 5, 1], ['mat', 6, 3, 2, 3]] },
      props: [
        { kind: 'locker', x: 0, y: 1, w: 1, h: 3, solid: true },
        { kind: 'o2rack', x: 2, y: 0, w: 3, h: 1, solid: true },
      ],
      stations: { 'ds_suit_charge:0': [2, 5] },
    },

    /* ── 바깥 ── */
    {
      id: 'ds_pump', rect: { x: 78, y: 6, w: 12, h: 10 }, cut: 0, tint: '#7FA0B5',
      deco: { floor: 'sandpad', wall: [], items: [['bucket', 2, 7], ['hose', 8, 7], ['stones', 9, 2, 2, 1]] },
      props: [
        { kind: 'well', x: 4, y: 2, w: 3, h: 3, solid: true },
        { kind: 'pumpjack', x: 8, y: 4, w: 2, h: 2, solid: true },
      ],
      stations: { 'ds_pump_crank:0': [5, 6] },
    },
    {
      id: 'ds_solar', rect: { x: 96, y: 4, w: 22, h: 16 }, cut: 0, tint: '#4F7FD1',
      deco: { floor: 'sandpad', wall: [], items: [['cables', 3, 13, 6], ['cables', 13, 13, 6], ['crate', 19, 12]] },
      props: [
        { kind: 'solarpanel', x: 2, y: 2, w: 5, h: 2, solid: true },
        { kind: 'solarpanel', x: 9, y: 2, w: 5, h: 2, solid: true },
        { kind: 'solarpanel', x: 16, y: 2, w: 4, h: 2, solid: true },
        { kind: 'solarpanel', x: 2, y: 8, w: 5, h: 2, solid: true },
        { kind: 'solarpanel', x: 13, y: 8, w: 5, h: 2, solid: true },
      ],
      stations: { 'ds_solar_link:0': [9, 6], 'ds_solar_aim:0': [10, 12] },
    },
    {
      id: 'ds_radar', rect: { x: 104, y: 30, w: 15, h: 14 }, cut: 0, tint: '#D1D1D1',
      deco: { floor: 'sandpad', wall: [], items: [['cables', 2, 11, 4], ['stones', 12, 12, 2, 1]] },
      props: [
        { kind: 'radar', x: 5, y: 2, w: 4, h: 4, solid: true },
        { kind: 'console', x: 11, y: 3, w: 2, h: 1, solid: true },
      ],
      stations: { 'ds_radar_tune:0': [7, 8] },
      sabotage: { ds_storm: [3, 9] }, // 모래폭풍 수리(방풍 셔터)
    },
    {
      id: 'ds_wreck', rect: { x: 80, y: 50, w: 18, h: 13 }, cut: 0, tint: '#8A93A3',
      deco: { floor: 'sandpad', wall: [], items: [['scrap', 3, 9, 2, 1], ['scrap', 13, 3, 2, 1], ['cables', 7, 10, 3]] },
      props: [
        { kind: 'wreck', x: 4, y: 3, w: 7, h: 4, solid: true },
        { kind: 'wing', x: 12, y: 7, w: 4, h: 2, solid: true },
      ],
      stations: { 'ds_wreck_data:0': [8, 9] },
    },
    {
      id: 'ds_dig', rect: { x: 104, y: 56, w: 16, h: 15 }, cut: 0, tint: '#C97D4A',
      deco: { floor: 'sandpad', wall: [], items: [['rope', 2, 2, 6, 1], ['rope', 2, 2, 1, 8], ['basket', 12, 11], ['bones', 6, 11]] },
      props: [
        { kind: 'ruin', x: 4, y: 4, w: 2, h: 2, solid: true },
        { kind: 'ruin', x: 10, y: 4, w: 2, h: 2, solid: true },
        { kind: 'ruin', x: 7, y: 8, w: 2, h: 1, solid: true },
        { kind: 'tent', x: 12, y: 1, w: 3, h: 2, solid: true },
      ],
      stations: { 'ds_dig_brush:0': [7, 5], 'ds_dig_weigh:0': [4, 11] },
    },
    {
      id: 'ds_mine', rect: { x: 48, y: 62, w: 16, h: 11 }, cut: 0, tint: '#B5534A',
      deco: { floor: 'sandpad', wall: [], items: [['ore', 2, 8, 2, 1], ['ore', 12, 2, 2, 1], ['helmet', 6, 9]] },
      props: [
        { kind: 'orepile', x: 2, y: 2, w: 3, h: 3, solid: true },
        { kind: 'minecart', x: 10, y: 6, w: 2, h: 1, solid: true },
        { kind: 'drill', x: 13, y: 7, w: 2, h: 2, solid: true },
      ],
      stations: { 'ds_ore_haul:0': [7, 3], 'ds_mine_route:0': [6, 8] },
    },
  ],

  vents: [
    { id: 'dv_quarters', room: 'ds_quarters', at: [2, 9], links: ['dv_mess', 'dv_med'] },
    { id: 'dv_mess', room: 'ds_mess', at: [12, 2], links: ['dv_quarters', 'dv_med'] },
    { id: 'dv_med', room: 'ds_med', at: [2, 7], links: ['dv_quarters', 'dv_mess'] },
    { id: 'dv_power', room: 'ds_power', at: [2, 9], links: ['dv_water', 'dv_garage'] },
    { id: 'dv_water', room: 'ds_water', at: [10, 9], links: ['dv_power', 'dv_garage'] },
    { id: 'dv_garage', room: 'ds_garage', at: [3, 2], links: ['dv_power', 'dv_water'] },
    // 바깥 모래 굴(땅굴)
    { id: 'dv_pump', room: 'ds_pump', at: [1, 1], links: ['dv_solar', 'dv_radar'] },
    { id: 'dv_solar', room: 'ds_solar', at: [19, 6], links: ['dv_pump', 'dv_radar'] },
    { id: 'dv_radar', room: 'ds_radar', at: [12, 10], links: ['dv_pump', 'dv_solar'] },
    { id: 'dv_wreck', room: 'ds_wreck', at: [15, 11], links: ['dv_dig', 'dv_mine'] },
    { id: 'dv_dig', room: 'ds_dig', at: [13, 7], links: ['dv_wreck', 'dv_mine'] },
    { id: 'dv_mine', room: 'ds_mine', at: [13, 2], links: ['dv_wreck', 'dv_dig'] },
  ],

  doorRooms: ['ds_quarters', 'ds_med', 'ds_water'],

  // 에어록: 산소 장비실 동쪽 벽의 해치 ↔ 바깥 모래밭
  airlocks: [
    { id: 'ds_lock', room: 'ds_suit', station: [8, 4], hatch: [9, 3, 3], outside: [75, 21], outHatch: [73, 20, 3] },
  ],

  // 바깥 모래밭의 바위·절벽(벽) — 시야를 끊고 길을 고르지 않게
  rocks: [
    [78, 26, 4, 3], [88, 25, 4, 6], [96, 34, 4, 3], [84, 42, 5, 3], [100, 46, 3, 4], [110, 47, 6, 3],
    [92, 40, 3, 3], [118, 22, 3, 6], [70, 56, 4, 3], [56, 52, 3, 3], [44, 52, 3, 2], [96, 66, 4, 4],
    [88, 68, 4, 5], [67, 68, 4, 3], [76, 63, 3, 3], [94, 12, 2, 5], [84, 30, 2, 2],
  ],

  corridors: [
    // 기지
    { id: 'hub-med', x: 55, y: 19, w: 4, h: 14 },
    { id: 'hub-water', x: 39, y: 37, w: 15, h: 4 },
    { id: 'water-power', x: 19, y: 36, w: 9, h: 4 },
    { id: 'power-quarters', x: 10, y: 17, w: 3, h: 14 },
    { id: 'quarters-mess', x: 21, y: 10, w: 8, h: 3 },
    { id: 'mess-med', x: 42, y: 14, w: 7, h: 3 },
    { id: 'power-garage', x: 15, y: 43, w: 3, h: 12 },
    { id: 'med-suit', x: 59, y: 21, w: 3, h: 4 },
    // 바깥 모래밭(넓은 바닥)
    { id: 'sand-east', x: 73, y: 2, w: 49, h: 74 },
    { id: 'sand-south', x: 39, y: 49, w: 34, h: 27 },
  ],
};
