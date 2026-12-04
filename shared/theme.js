// MAFIA 11 — 우주선 테마 데이터 (순수 데이터).
// 이후 단계의 맵(2단계)·미션(4단계)이 이 파일을 그대로 사용한다.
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

/** 미션 목록 — locationId는 LOCATIONS의 id, type은 MINIGAME_TYPES의 id */
export const MISSIONS = Object.freeze([
  { id: 'fuel_inject', name: '연료 탱크 주입', description: '빈 탱크에 추진 연료를 가득 채우세요.', locationId: 'fuel', type: 'hold' },
  { id: 'fuel_pressure', name: '연료 압력 코드 확인', description: '압력 조절기의 안전 코드를 입력하세요.', locationId: 'fuel', type: 'code' },
  { id: 'oxygen_filter', name: '산소 필터 교체', description: '막힌 필터를 빼고 새 필터를 끼우세요.', locationId: 'oxygen', type: 'hold' },
  { id: 'nav_upload', name: '항로 데이터 업로드', description: '새 항로 좌표를 항법 컴퓨터에 올리세요.', locationId: 'bridge', type: 'code' },
  { id: 'helm_wiring', name: '조타 회로 복구', description: '끊어진 조타 회로를 다시 연결하세요.', locationId: 'bridge', type: 'wires' },
  { id: 'antenna_align', name: '통신 안테나 정렬', description: '모항 신호에 안테나 각도를 맞추세요.', locationId: 'comms', type: 'code' },
  { id: 'shield_calibrate', name: '방어막 재보정', description: '방어막 발생기의 배선을 다시 맞추세요.', locationId: 'armory', type: 'wires' },
  { id: 'power_reroute', name: '전력 재분배', description: '과부하 구역의 전력을 다른 구역으로 돌리세요.', locationId: 'power', type: 'wires' },
  { id: 'reactor_coolant', name: '반응로 냉각수 점검', description: '냉각수 순환 펌프를 끝까지 가동하세요.', locationId: 'reactor', type: 'hold' },
  { id: 'reactor_core', name: '노심 안정화 코드 입력', description: '노심 제어 패널에 안정화 코드를 입력하세요.', locationId: 'reactor', type: 'code' },
  { id: 'cargo_secure', name: '화물 고정 확인', description: '컨테이너 잠금 번호를 확인해 입력하세요.', locationId: 'cargo', type: 'code' },
  { id: 'asteroid_scan', name: '소행성 레이더 스캔', description: '레이더가 한 바퀴 돌 때까지 스캔을 유지하세요.', locationId: 'lounge', type: 'hold' },
  { id: 'sample_analyze', name: '샘플 분석', description: '분석기 단자를 맞게 연결해 샘플을 검사하세요.', locationId: 'medbay', type: 'wires' },
  { id: 'thruster_tune', name: '추진기 출력 조정', description: '좌우 추진기의 배선을 맞춰 출력을 고르게 하세요.', locationId: 'engine', type: 'wires' },
  { id: 'airlock_seal', name: '에어록 밀폐 점검', description: '압력이 안정될 때까지 밀폐 장치를 누르고 있으세요.', locationId: 'airlock', type: 'hold' },
  { id: 'water_recycle', name: '정수 장치 재가동', description: '재활용 정수 장치를 다시 가동하세요.', locationId: 'galley', type: 'hold' },
  { id: 'camera_reboot', name: '감시 카메라 재부팅', description: '보안 코드를 입력해 카메라를 다시 켜세요.', locationId: 'security', type: 'code' },
  { id: 'hub_diagnostics', name: '중앙 콘솔 진단', description: '중앙 콘솔의 진단 회로를 연결하세요.', locationId: 'hub', type: 'wires' },
]);

/** 긴급 회의 버튼이 있는 장소 */
export const EMERGENCY_LOCATION_ID = 'hub';

export function getLocation(id) {
  return LOCATIONS.find((l) => l.id === id) ?? null;
}

export function missionsAt(locationId) {
  return MISSIONS.filter((m) => m.locationId === locationId);
}

/** 화면 표시용 한 줄 요약. 예: "현재 맵: 우주선 (장소 15곳 · 미션 18개)" */
export function themeSummary() {
  return `현재 맵: ${SHIP.name} (장소 ${LOCATIONS.length}곳 · 미션 ${MISSIONS.length}개)`;
}
