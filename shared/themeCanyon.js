// MAFIA 11 — 협곡 기지(파워팔레즈) 테마 데이터 (순수 데이터). 미션 지점 위치는 server/map/canyonLayout.js의 stations.
// 장소·미션 id는 cn_ 로 시작한다. 보랏빛 외계 협곡을 사이에 두고 서쪽 절벽·동쪽 절벽에 기지가 나뉘어 있고,
// 가운데 메사(관제소)는 양쪽 케이블카로만, 두 절벽은 북쪽 터널로도 이어진다. 장소·미션은 양쪽에 고르게.

export const CANYON = Object.freeze({ id: 'canyon', name: '협곡 기지', fullName: '파워팔레즈 협곡 탐사기지', minOutdoor: 0 });

export const CANYON_LOCATIONS = Object.freeze([
  { id: 'cn_hub', name: '메사 관제소', description: '협곡 한가운데 솟은 바위 기둥 위의 관제소.' },
  // 서쪽 절벽
  { id: 'cn_dock', name: '착륙장', description: '보급선이 내려앉는 서쪽 착륙장.', side: 'west' },
  { id: 'cn_quarters', name: '대원 숙소', description: '터널 입구 옆 대원 숙소.', side: 'west' },
  { id: 'cn_mess', name: '식당', description: '배양 식량을 나누는 식당.', side: 'west' },
  { id: 'cn_lab', name: '생체 연구실', description: '협곡 생물 표본을 들여다보는 연구실.', side: 'west' },
  { id: 'cn_power', name: '플라즈마 발전실', description: '기지 전력을 만드는 플라즈마 코일.', side: 'west' },
  { id: 'cn_store', name: '장비 창고', description: '탐사 장비와 로프가 쌓인 창고.', side: 'west' },
  { id: 'cn_cable_w', name: '서쪽 케이블 승강장', description: '메사로 가는 곤돌라가 서는 곳.', side: 'west' },
  { id: 'cn_crystal', name: '수정 동굴', description: '보랏빛 공명 수정이 자라는 동굴.', side: 'west' },
  // 동쪽 절벽
  { id: 'cn_beacon', name: '신호탑', description: '모항으로 신호를 쏘는 터널 끝 신호탑.', side: 'east' },
  { id: 'cn_observ', name: '천체 관측소', description: '두 개의 달을 지켜보는 관측 돔.', side: 'east' },
  { id: 'cn_archive', name: '탐사 기록실', description: '탐사 기록을 수정판에 새겨 두는 곳.', side: 'east' },
  { id: 'cn_med', name: '의무실', description: '협곡 포자에 쓰러진 대원을 돌보는 곳.', side: 'east' },
  { id: 'cn_cable_e', name: '동쪽 케이블 승강장', description: '메사로 가는 곤돌라가 서는 곳.', side: 'east' },
  { id: 'cn_hangar', name: '드론 격납고', description: '협곡 정찰 드론이 쉬는 격납고.', side: 'east' },
  { id: 'cn_reactor', name: '정제 플랜트', description: '수정 가루를 플라즈마로 정제하는 플랜트.', side: 'east' },
  { id: 'cn_drill', name: '시추 현장', description: '절벽 아래 지층을 뚫는 시추탑.', side: 'east' },
]);

const hold = (ms) => ({ type: 'hold', params: { durationMs: ms } });
const levers = (n, tolerance = 6) => ({ type: 'levers', params: { count: n, tolerance } });
const drill = (samples, band = 11) => ({ type: 'drill', params: { samples, band } });
const stars = (nodes, edges) => ({ type: 'stars', params: { nodes, edges } });
const crystal = (count) => ({ type: 'crystal', params: { count } });
const plasma = (tanks) => ({ type: 'plasma', params: { tanks } });
const relay = (presses) => ({ type: 'relay', params: { size: 3, presses } });
const specimen = (rounds) => ({ type: 'specimen', params: { rounds, count: 6 } });
const single = (id, name, desc, roomId, kind) => ({ id, name, desc, steps: [{ id: 'main', roomId, ...kind }] });

export const CANYON_MISSIONS = Object.freeze([
  // ── 연계 미션: 협곡을 건너야 한다 ──
  {
    id: 'cn_core_sample', name: '코어 시료 분석', desc: '시추 현장에서 지층 시료를 뜨고 생체 연구실에서 미생물을 가려내세요.',
    steps: [{ id: 'drill', roomId: 'cn_drill', ...drill(3) }, { id: 'scan', roomId: 'cn_lab', ...specimen(2) }],
  },
  {
    id: 'cn_crystal_send', name: '공명 수정 송신', desc: '수정 동굴에서 수정을 정렬하고 신호탑에서 송신 별자리를 맞추세요.',
    steps: [{ id: 'tune', roomId: 'cn_crystal', ...crystal(5) }, { id: 'send', roomId: 'cn_beacon', ...stars(6, 5) }],
  },
  {
    id: 'cn_plasma_feed', name: '플라즈마 공급', desc: '정제 플랜트에서 탱크를 고르게 맞추고 발전실 코일 레버를 정렬하세요.',
    steps: [{ id: 'refine', roomId: 'cn_reactor', ...plasma(4) }, { id: 'coil', roomId: 'cn_power', ...levers(3, 6) }],
  },
  {
    id: 'cn_cargo_lift', name: '곤돌라 화물 싣기', desc: '장비 창고에서 화물을 묶고 동쪽 승강장에서 곤돌라 균형을 맞추세요.',
    steps: [{ id: 'pack', roomId: 'cn_store', ...hold(7000) }, { id: 'balance', roomId: 'cn_cable_e', ...plasma(3) }],
  },
  {
    id: 'cn_star_upload', name: '관측 자료 업로드', desc: '관측소에서 별자리를 이어 기록하고 메사 관제소로 올리세요.',
    steps: [{ id: 'chart', roomId: 'cn_observ', ...stars(7, 6) }, { id: 'upload', roomId: 'cn_hub', ...hold(6500) }],
  },
  // ── 서쪽 절벽 ──
  single('cn_dock_fuel', '착륙선 연료 주입', '연료 밸브를 끝까지 누르고 있으세요.', 'cn_dock', hold(8000)),
  single('cn_dock_lights', '유도등 재부팅', '유도등 중계기를 전부 켜세요. 누르면 옆 칸도 같이 바뀌어요.', 'cn_dock', relay(3)),
  single('cn_bunk_air', '숙소 공기 순환', '환기 레버를 초록 눈금에 맞추세요.', 'cn_quarters', levers(3, 6)),
  single('cn_mess_food', '배양 식량 검사', '상한 배양체 하나를 골라내세요.', 'cn_mess', specimen(3)),
  single('cn_lab_culture', '배양액 균형', '배양 탱크 펌프를 눌러 높이를 고르게 맞추세요.', 'cn_lab', plasma(4)),
  single('cn_power_grid', '전력망 재부팅', '중계기를 전부 켜세요. 누르면 옆 칸도 같이 바뀌어요.', 'cn_power', relay(4)),
  single('cn_store_shelf', '선반 높이 맞추기', '승강 선반 레버를 초록 눈금에 맞추세요.', 'cn_store', levers(4, 6)),
  single('cn_cable_w_oil', '도르래 기름칠', '도르래가 한 바퀴 돌 때까지 누르고 있으세요.', 'cn_cable_w', hold(7500)),
  single('cn_crystal_mine', '수정 채굴', '드릴을 눌러 수정 지층에서 멈추세요.', 'cn_crystal', drill(2, 12)),
  // ── 동쪽 절벽 ──
  single('cn_beacon_reboot', '신호탑 중계기', '중계기를 전부 켜세요. 누르면 옆 칸도 같이 바뀌어요.', 'cn_beacon', relay(3)),
  single('cn_observ_lens', '망원경 렌즈 냉각', '냉각기가 다 돌 때까지 누르고 있으세요.', 'cn_observ', hold(8500)),
  single('cn_archive_sort', '기록 수정판 정리', '기록 수정판을 어두운 것부터 밝은 순서로 꽂으세요.', 'cn_archive', crystal(6)),
  single('cn_med_cells', '이상 세포 찾기', '모양이 다른 세포 하나를 골라내세요.', 'cn_med', specimen(3)),
  single('cn_med_antidote', '해독제 합성', '합성기가 다 돌 때까지 누르고 있으세요.', 'cn_med', hold(7000)),
  single('cn_hangar_route', '드론 정찰 경로', '견본과 같은 비행 경로를 이으세요.', 'cn_hangar', stars(6, 6)),
  single('cn_hangar_pitch', '프로펠러 피치', '프로펠러 레버를 초록 눈금에 맞추세요.', 'cn_hangar', levers(3, 5)),
  single('cn_reactor_cool', '정제탑 냉각', '냉각수 펌프를 끝까지 누르고 있으세요.', 'cn_reactor', hold(8000)),
  single('cn_drill_rod', '시추봉 교체', '새 시추봉으로 시험 시료 두 개를 뜨세요.', 'cn_drill', drill(2, 12)),
]);

/** 이 맵의 위기: 일식 정전(시야) + 협곡 지진(제한 시간 · 케이블 정지) */
export const CANYON_CRISES = Object.freeze(['cn_eclipse', 'cn_quake']);
