// 우주선 맵 레이아웃 — 사람이 직접 고치는 순수 데이터. (단위: 타일, 1타일 = 32px)
//
//  선체 실루엣(hull): 왼쪽 = 선미(엔진), 오른쪽 = 뾰족한 선수(함교). 위·아래가 일부러 비대칭이다.
//    위: 큰 날개(반응로) + 통신 탑이 위로 솟음      아래: 짧은 날개(연료 저장고) + 에어록 포드가 아래로 튀어나옴
//
//            반응로         통신탑
//          ╱‾‾‾‾‾‾╲  전력실  승무원식당  ┌┐  관측라운지
//   엔진룸 ─ 보안실 ─ [중앙 허브] ═══════════════ 함교 ▶
//          ╲______╱  산소   화물칸   의무실  무기고
//          연료 저장고                    └에어록
//
// 수정 방법
//  - hull: 선체 외곽 다각형(타일 좌표, 시계 방향). 안쪽 빈 공간은 선체 철판(벽)으로 칠해진다. 방·복도는 전부 선체 안에 있어야 한다
//  - rooms[].rect: 방 바닥 직사각형 {x, y, w, h}. cut = 모서리 깎기(타일 수)
//  - rooms[].pillars: 방 안 기둥(벽) — 방 기준 상대 좌표 [x, y, w, h]
//  - rooms[].props: 소품 — 방 기준 상대 좌표. solid: true면 통과 불가(시야는 통과)
//      색 있는 소품: plant(화분) · planter(화단) · crate(상자, color: 'orange'|'blue'|'green') · barrel(드럼통) · tank(배양 탱크)
//  - rooms[].stations: 미션 단계 지점 { "<missionId>:<stepIndex>": [x, y] } (방 기준 상대 타일).
//      theme.js의 모든 미션 단계마다 정확히 하나, 그 단계의 roomId 방 안에 있어야 한다. 지점은 밟고 지나갈 수 있다(막지 않음)
//  - rooms[].deco: 표시 전용 꾸밈(충돌·검증과 무관) { floor: 'hex'|'grate'|'tile'|'carpet'|'plate'|'circuit'|'lanes',
//      edge?: 'hazard'(벽 쪽 경고 줄무늬), wall: ['lamp'|'screen'|'pipe'|'gauge'|'vent'|'sign'|'shelf'|'window'|'rack'|'cross'|'cable', ...] }
//      색은 방 tint를 옅게 쓰고 나머지는 토큰. 전체 지도·미니맵에는 그리지 않는다
//      wall에는 생활 소품도 걸 수 있다: clock|poster|extinguisher|board|switch|calendar|coffee|chart|tools|intercom|firstaid|suits|clipboard|vending
//      items: 바닥 생활 소품 [kind, x, y, w?, h?] (방 기준 타일) — rug|cables|drain|papers|mug|toolbox|tray|chair|seat|stool|ivstand|bin|cone|
//      bucket|helmet|bottles|cart|pallet|spill|mat|books|boots|hose|tape|scale. 미션 지점·벤트·고체 소품과 겹치면 클라가 알아서 뺀다(client/js/render/mapDecor.js)
//  - corridors: 복도 직사각형(절대 좌표). 방과 겹치게 그어 연결한다. 폭은 최소 3
//  - vents: 벤트 { id, room, at: [x, y](방 기준 상대 타일), links: [연결된 벤트 id] }. 연결은 양방향으로 적는다(검증 ⑦).
//      벤트는 직업 속성 canVent가 true인 직업(마피아·기계공)만 쓴다. 밟고 지나갈 수 있다
//  - rooms[].sabotage: 사보타주 수리 지점 { power|oxygen: [x, y] } (방 기준 상대 타일, shared/constants.js SABOTAGE.CRISES의 roomId 방)
//  - doorRooms: 문 사보타주를 걸 수 있는 방. 출입구 타일은 자동 계산(방 바닥에 붙은 복도 타일)
//  - 고친 뒤 `npm run validate-map` 으로 검증 (도달 가능성, 벽 위 오브젝트, 통로 폭, 선체 밖 바닥 등)

export default {
  id: 'ship',
  name: '우주선',
  width: 100,
  height: 64,
  hubRoomId: 'hub',
  emergency: { x: 50, y: 32 }, // 긴급 버튼(원형 테이블 중심). 맵 정중앙
  emergencyTable: [48, 30, 4, 4], // 테이블 충돌 영역 [x, y, w, h]

  hull: [
    // 선수(오른쪽 끝) → 위쪽 외곽 → 선미 → 아래쪽 외곽
    [99, 32], [95, 24], [89, 21], [87, 9], [73, 9], [73, 2], [59, 2], [58, 5], [42, 5], [41, 7],
    [28, 7], [27, 2], [10, 2], [7, 9], [8, 20], [1, 22], [1, 42], [7, 43], [7, 59], [24, 59],
    [25, 57], [37, 57], [38, 60], [58, 60], [58, 55], [62, 55], [62, 63], [75, 63], [75, 54],
    [87, 53], [88, 42], [95, 40],
  ],

  rooms: [
    /* ── 위 ── */
    {
      id: 'reactor', rect: { x: 12, y: 4, w: 14, h: 13 }, cut: 3, tint: '#B5843E',
      deco: { floor: 'hex', edge: 'hazard', wall: ['gauge', 'pipe', 'lamp', 'sign', 'extinguisher', 'clipboard'], items: [['tape', 5, 8, 4], ['cables', 3, 11, 4], ['toolbox', 11, 7], ['bin', 12, 5], ['helmet', 8, 11]] },
      props: [
        { kind: 'reactor', x: 5, y: 4, w: 4, h: 4, solid: true },
        { kind: 'console', x: 2, y: 1, w: 3, h: 1, solid: true },
        { kind: 'console', x: 9, y: 1, w: 3, h: 1, solid: true },
        { kind: 'pipe', x: 1, y: 10, w: 12, h: 1 },
        { kind: 'barrel', x: 11, y: 9, w: 1, h: 1, solid: true },
      ],
      stations: { 'reactor_coolant:0': [3, 8], 'reactor_core:0': [10, 6] },
    },
    {
      id: 'power', rect: { x: 29, y: 9, w: 12, h: 11 }, cut: 2, tint: '#9AAE4A',
      deco: { floor: 'grate', wall: ['gauge', 'vent', 'lamp', 'cable', 'switch', 'tools'], items: [['toolbox', 4, 5], ['cables', 4, 3, 3], ['cone', 2, 6], ['spill', 6, 7]] },
      props: [
        { kind: 'locker', x: 2, y: 0, w: 3, h: 1, solid: true },
        { kind: 'locker', x: 7, y: 0, w: 3, h: 1, solid: true },
        { kind: 'tank', x: 8, y: 6, w: 3, h: 3, solid: true },
        { kind: 'plant', x: 1, y: 3, w: 1, h: 1, solid: true },
        { kind: 'pipe', x: 1, y: 9, w: 6, h: 1 },
      ],
      stations: { 'power_reroute:0': [5, 0] },
      sabotage: { power: [10, 3] }, // 사보타주 수리 지점(전력 복구)
    },
    {
      id: 'galley', rect: { x: 44, y: 7, w: 14, h: 12 }, cut: 2, tint: '#C2734A',
      deco: { floor: 'tile', wall: ['shelf', 'lamp', 'coffee', 'vending', 'shelf', 'clock', 'poster'], items: [['chair', 1, 4], ['chair', 5, 3], ['chair', 1, 7], ['chair', 5, 8], ['chair', 8, 4], ['chair', 12, 3], ['chair', 8, 7], ['chair', 12, 8], ['bin', 12, 10], ['mat', 5, 11, 2, 1], ['spill', 6, 7]] },
      props: [
        { kind: 'console', x: 4, y: 0, w: 6, h: 1, solid: true },
        { kind: 'table', x: 2, y: 3, w: 3, h: 2, solid: true },
        { kind: 'table', x: 9, y: 3, w: 3, h: 2, solid: true },
        { kind: 'table', x: 2, y: 7, w: 3, h: 2, solid: true },
        { kind: 'table', x: 9, y: 7, w: 3, h: 2, solid: true },
        { kind: 'plant', x: 12, y: 1, w: 1, h: 1, solid: true },
        { kind: 'plant', x: 1, y: 10, w: 1, h: 1, solid: true },
      ],
      stations: { 'water_recycle:0': [7, 5], 'galley_ration:0': [3, 0] },
    },
    {
      id: 'comms', rect: { x: 61, y: 4, w: 10, h: 10 }, cut: 2, tint: '#4A9AC2',
      deco: { floor: 'circuit', wall: ['screen', 'screen', 'lamp', 'cable', 'intercom', 'chart'], items: [['stool', 7, 2], ['cables', 1, 4, 4], ['books', 2, 7], ['papers', 8, 5]] },
      props: [
        { kind: 'antenna', x: 1, y: 1, w: 3, h: 2, solid: true },
        { kind: 'console', x: 6, y: 1, w: 3, h: 1, solid: true },
        { kind: 'crate', x: 7, y: 7, w: 1, h: 1, solid: true, color: 'blue' },
      ],
      stations: { 'antenna_align:0': [5, 5], 'route_update:1': [2, 0] },
    },
    {
      id: 'lounge', rect: { x: 72, y: 11, w: 13, h: 9 }, cut: 3, tint: '#6A7FD0',
      deco: { floor: 'carpet', wall: ['window', 'lamp', 'window', 'shelf', 'poster', 'clock'], items: [['rug', 4, 2, 4, 3], ['mug', 8, 6], ['stool', 5, 7], ['books', 10, 7], ['seat', 3, 3]] },
      props: [
        { kind: 'window', x: 3, y: 0, w: 7, h: 1 },
        { kind: 'bench', x: 2, y: 3, w: 1, h: 4, solid: true },
        { kind: 'screen', x: 9, y: 3, w: 2, h: 2, solid: true },
        { kind: 'plant', x: 11, y: 5, w: 1, h: 1, solid: true },
        { kind: 'plant', x: 4, y: 7, w: 1, h: 1, solid: true },
      ],
      stations: { 'asteroid_scan:0': [6, 5] },
    },

    /* ── 가운데 ── */
    {
      id: 'engine', rect: { x: 3, y: 24, w: 13, h: 16 }, cut: 3, tint: '#C25A4A',
      deco: { floor: 'grate', edge: 'hazard', wall: ['pipe', 'gauge', 'vent', 'pipe', 'tools', 'extinguisher'], items: [['toolbox', 9, 8], ['tape', 4, 7, 6], ['hose', 9, 13], ['spill', 10, 3], ['cone', 4, 14], ['boots', 11, 9]] },
      props: [
        { kind: 'engine', x: 1, y: 3, w: 3, h: 4, solid: true },
        { kind: 'engine', x: 1, y: 9, w: 3, h: 4, solid: true },
        { kind: 'pipe', x: 4, y: 5, w: 6, h: 1 },
        { kind: 'pipe', x: 4, y: 11, w: 6, h: 1 },
        { kind: 'barrel', x: 6, y: 14, w: 1, h: 1, solid: true },
        { kind: 'barrel', x: 7, y: 14, w: 1, h: 1, solid: true },
      ],
      stations: { 'thruster_tune:0': [7, 0], 'fuel_transfer:1': [4, 0] },
    },
    {
      id: 'security', rect: { x: 21, y: 26, w: 12, h: 12 }, cut: 2, tint: '#8A5AC2',
      deco: { floor: 'plate', wall: ['screen', 'screen', 'lamp', 'sign', 'clipboard', 'intercom'], items: [['chair', 3, 1], ['chair', 6, 1], ['chair', 5, 6], ['mug', 7, 5], ['papers', 5, 8], ['bin', 10, 2]] },
      props: [
        { kind: 'screen', x: 2, y: 0, w: 6, h: 1, solid: true },
        { kind: 'table', x: 4, y: 4, w: 3, h: 2, solid: true },
        { kind: 'locker', x: 1, y: 10, w: 2, h: 1, solid: true },
        { kind: 'plant', x: 10, y: 9, w: 1, h: 1, solid: true },
      ],
      stations: { 'camera_reboot:0': [8, 8], 'security_wiring:0': [9, 3] },
    },
    {
      id: 'hub', rect: { x: 40, y: 24, w: 20, h: 16 }, cut: 3, tint: '#C29A4A',
      deco: { floor: 'plate', wall: ['lamp', 'sign', 'screen', 'window', 'clock', 'board', 'poster'], items: [['mat', 8, 15, 2, 1], ['bin', 1, 5], ['papers', 2, 9], ['cone', 17, 13], ['seat', 5, 1], ['bin', 18, 5]] },
      pillars: [[4, 3, 1, 1], [15, 12, 2, 1]],
      props: [
        { kind: 'console', x: 4, y: 0, w: 3, h: 1, solid: true },
        { kind: 'console', x: 13, y: 15, w: 3, h: 1, solid: true },
        { kind: 'plant', x: 17, y: 3, w: 1, h: 1, solid: true },
        { kind: 'plant', x: 2, y: 12, w: 1, h: 1, solid: true },
        { kind: 'crate', x: 16, y: 1, w: 1, h: 1, solid: true, color: 'orange' },
      ],
      stations: { 'hub_diagnostics:0': [15, 0] },
    },
    {
      id: 'bridge', rect: { x: 78, y: 25, w: 16, h: 14 }, cut: 5, tint: '#4AB0C2',
      deco: { floor: 'carpet', wall: ['window', 'screen', 'window', 'lamp', 'chart', 'clock'], items: [['rug', 5, 4, 6, 6], ['seat', 12, 6], ['seat', 12, 8], ['books', 9, 10], ['mug', 6, 9]] },
      props: [
        { kind: 'console', x: 13, y: 5, w: 1, h: 4, solid: true },
        { kind: 'window', x: 15, y: 5, w: 1, h: 4 },
        { kind: 'table', x: 7, y: 6, w: 2, h: 2, solid: true },
        { kind: 'plant', x: 12, y: 11, w: 1, h: 1, solid: true },
      ],
      stations: { 'nav_upload:0': [10, 0], 'helm_wiring:0': [7, 0], 'route_update:0': [4, 10] },
    },

    /* ── 아래 ── */
    {
      id: 'fuel', rect: { x: 9, y: 45, w: 13, h: 12 }, cut: 3, tint: '#C2B04A',
      deco: { floor: 'grate', edge: 'hazard', wall: ['pipe', 'gauge', 'sign', 'pipe', 'extinguisher', 'switch'], items: [['hose', 3, 8], ['cone', 8, 4], ['spill', 7, 5], ['tape', 4, 11, 5], ['bottles', 11, 6]] },
      props: [
        { kind: 'tank', x: 1, y: 4, w: 3, h: 3, solid: true },
        { kind: 'tank', x: 8, y: 7, w: 3, h: 3, solid: true },
        { kind: 'barrel', x: 10, y: 2, w: 1, h: 1, solid: true },
        { kind: 'barrel', x: 11, y: 3, w: 1, h: 1, solid: true },
      ],
      stations: { 'fuel_pressure:0': [6, 3], 'fuel_transfer:0': [5, 9] },
    },
    {
      id: 'oxygen', rect: { x: 25, y: 44, w: 11, h: 11 }, cut: 2, tint: '#5AC27A',
      deco: { floor: 'hex', wall: ['shelf', 'vent', 'gauge', 'shelf', 'clipboard', 'switch'], items: [['bottles', 9, 3], ['bucket', 5, 8], ['hose', 2, 4], ['spill', 6, 6]] },
      props: [
        { kind: 'planter', x: 1, y: 7, w: 3, h: 2, solid: true },
        { kind: 'planter', x: 7, y: 7, w: 3, h: 2, solid: true },
        { kind: 'tank', x: 7, y: 1, w: 2, h: 2, solid: true },
        { kind: 'plant', x: 1, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'oxygen_filter:0': [4, 4] },
      sabotage: { oxygen: [5, 1] }, // 사보타주 수리 지점(산소 공급 재개)
    },
    {
      id: 'cargo', rect: { x: 39, y: 45, w: 17, h: 13 }, cut: 2, tint: '#B08A5A',
      deco: { floor: 'lanes', wall: ['sign', 'lamp', 'vent', 'rack', 'clipboard', 'board', 'extinguisher'], items: [['pallet', 8, 3], ['cart', 10, 5], ['cone', 15, 6], ['papers', 6, 12], ['bin', 1, 11], ['tape', 5, 7, 4]] },
      props: [
        { kind: 'crate', x: 1, y: 2, w: 2, h: 2, solid: true, color: 'orange' },
        { kind: 'crate', x: 3, y: 2, w: 2, h: 2, solid: true, color: 'blue' },
        { kind: 'crate', x: 1, y: 4, w: 2, h: 1, solid: true, color: 'green' },
        { kind: 'crate', x: 12, y: 1, w: 3, h: 2, solid: true, color: 'green' },
        { kind: 'crate', x: 13, y: 9, w: 2, h: 3, solid: true, color: 'orange' },
        { kind: 'crate', x: 6, y: 9, w: 3, h: 2, solid: true, color: 'blue' },
        { kind: 'crate', x: 3, y: 10, w: 2, h: 2, solid: true, color: 'orange' },
        { kind: 'barrel', x: 15, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'cargo_secure:0': [6, 0], 'sample_storage:1': [10, 7] },
    },
    {
      id: 'medbay', rect: { x: 59, y: 44, w: 12, h: 10 }, cut: 2, tint: '#4AC2A8',
      deco: { floor: 'tile', wall: ['cross', 'screen', 'lamp', 'shelf', 'firstaid', 'clock'], items: [['ivstand', 4, 2], ['ivstand', 7, 2], ['scale', 8, 8], ['bin', 1, 5], ['stool', 4, 5]] },
      props: [
        { kind: 'bed', x: 2, y: 1, w: 2, h: 3, solid: true },
        { kind: 'bed', x: 5, y: 1, w: 2, h: 3, solid: true },
        { kind: 'console', x: 9, y: 6, w: 2, h: 2, solid: true },
        { kind: 'plant', x: 10, y: 1, w: 1, h: 1, solid: true },
      ],
      stations: { 'sample_analyze:0': [5, 0], 'sample_storage:0': [2, 7] },
    },
    {
      id: 'armory', rect: { x: 74, y: 42, w: 11, h: 10 }, cut: 2, tint: '#C24A6A',
      deco: { floor: 'plate', wall: ['rack', 'rack', 'lamp', 'sign', 'extinguisher', 'board'], items: [['toolbox', 8, 2], ['boots', 1, 3], ['tape', 4, 4, 5], ['helmet', 7, 1]] },
      props: [
        { kind: 'locker', x: 2, y: 0, w: 4, h: 1, solid: true },
        { kind: 'shield', x: 5, y: 5, w: 3, h: 3, solid: true },
        { kind: 'barrel', x: 9, y: 7, w: 1, h: 1, solid: true },
        { kind: 'crate', x: 1, y: 7, w: 1, h: 1, solid: true, color: 'green' },
      ],
      stations: { 'shield_calibrate:0': [2, 5] },
    },
    {
      id: 'airlock', rect: { x: 64, y: 55, w: 10, h: 7 }, cut: 2, tint: '#8A93A3',
      deco: { floor: 'grate', edge: 'hazard', wall: ['sign', 'suits', 'lamp', 'suits', 'gauge', 'window'], items: [['helmet', 5, 5], ['boots', 7, 5], ['mat', 7, 2, 2, 1], ['bin', 1, 4]] },
      props: [
        { kind: 'locker', x: 2, y: 6, w: 3, h: 1, solid: true },
        { kind: 'door', x: 9, y: 2, w: 1, h: 3 },
      ],
      stations: { 'airlock_seal:0': [6, 3], 'airlock_suit:0': [3, 3] },
    },
  ],

  // 복도 (절대 좌표). 넓음 = 4~5, 좁음 = 3. 일부러 길이·폭·꺾임을 고르지 않게 했다.
  // 벤트 네트워크 5개: 왼쪽(반응로·보안실·엔진룸) · 위(전력실·식당·통신실) · 오른쪽(라운지·함교·무기고)
  //                    아래(연료·산소·화물칸) · 가운데(허브·의무실)
  vents: [
    { id: 'v_reactor', room: 'reactor', at: [2, 5], links: ['v_security', 'v_engine'] },
    { id: 'v_security', room: 'security', at: [2, 6], links: ['v_reactor', 'v_engine'] },
    { id: 'v_engine', room: 'engine', at: [5, 8], links: ['v_reactor', 'v_security'] },
    { id: 'v_power', room: 'power', at: [3, 9], links: ['v_galley', 'v_comms'] },
    { id: 'v_galley', room: 'galley', at: [9, 10], links: ['v_power', 'v_comms'] },
    { id: 'v_comms', room: 'comms', at: [5, 8], links: ['v_power', 'v_galley'] },
    { id: 'v_lounge', room: 'lounge', at: [7, 1], links: ['v_bridge', 'v_armory'] },
    { id: 'v_bridge', room: 'bridge', at: [4, 7], links: ['v_lounge', 'v_armory'] },
    { id: 'v_armory', room: 'armory', at: [9, 5], links: ['v_lounge', 'v_bridge'] },
    { id: 'v_fuel', room: 'fuel', at: [5, 6], links: ['v_oxygen', 'v_cargo'] },
    { id: 'v_oxygen', room: 'oxygen', at: [8, 4], links: ['v_fuel', 'v_cargo'] },
    { id: 'v_cargo', room: 'cargo', at: [3, 6], links: ['v_fuel', 'v_oxygen'] },
    { id: 'v_hub', room: 'hub', at: [4, 7], links: ['v_medbay'] },
    { id: 'v_medbay', room: 'medbay', at: [9, 4], links: ['v_hub'] },
  ],

  // 문 사보타주: 이 방들의 출입구(복도와 맞닿은 복도 타일 한 줄)가 문이 된다. buildMap이 자동으로 찾는다
  doorRooms: ['galley', 'cargo', 'armory'], // 문 8개 — 많으면 복잡해서 세 방만

  corridors: [
    // 허브 직결
    { id: 'hub-galley', x: 48, y: 18, w: 4, h: 7 },
    { id: 'hub-cargo', x: 47, y: 39, w: 4, h: 7 },
    { id: 'hub-security', x: 32, y: 30, w: 9, h: 4 },
    { id: 'hub-bridge', x: 59, y: 30, w: 20, h: 5 }, // 선체 중심축(척추)
    // 위
    { id: 'reactor-power', x: 25, y: 12, w: 5, h: 3 }, // 좁음
    { id: 'power-galley', x: 40, y: 12, w: 5, h: 4 },
    { id: 'galley-comms', x: 57, y: 10, w: 5, h: 3 }, // 좁음
    { id: 'comms-spine', x: 64, y: 13, w: 3, h: 18 }, // 통신 탑에서 척추로 내려오는 긴 통로
    { id: 'lounge-bridge', x: 79, y: 19, w: 3, h: 11 }, // 관측 라운지: 막다른 방
    // 선미(왼쪽)
    { id: 'reactor-engine', x: 12, y: 14, w: 3, h: 12 },
    { id: 'engine-security', x: 15, y: 30, w: 7, h: 4 },
    { id: 'power-security', x: 29, y: 18, w: 3, h: 9 },
    { id: 'engine-fuel', x: 11, y: 38, w: 3, h: 10 },
    { id: 'security-oxygen', x: 27, y: 37, w: 3, h: 8 },
    // 아래
    { id: 'fuel-oxygen', x: 21, y: 49, w: 5, h: 3 },
    { id: 'oxygen-cargo', x: 35, y: 50, w: 5, h: 4 },
    { id: 'cargo-medbay', x: 55, y: 48, w: 5, h: 4 },
    { id: 'medbay-armory', x: 70, y: 46, w: 5, h: 3 },
    { id: 'armory-bridge', x: 81, y: 34, w: 3, h: 9 },
    { id: 'medbay-airlock', x: 64, y: 53, w: 4, h: 4 }, // 에어록: 막다른 방
  ],
};
