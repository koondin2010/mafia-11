// MAFIA 11 — 사막 기지 테마 데이터 (순수 데이터). 미션 지점 위치는 server/map/desertLayout.js의 stations.
// 장소·미션 id는 ds_ 로 시작한다. outdoor: true 장소는 기지 밖(산소통 시간 제한 — server/systems/air.js).
// 미션 배정 때 바깥 미션(단계 중 하나라도 바깥)을 사람마다 최소 minOutdoor개 넣는다.

export const DESERT = Object.freeze({ id: 'desert', name: '사막 기지', fullName: '붉은 모래 전초기지', minOutdoor: 2 });

export const DESERT_LOCATIONS = Object.freeze([
  { id: 'ds_hub', name: '관제 센터', description: '기지와 바깥을 함께 내다보는 관제실.' },
  { id: 'ds_quarters', name: '숙소', description: '이층 침대가 늘어선 대원 숙소.' },
  { id: 'ds_mess', name: '식당', description: '배급 식량을 나누는 식당.' },
  { id: 'ds_power', name: '발전실', description: '기지 전력을 만드는 발전기와 퓨즈함.' },
  { id: 'ds_med', name: '의무실', description: '모래 폐렴 환자를 돌보는 곳.' },
  { id: 'ds_garage', name: '탐사차 차고', description: '탐사차가 정비를 기다리는 차고.' },
  { id: 'ds_water', name: '정수 시설', description: '지하수를 걸러 마실 물을 만드는 곳.' },
  { id: 'ds_suit', name: '상부 산소 장비실', description: '산소통을 끼우고 위쪽 해치로 나가는 곳.' },
  { id: 'ds_store', name: '보급 창고', description: '보급선이 내려 준 상자가 쌓인 창고.' },
  { id: 'ds_lab', name: '광물 분석실', description: '캐 온 광석을 분광기로 들여다보는 곳.' },
  { id: 'ds_suit2', name: '하부 산소 장비실', description: '아래 통로 끝, 산소통을 끼우고 아래쪽 해치로 나가는 곳.' },
  { id: 'ds_solar', name: '태양광 단지', description: '모래 위에 펼친 태양광 패널 밭.', outdoor: true },
  { id: 'ds_radar', name: '기상 레이더', description: '모래폭풍을 감시하는 레이더 탑.', outdoor: true },
  { id: 'ds_dig', name: '발굴 현장', description: '모래에 묻힌 고대 유적을 파는 곳.', outdoor: true },
  { id: 'ds_wreck', name: '추락선 잔해', description: '오래전 떨어진 수송선의 잔해.', outdoor: true },
  { id: 'ds_pump', name: '지하수 펌프장', description: '깊은 우물에서 물을 끌어올리는 펌프.', outdoor: true },
  { id: 'ds_mine', name: '광석 채굴장', description: '붉은 광석을 캐는 노천 채굴장.', outdoor: true },
]);

const hold = (ms) => ({ type: 'hold', params: { durationMs: ms } });
const solar = (count, tol = 8) => ({ type: 'solar', params: { count, tolerance: tol } });
const signal = (tol = 6) => ({ type: 'signal', params: { tolerance: tol } });
const rover = (cols, rows) => ({ type: 'rover', params: { cols, rows } });
const balance = (weights) => ({ type: 'balance', params: { weights } });
const fuses = (slots, blown) => ({ type: 'fuses', params: { slots, blown } });
const crank = (turns) => ({ type: 'crank', params: { turns } });
const single = (id, name, desc, roomId, kind) => ({ id, name, desc, steps: [{ id: 'main', roomId, ...kind }] });

export const DESERT_MISSIONS = Object.freeze([
  {
    id: 'ds_ore_haul', name: '광석 운반', desc: '채굴장에서 광석 무게를 나눠 담고 차고에서 탐사차에 싣으세요.',
    steps: [{ id: 'sort', roomId: 'ds_mine', ...balance(6) }, { id: 'load', roomId: 'ds_garage', ...hold(7500) }],
  },
  {
    id: 'ds_solar_link', name: '태양광 연결', desc: '패널 각도를 해에 맞추고 발전실 퓨즈를 갈아 전력을 받으세요.',
    steps: [{ id: 'aim', roomId: 'ds_solar', ...solar(4) }, { id: 'link', roomId: 'ds_power', ...fuses(6, 2) }],
  },
  {
    id: 'ds_wreck_data', name: '블랙박스 회수', desc: '잔해에서 블랙박스 퓨즈를 갈고 관제 센터로 신호를 보내세요.',
    steps: [{ id: 'recover', roomId: 'ds_wreck', ...fuses(5, 2) }, { id: 'send', roomId: 'ds_hub', ...signal(6) }],
  },
  single('ds_hub_signal', '본부 교신', '주파수 손잡이를 돌려 파형을 견본에 겹치세요.', 'ds_hub', signal(7)),
  single('ds_bunk_vent', '환기창 감기', '숙소 환기창 손잡이를 끝까지 돌려 여세요.', 'ds_quarters', crank(3)),
  single('ds_ration', '배급 저울 맞추기', '식량 봉지를 양쪽 접시에 나눠 저울을 맞추세요.', 'ds_mess', balance(5)),
  single('ds_power_fuse', '퓨즈 교체', '끊어진 퓨즈를 같은 숫자의 새 퓨즈로 갈아 끼우세요.', 'ds_power', fuses(6, 3)),
  single('ds_med_spin', '혈액 원심 분리', '분리기가 다 돌 때까지 누르고 있으세요.', 'ds_med', hold(8000)),
  single('ds_rover_route', '탐사차 경로 입력', '바위를 피해 깃발까지 경로를 그리세요.', 'ds_garage', rover(6, 5)),
  single('ds_suit_charge', '산소통 충전', '압축기 버튼을 눌러 빈 산소통을 가득 채우세요.', 'ds_suit', hold(7000)),
  single('ds_store_lift', '화물 승강기 올리기', '승강기 손잡이를 끝까지 돌려 상자를 올리세요.', 'ds_store', crank(4)),
  single('ds_lab_scan', '광석 분광 분석', '분광기 파형을 견본 파형에 겹치세요.', 'ds_lab', signal(6)),
  single('ds_suit2_valve', '예비 산소 밸브 열기', '밸브 손잡이를 끝까지 돌려 예비 산소관을 여세요.', 'ds_suit2', crank(3)),
  single('ds_water_crank', '정수 펌프 돌리기', '여과 펌프 손잡이를 돌려 물을 올리세요.', 'ds_water', crank(4)),
  single('ds_solar_aim', '패널 각도 조정', '패널마다 해를 똑바로 보게 돌리세요.', 'ds_solar', solar(3, 7)),
  single('ds_radar_tune', '레이더 주파수 조율', '레이더 파형을 견본 파형에 겹치세요.', 'ds_radar', signal(6)),
  single('ds_dig_brush', '유물 모래 털기', '유물이 드러날 때까지 솔질을 이어 가세요.', 'ds_dig', hold(9000)),
  single('ds_dig_weigh', '유물 무게 재기', '유물 조각을 양쪽 접시에 나눠 저울을 맞추세요.', 'ds_dig', balance(6)),
  single('ds_pump_crank', '지하수 끌어올리기', '우물 펌프 손잡이를 돌려 물을 끌어올리세요.', 'ds_pump', crank(4)),
  single('ds_mine_route', '채굴 드론 경로', '바위를 피해 광맥까지 드론 경로를 그리세요.', 'ds_mine', rover(6, 4)),
]);

/** 이 맵의 위기 사보타주: 기지 정전(기지 안 시야) + 모래폭풍(제한 시간 · 바깥 시야) */
export const DESERT_CRISES = Object.freeze(['ds_blackout', 'ds_storm']);
