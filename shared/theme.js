// MAFIA 11 — 우주선 테마 데이터 (순수 데이터).
// 맵(2단계)·미션(4단계)이 이 파일을 그대로 사용한다. 미션 지점의 위치는 server/map/shipLayout.js의 stations.
// 학교 테마는 쓰지 않는다. 이름/설명은 전부 우주선 톤으로 통일.

export const SHIP = Object.freeze({
  id: 'ship',
  name: '우주선',
  fullName: '심우주 탐사선 일레븐호',
});

/** 미니게임 유형 */
export const MINIGAME_TYPES = Object.freeze({
  hold: { id: 'hold', name: '길게 누르기', description: '게이지가 찰 때까지 버튼을 누르고 있으세요.' },
  wires: { id: 'wires', name: '배선 연결', description: '같은 색 단자끼리 선을 이어 주세요.' },
  code: { id: 'code', name: '코드 입력', description: '화면에 나온 숫자 코드를 그대로 입력하세요.' },
});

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
 *       wires { count: 5~6 }
 *       code  { length: 5~6, hideAfterMs: null | 2500~4000 }  (hideAfterMs가 있으면 숫자를 가린 뒤 기억해서 입력)
 *   - 진행도는 단계 단위로 센다.
 */
const hold = (ms) => ({ type: 'hold', params: { durationMs: ms } });
const wires = (n) => ({ type: 'wires', params: { count: n } });
const code = (len, hideAfterMs = null) => ({ type: 'code', params: { length: len, hideAfterMs } });
const single = (id, name, desc, roomId, kind) => ({ id, name, desc, steps: [{ id: 'main', roomId, ...kind }] });

export const MISSIONS = Object.freeze([
  // ── 다단계 미션: 서로 다른 방을 오간다 ──
  {
    id: 'fuel_transfer', name: '연료 주입', desc: '저장고에서 연료를 채운 뒤 엔진룸에서 점화 코드를 입력하세요.',
    steps: [
      { id: 'fill', roomId: 'fuel', ...hold(9000) },
      { id: 'ignite', roomId: 'engine', ...code(6) },
    ],
  },
  {
    id: 'route_update', name: '항로 갱신', desc: '함교에서 새 항로를 입력하고 통신실에서 송신 회로를 연결하세요.',
    steps: [
      { id: 'plot', roomId: 'bridge', ...code(5) },
      { id: 'transmit', roomId: 'comms', ...wires(6) },
    ],
  },
  {
    id: 'sample_storage', name: '샘플 냉동 보관', desc: '의무실에서 샘플을 스캔하고 화물칸 냉동고 잠금 코드를 입력하세요.',
    steps: [
      { id: 'scan', roomId: 'medbay', ...hold(7500) },
      { id: 'store', roomId: 'cargo', ...code(5, 3000) },
    ],
  },
  // ── 단일 단계 미션 ──
  single('fuel_pressure', '연료 압력 코드 확인', '압력 조절기의 안전 코드를 입력하세요.', 'fuel', code(5, 4000)),
  single('oxygen_filter', '산소 필터 교체', '막힌 필터를 빼고 새 필터를 끼울 때까지 누르고 있으세요.', 'oxygen', hold(7500)),
  single('nav_upload', '항로 데이터 업로드', '새 항로 좌표를 항법 컴퓨터에 올리세요.', 'bridge', code(6)),
  single('helm_wiring', '조타 회로 복구', '끊어진 조타 회로를 다시 연결하세요.', 'bridge', wires(5)),
  single('antenna_align', '통신 안테나 정렬', '모항 신호 코드를 안테나 제어기에 입력하세요.', 'comms', code(5)),
  single('shield_calibrate', '방어막 재보정', '방어막 발생기의 배선을 다시 맞추세요.', 'armory', wires(6)),
  single('power_reroute', '전력 재분배', '과부하 구역의 전력 배선을 다른 구역으로 돌리세요.', 'power', wires(5)),
  single('reactor_coolant', '반응로 냉각수 점검', '냉각수 순환 펌프를 끝까지 가동하세요.', 'reactor', hold(10500)),
  single('reactor_core', '노심 안정화 코드 입력', '잠깐 보이는 안정화 코드를 기억해 입력하세요.', 'reactor', code(6, 2500)),
  single('cargo_secure', '화물 고정 확인', '컨테이너 잠금 번호를 확인해 입력하세요.', 'cargo', code(5, 4000)),
  single('asteroid_scan', '소행성 레이더 스캔', '레이더가 한 바퀴 돌 때까지 스캔을 유지하세요.', 'lounge', hold(12000)),
  single('sample_analyze', '샘플 분석', '분석기 단자를 맞게 연결해 샘플을 검사하세요.', 'medbay', wires(5)),
  single('thruster_tune', '추진기 출력 조정', '좌우 추진기의 배선을 맞춰 출력을 고르게 하세요.', 'engine', wires(6)),
  single('airlock_seal', '에어록 밀폐 점검', '압력이 안정될 때까지 밀폐 장치를 누르고 있으세요.', 'airlock', hold(9000)),
  single('airlock_suit', '우주복 점검', '우주복 생명 유지 장치의 점검 코드를 입력하세요.', 'airlock', code(5)),
  single('water_recycle', '정수 장치 재가동', '재활용 정수 장치를 끝까지 가동하세요.', 'galley', hold(7500)),
  single('galley_ration', '식량 재고 확인', '보관함의 재고 번호를 입력하세요.', 'galley', code(5, 4000)),
  single('camera_reboot', '감시 카메라 재부팅', '잠깐 보이는 보안 코드를 기억해 입력하세요.', 'security', code(5, 3500)),
  single('security_wiring', '감시망 배선 복구', '끊어진 카메라 배선을 다시 연결하세요.', 'security', wires(5)),
  single('hub_diagnostics', '중앙 콘솔 진단', '중앙 콘솔의 진단 회로를 연결하세요.', 'hub', wires(6)),
]);

/** 미션 단계 지점 id: "<missionId>:<stepIndex>" */
export const stationIdOf = (missionId, stepIndex) => `${missionId}:${stepIndex}`;

export function getMission(id) {
  return MISSIONS.find((m) => m.id === id) ?? null;
}

/** 전체 단계 목록 [{ stationId, missionId, stepIndex, roomId, type, params }] */
export function allSteps() {
  return MISSIONS.flatMap((m) => m.steps.map((s, i) => ({ stationId: stationIdOf(m.id, i), missionId: m.id, stepIndex: i, roomId: s.roomId, type: s.type, params: s.params })));
}

/** 긴급 회의 버튼이 있는 장소 */
export const EMERGENCY_LOCATION_ID = 'hub';

export function getLocation(id) {
  return LOCATIONS.find((l) => l.id === id) ?? null;
}

/** 이 장소에 지점이 있는 미션 (어느 단계든) */
export function missionsAt(locationId) {
  return MISSIONS.filter((m) => m.steps.some((s) => s.roomId === locationId));
}

/** 화면 표시용 한 줄 요약. 예: "현재 맵: 우주선 (장소 15곳 · 미션 23개)" */
export function themeSummary() {
  return `현재 맵: ${SHIP.name} (장소 ${LOCATIONS.length}곳 · 미션 ${MISSIONS.length}개)`;
}
