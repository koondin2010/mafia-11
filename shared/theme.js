// MAFIA 11 — 우주선 테마 데이터 (순수 데이터).
// 맵(2단계)·미션(4단계)이 이 파일을 그대로 사용한다. 미션 지점의 위치는 server/map/shipLayout.js의 stations.
// 학교 테마는 쓰지 않는다. 이름/설명은 전부 우주선 톤으로 통일.

import { GREENHOUSE, GREENHOUSE_LOCATIONS, GREENHOUSE_MISSIONS, GREENHOUSE_CRISES } from './themeGreenhouse.js';
import { DESERT, DESERT_LOCATIONS, DESERT_MISSIONS, DESERT_CRISES } from './themeDesert.js';
import { CANYON, CANYON_LOCATIONS, CANYON_MISSIONS, CANYON_CRISES } from './themeCanyon.js';
import { TEMPLE, TEMPLE_LOCATIONS, TEMPLE_MISSIONS, TEMPLE_CRISES } from './themeTemple.js';

export const SHIP = Object.freeze({
  id: 'ship',
  name: '우주선',
  fullName: '심우주 탐사선 일레븐호',
});

/** 미니게임 유형 */
export const MINIGAME_TYPES = Object.freeze({
  hold: { id: 'hold', name: '길게 누르기', description: '게이지가 찰 때까지 버튼을 누르고 있으세요.' },
  wires: { id: 'wires', name: '배선 연결', description: '같은 색 단자끼리 선을 이어 주세요.', wall: true },
  switches: { id: 'switches', name: '스위치 맞추기', description: '위 표시등과 똑같이 스위치를 켜고 끄세요.', wall: true },
  levers: { id: 'levers', name: '레버 정렬', description: '레버를 끌어 초록 눈금 안에 맞추세요.' },
  calibrate: { id: 'calibrate', name: '바늘 맞추기', description: '바늘이 초록 구간에 들어왔을 때 누르세요.' },
  oxygen: { id: 'oxygen', name: '산소 재가압', description: '막힌 필터를 뽑고, 펌프로 압력을 초록 구간에 맞추세요.' },
  // 외계 온실
  water: { id: 'water', name: '물 주기', description: '물뿌리개를 누르고 있다가 표시선에서 떼세요.' },
  prune: { id: 'prune', name: '가지치기', description: '시든 잎만 골라 잘라 내세요.' },
  bloom: { id: 'bloom', name: '꽃 순서', description: '꽃이 피는 순서를 기억해 그대로 누르세요.' },
  seeds: { id: 'seeds', name: '씨앗 분류', description: '씨앗을 같은 모양 서랍으로 옮기세요.' },
  nutrient: { id: 'nutrient', name: '빛·양액 배합', description: '세 가지를 섞어 견본과 같은 색을 만드세요.' },
  pipes: { id: 'pipes', name: '배관 돌리기', description: '배관 조각을 돌려 물길을 끝까지 이으세요.' },
  // 사막 기지
  solar: { id: 'solar', name: '패널 각도', description: '패널을 돌려 해를 똑바로 보게 하세요.' },
  signal: { id: 'signal', name: '주파수 맞추기', description: '손잡이를 돌려 파형을 견본에 겹치세요.' },
  rover: { id: 'rover', name: '경로 그리기', description: '바위를 피해 깃발까지 칸을 이어 그리세요.' },
  balance: { id: 'balance', name: '저울 맞추기', description: '무게 추를 양쪽 접시에 나눠 수평을 맞추세요.' },
  fuses: { id: 'fuses', name: '퓨즈 교체', description: '끊어진 퓨즈를 같은 숫자의 새 퓨즈로 바꾸세요.', wall: true },
  crank: { id: 'crank', name: '손잡이 돌리기', description: '손잡이를 원을 그리며 끝까지 돌리세요.' },
  // 협곡 기지
  drill: { id: 'drill', name: '시추 코어', description: '드릴을 누르고 있다가 빛나는 지층 안에서 떼세요.' },
  stars: { id: 'stars', name: '별자리 잇기', description: '견본과 똑같이 점과 점을 이으세요.' },
  crystal: { id: 'crystal', name: '수정 정렬', description: '수정을 어두운 것부터 밝은 순서로 놓으세요.' },
  plasma: { id: 'plasma', name: '플라즈마 균형', description: '펌프를 눌러 탱크 높이를 모두 같게 맞추세요.' },
  relay: { id: 'relay', name: '중계기 재부팅', description: '칸을 눌러 모든 중계기를 켜세요. 옆 칸도 같이 바뀌어요.', wall: true },
  specimen: { id: 'specimen', name: '표본 판별', description: '혼자 다르게 생긴 표본을 고르세요.' },
  // 고대 사원(MINDS)
  glyphs: { id: 'glyphs', name: '석판 해독', description: '석판에 새겨진 문양을 순서대로 누르세요.', wall: true },
  rings: { id: 'rings', name: '해시계 원반', description: '원반을 눌러 돌려 금빛 홈을 모두 맨 위 태양에 맞추세요. 바깥 원반은 안쪽도 같이 돌려요.' },
  brush: { id: 'brush', name: '유물 털기', description: '붓으로 흙을 문질러 묻힌 유물을 모두 드러내세요.' },
  dials: { id: 'dials', name: '돌 다이얼', description: '위에 새겨진 열쇠 문양과 같게 다이얼을 돌리세요.', wall: true },
  scanner: { id: 'scanner', name: '유물 탐지', description: '땅을 눌러 신호를 보고, 묻힌 유물을 모두 찾으세요.' },
  tiles: { id: 'tiles', name: '압력판 길', description: '열쇠 문양 돌판만 밟아 아래에서 맨 위까지 건너세요.' },
  tank: { id: 'tank', name: '산소통 끼우기', description: '산소통 홈을 소켓 돌기에 맞춰 끼우고 밸브를 여세요.', airlock: true }, // 에어록 전용(미션 배정 없음)
});
// wall: true인 유형(배선·스위치)은 벽에 붙은 패널이다 — 지점이 방 위쪽 벽 바로 아래에 있고, 그림도 벽에 걸린다

/** 장소 목록 — 중앙 허브(hub)에 긴급 회의 버튼이 있다. */
export const LOCATIONS = Object.freeze([
  { id: 'hub', name: '중앙 허브', description: '긴급 회의 버튼이 있는 우주선의 심장부.' },
  { id: 'bridge', name: '함교', description: '항로를 정하고 우주선을 지휘하는 곳.' },
  { id: 'engine', name: '엔진룸', description: '거대한 추진기가 쉬지 않고 울리는 구역.' },
  { id: 'reactor', name: '반응로', description: '우주선 전체에 에너지를 공급하는 핵심 설비.' },
  { id: 'oxygen', name: '산소 생성실', description: '승무원이 숨 쉴 공기를 만들어 내는 곳.' },
  { id: 'armory', name: '무기고', description: '방어막 발생기와 장비가 보관된 구역.' },
  { id: 'medbay', name: '의무실', description: '부상자 치료와 생체 샘플 분석을 하는 곳.' },
  { id: 'comms', name: '통신실', description: '모항과 교신하는 안테나 제어실.' },
  { id: 'cargo', name: '화물칸', description: '보급품 컨테이너가 빽빽하게 쌓인 창고.' },
  { id: 'power', name: '전력실', description: '구역별 전력을 나누는 배전반이 모인 방.' },
  { id: 'lounge', name: '관측 라운지', description: '별을 바라보며 레이더를 감시하는 전망실.' },
  { id: 'airlock', name: '에어록', description: '우주 공간으로 나가는 이중 밀폐문.' },
  { id: 'fuel', name: '연료 저장고', description: '추진 연료 탱크가 늘어선 위험 구역.' },
  { id: 'galley', name: '승무원 식당', description: '식사와 휴식을 위한 공용 공간.' },
  { id: 'security', name: '보안실', description: '감시 카메라 화면이 가득한 통제실.' },
]);

/**
 * 미션 목록 — 미션은 단계(step) 1개 이상으로 이뤄진다. 단계는 순서대로만 수행할 수 있다.
 *   { id, name, desc, steps: [{ id, roomId, type, params }] }
 *   - roomId: LOCATIONS의 id. 맵(shipLayout.js)의 stations에 "<missionId>:<stepIndex>" 지점이 하나씩 있다
 *   - type: MINIGAME_TYPES의 id. params는 타입별:
 *       hold  { durationMs: 6000~12000 }
 *       wires     { count: 5~6, panels?: 1|2 }
 *       switches  { count: 6~8 }                      (벽 배전반)
 *       levers    { count: 3~4, tolerance: 4~7 }
 *       calibrate { count: 3, width: 10~14, periodMs: 1400~1900 }
 *       oxygen    { slots: 6~8, clogged: 2~4, band: [lo, hi] }   (산소 생성실 전용)
 *   - 진행도는 단계 단위로 센다.
 */
const hold = (ms) => ({ type: 'hold', params: { durationMs: ms } });
const wires = (n) => ({ type: 'wires', params: { count: n } });
const switches = (n) => ({ type: 'switches', params: { count: n } });
const levers = (n, tolerance = 6) => ({ type: 'levers', params: { count: n, tolerance } });
const calibrate = (width = 12, periodMs = 1700) => ({ type: 'calibrate', params: { count: 3, width, periodMs } });
const oxygen = (slots, clogged, band) => ({ type: 'oxygen', params: { slots, clogged, band } });
const single = (id, name, desc, roomId, kind) => ({ id, name, desc, steps: [{ id: 'main', roomId, ...kind }] });

export const MISSIONS = Object.freeze([
  // ── 다단계 미션: 서로 다른 방을 오간다 ──
  {
    id: 'fuel_transfer', name: '연료 주입', desc: '저장고에서 연료를 채운 뒤 엔진룸 점화 스위치를 맞추세요.',
    steps: [
      { id: 'fill', roomId: 'fuel', ...hold(9000) },
      { id: 'ignite', roomId: 'engine', ...switches(7) },
    ],
  },
  {
    id: 'route_update', name: '항로 갱신', desc: '함교에서 항로 바늘을 맞추고 통신실에서 송신 회로를 연결하세요.',
    steps: [
      { id: 'plot', roomId: 'bridge', ...calibrate(12, 1700) },
      { id: 'transmit', roomId: 'comms', ...wires(6) },
    ],
  },
  {
    id: 'sample_storage', name: '샘플 냉동 보관', desc: '의무실에서 샘플을 스캔하고 화물칸 냉동고 온도 레버를 맞추세요.',
    steps: [
      { id: 'scan', roomId: 'medbay', ...hold(7500) },
      { id: 'store', roomId: 'cargo', ...levers(3, 6) },
    ],
  },
  // ── 단일 단계 미션 ──
  single('fuel_pressure', '연료 압력 조절', '압력 레버를 초록 눈금에 맞춰 고르게 하세요.', 'fuel', levers(4, 6)),
  single('oxygen_filter', '산소 필터 교체', '막힌 필터를 뽑고 펌프로 압력을 맞추세요.', 'oxygen', oxygen(6, 2, [68, 84])),
  single('nav_upload', '항로 데이터 업로드', '전송 스위치를 표시등과 같게 맞추세요.', 'bridge', switches(8)),
  single('helm_wiring', '조타 회로 복구', '끊어진 조타 회로를 다시 연결하세요.', 'bridge', wires(5)),
  single('antenna_align', '통신 안테나 정렬', '신호 바늘이 초록 구간에 올 때 맞추세요.', 'comms', calibrate(12, 1600)),
  single('shield_calibrate', '방어막 재보정', '방어막 발생기의 배선을 다시 맞추세요.', 'armory', wires(6)),
  single('power_reroute', '전력 재분배', '과부하 구역의 전력 배선을 다른 구역으로 돌리세요.', 'power', wires(5)),
  single('reactor_coolant', '반응로 냉각수 점검', '냉각수 순환 펌프를 끝까지 가동하세요.', 'reactor', hold(10500)),
  single('reactor_core', '노심 제어봉 정렬', '제어봉 레버를 초록 눈금 안에 맞추세요.', 'reactor', levers(4, 5)),
  single('cargo_secure', '화물 고정 확인', '컨테이너 잠금 스위치를 표시등과 같게 맞추세요.', 'cargo', switches(7)),
  single('asteroid_scan', '소행성 레이더 스캔', '레이더가 한 바퀴 돌 때까지 스캔을 유지하세요.', 'lounge', hold(12000)),
  single('sample_analyze', '샘플 분석', '분석기 단자를 맞게 연결해 샘플을 검사하세요.', 'medbay', wires(5)),
  single('thruster_tune', '추진기 출력 조정', '좌우 추진기의 배선을 맞춰 출력을 고르게 하세요.', 'engine', wires(6)),
  single('airlock_seal', '에어록 밀폐 점검', '압력이 안정될 때까지 밀폐 장치를 누르고 있으세요.', 'airlock', hold(9000)),
  single('airlock_suit', '우주복 점검', '생명 유지 장치의 압력 레버를 맞추세요.', 'airlock', levers(3, 6)),
  single('water_recycle', '정수 장치 재가동', '재활용 정수 장치를 끝까지 가동하세요.', 'galley', hold(7500)),
  single('galley_ration', '식량 보관함 정리', '보관함 잠금 스위치를 표시등과 같게 맞추세요.', 'galley', switches(6)),
  single('camera_reboot', '감시 카메라 초점', '초점 바늘이 초록 구간에 올 때 맞추세요.', 'security', calibrate(11, 1500)),
  single('security_wiring', '감시망 배선 복구', '끊어진 카메라 배선을 다시 연결하세요.', 'security', wires(5)),
  single('hub_diagnostics', '중앙 콘솔 진단', '중앙 콘솔의 진단 회로를 연결하세요.', 'hub', wires(6)),
]);

/** 미션 단계 지점 id: "<missionId>:<stepIndex>" */
export const stationIdOf = (missionId, stepIndex) => `${missionId}:${stepIndex}`;

/**
 * 맵별 테마 — 맵 id → { id, name, fullName, locations, missions, crises, minOutdoor }.
 * 장소·미션 id는 모든 맵에서 겹치지 않는다(테스트가 검사) → getMission/getLocation은 맵 구분 없이 찾는다.
 * crises = 그 맵에서 쓸 수 있는 위기 사보타주 kind(정의는 shared/constants.js SABOTAGE.CRISES).
 */
export const MAP_THEMES = Object.freeze({
  ship: Object.freeze({ ...SHIP, locations: LOCATIONS, missions: MISSIONS, crises: Object.freeze(['power', 'oxygen']), minOutdoor: 0 }),
  greenhouse: Object.freeze({ ...GREENHOUSE, locations: GREENHOUSE_LOCATIONS, missions: GREENHOUSE_MISSIONS, crises: GREENHOUSE_CRISES, minOutdoor: 0 }),
  desert: Object.freeze({ ...DESERT, locations: DESERT_LOCATIONS, missions: DESERT_MISSIONS, crises: DESERT_CRISES }),
  canyon: Object.freeze({ ...CANYON, locations: CANYON_LOCATIONS, missions: CANYON_MISSIONS, crises: CANYON_CRISES }),
  temple: Object.freeze({ ...TEMPLE, locations: TEMPLE_LOCATIONS, missions: TEMPLE_MISSIONS, crises: TEMPLE_CRISES }),
});
export const MAP_IDS = Object.freeze(Object.keys(MAP_THEMES));
export const themeOf = (mapId) => MAP_THEMES[mapId] ?? MAP_THEMES.ship;
export const missionsOf = (mapId) => themeOf(mapId).missions;
export const locationsOf = (mapId) => themeOf(mapId).locations;

const ALL_MISSIONS = new Map(Object.values(MAP_THEMES).flatMap((t) => t.missions.map((m) => [m.id, m])));
const ALL_LOCATIONS = new Map(Object.values(MAP_THEMES).flatMap((t) => t.locations.map((l) => [l.id, l])));

export function getMission(id) {
  return ALL_MISSIONS.get(id) ?? null;
}

/** 바깥(outdoor 장소)에 단계가 하나라도 있는 미션인가 — 사막 기지 배정 규칙 */
export function isOutdoorMission(id) {
  const m = getMission(id);
  return !!m && m.steps.some((s) => ALL_LOCATIONS.get(s.roomId)?.outdoor);
}

/** 맵의 전체 단계 목록 [{ stationId, missionId, stepIndex, roomId, type, params }] (기본 = 우주선) */
export function allSteps(mapId = 'ship') {
  return missionsOf(mapId).flatMap((m) => m.steps.map((s, i) => ({ stationId: stationIdOf(m.id, i), missionId: m.id, stepIndex: i, roomId: s.roomId, type: s.type, params: s.params })));
}

/** 긴급 회의 버튼이 있는 장소 */
export const EMERGENCY_LOCATION_ID = 'hub';

export function getLocation(id) {
  return ALL_LOCATIONS.get(id) ?? null;
}

/** 이 장소에 지점이 있는 미션 (어느 단계든, 모든 맵) */
export function missionsAt(locationId) {
  return [...ALL_MISSIONS.values()].filter((m) => m.steps.some((s) => s.roomId === locationId));
}

/** 화면 표시용 한 줄 요약. 예: "현재 맵: 우주선 (장소 15곳 · 미션 23개)" */
export function themeSummary() {
  return `현재 맵: ${SHIP.name} (장소 ${LOCATIONS.length}곳 · 미션 ${MISSIONS.length}개)`;
}
