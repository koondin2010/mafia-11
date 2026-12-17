// MAFIA 11 — 고대 사원(MINDS) 테마 데이터 (순수 데이터). 미션 지점 위치는 server/map/templeLayout.js의 stations.
// 장소·미션 id는 tp_ 로 시작한다. 노란 사암으로 지은 고대 사원 — 서쪽은 밀림 풀과 덩굴에 덮인 폐허, 동쪽은 발굴대가 차린 첨단 장비 구역,
// 가운데와 남북은 돌 신전. 긴 돌 회랑 네 줄은 '굴러오는 돌' 길이다(돌 굴리기 사보타주 — server/systems/boulders.js).

export const TEMPLE = Object.freeze({ id: 'temple', name: '고대 사원', fullName: '마인즈 고대 사원 발굴지', minOutdoor: 0 });

export const TEMPLE_LOCATIONS = Object.freeze([
  { id: 'tp_hub', name: '태양 제단', description: '사원 한가운데 태양 원반이 새겨진 제단.' },
  // 북쪽 돌 신전
  { id: 'tp_hall', name: '대신전', description: '거대한 돌기둥이 늘어선 사원의 본당.' },
  { id: 'tp_tower', name: '별 관측탑', description: '옛 사제들이 별을 읽던 둥근 탑.' },
  // 서쪽 — 풀에 덮인 폐허
  { id: 'tp_ruins', name: '무너진 숙소', description: '천장이 내려앉아 덩굴이 자란 사제 숙소.', zone: 'overgrown' },
  { id: 'tp_garden', name: '이끼 정원', description: '돌바닥을 이끼와 풀이 뒤덮은 옛 정원.', zone: 'overgrown' },
  { id: 'tp_well', name: '덩굴 우물', description: '덩굴이 늘어진 깊은 우물.', zone: 'overgrown' },
  { id: 'tp_shrine', name: '뿌리 사당', description: '거대한 나무뿌리가 감싼 작은 사당.', zone: 'overgrown' },
  // 가운데·남쪽 돌 신전
  { id: 'tp_statue', name: '석상 회랑', description: '눈에 보석이 박힌 수호 석상들의 방.' },
  { id: 'tp_aqueduct', name: '수로', description: '사원에 물을 대던 돌 수로와 수문.' },
  { id: 'tp_tomb', name: '왕의 묘실', description: '황금 관이 놓인 지하 묘실.' },
  { id: 'tp_vault', name: '보물고', description: '돌 자물쇠로 잠긴 황금 보물고.' },
  { id: 'tp_library', name: '두루마리 서고', description: '사제들의 예언 두루마리가 쌓인 좁은 서고.' },
  { id: 'tp_oracle', name: '신탁의 방', description: '불씨 앞에서 신탁을 받던 둥근 방.' },
  { id: 'tp_pool', name: '성수 연못', description: '수로 물이 고이는 둥근 연못 마당.', zone: 'overgrown' },
  // 동쪽 — 발굴대의 첨단 장비
  { id: 'tp_camp', name: '발굴 본부', description: '발굴대가 차린 첨단 장비 천막.', zone: 'tech' },
  { id: 'tp_lab', name: '유물 분석실', description: '유물을 스캔하는 분석 장비가 놓인 방.', zone: 'tech' },
  { id: 'tp_gen', name: '발전기실', description: '사원 조명을 돌리는 휴대 발전기들.', zone: 'tech' },
  { id: 'tp_scan', name: '지하 레이더실', description: '땅속 공동을 찾는 지하 레이더.', zone: 'tech' },
  { id: 'tp_signal', name: '통신 천막', description: '발굴대가 바깥과 연락하는 안테나 천막.', zone: 'tech' },
]);

const hold = (ms) => ({ type: 'hold', params: { durationMs: ms } });
const levers = (n, tolerance = 6) => ({ type: 'levers', params: { count: n, tolerance } });
const wires = (n) => ({ type: 'wires', params: { count: n } });
const specimen = (rounds) => ({ type: 'specimen', params: { rounds, count: 6 } });
const glyphs = (length) => ({ type: 'glyphs', params: { length } });
const rings = (n = 3) => ({ type: 'rings', params: { rings: n } });
const brush = (size = 6) => ({ type: 'brush', params: { cols: 8, rows: 5, size } });
const dials = (count) => ({ type: 'dials', params: { count } });
const scanner = (finds = 2) => ({ type: 'scanner', params: { cols: 6, rows: 4, finds } });
const tiles = (rows = 5) => ({ type: 'tiles', params: { cols: 4, rows } });
const single = (id, name, desc, roomId, kind) => ({ id, name, desc, steps: [{ id: 'main', roomId, ...kind }] });

export const TEMPLE_MISSIONS = Object.freeze([
  // ── 연계 미션 ──
  {
    id: 'tp_relic', name: '유물 분석', desc: '왕의 묘실에서 유물을 털어 내고 분석실에서 분석기를 보정하세요.',
    steps: [{ id: 'dig', roomId: 'tp_tomb', ...brush(6) }, { id: 'scan', roomId: 'tp_lab', ...levers(3, 6) }],
  },
  {
    id: 'tp_map_read', name: '고대 지도 해독', desc: '대신전 석판의 문양을 읽고 지하 레이더로 그 자리를 찾으세요.',
    steps: [{ id: 'read', roomId: 'tp_hall', ...glyphs(5) }, { id: 'find', roomId: 'tp_scan', ...scanner(2) }],
  },
  {
    id: 'tp_water', name: '수로 열기', desc: '수로의 돌 다이얼을 열고 덩굴 우물에서 물을 퍼 올리세요.',
    steps: [{ id: 'open', roomId: 'tp_aqueduct', ...dials(3) }, { id: 'pump', roomId: 'tp_well', ...hold(7500) }],
  },
  {
    id: 'tp_power_line', name: '조명 전선 잇기', desc: '발전기를 돌린 뒤 발굴 본부에서 조명 전선을 이으세요.',
    steps: [{ id: 'start', roomId: 'tp_gen', ...hold(7000) }, { id: 'wire', roomId: 'tp_camp', ...wires(5) }],
  },
  {
    id: 'tp_star_record', name: '별 정렬 기록', desc: '관측탑 원반을 맞추고 뿌리 사당 석판에 그 문양을 새기세요.',
    steps: [{ id: 'align', roomId: 'tp_tower', ...rings(3) }, { id: 'carve', roomId: 'tp_shrine', ...glyphs(4) }],
  },
  {
    id: 'tp_prophecy', name: '예언 해독', desc: '서고 두루마리의 문양을 읽고 신탁의 방 원반을 그대로 맞추세요.',
    steps: [{ id: 'read', roomId: 'tp_library', ...glyphs(4) }, { id: 'align', roomId: 'tp_oracle', ...rings(3) }],
  },
  {
    id: 'tp_holy_water', name: '성수 시료', desc: '성수 연못에서 물을 길어 분석실에서 다른 시료를 골라내세요.',
    steps: [{ id: 'draw', roomId: 'tp_pool', ...hold(6000) }, { id: 'test', roomId: 'tp_lab', ...specimen(3) }],
  },
  // ── 한 방 미션 ──
  single('tp_hub_incense', '제단 향 피우기', '향이 다 탈 때까지 불씨를 지키세요.', 'tp_hub', hold(6500)),
  single('tp_hall_torch', '신전 횃불 갈기', '새 횃불에 불이 붙을 때까지 누르고 있으세요.', 'tp_hall', hold(7000)),
  single('tp_tower_mirror', '청동 거울 각도', '거울 레버를 초록 눈금에 맞추세요.', 'tp_tower', levers(3, 6)),
  single('tp_ruins_dig', '무너진 방 발굴', '흙을 털어 묻힌 유물을 드러내세요.', 'tp_ruins', brush(5)),
  single('tp_garden_moss', '이끼 낀 석판 털기', '이끼와 흙을 털어 석판을 드러내세요.', 'tp_garden', brush(7)),
  single('tp_garden_steps', '정원 디딤돌', '열쇠 문양 디딤돌만 밟아 정원을 건너세요.', 'tp_garden', tiles(4)),
  single('tp_well_lock', '우물 뚜껑 자물쇠', '열쇠 문양과 같게 다이얼을 돌리세요.', 'tp_well', dials(3)),
  single('tp_shrine_plates', '사당 압력판', '열쇠 문양 판만 밟아 사당 안쪽까지 가세요.', 'tp_shrine', tiles(5)),
  single('tp_statue_eyes', '석상 눈 맞추기', '원반을 돌려 석상의 눈을 태양에 맞추세요.', 'tp_statue', rings(3)),
  single('tp_statue_clean', '석상 받침 털기', '받침에 묻은 흙을 털어 문양을 드러내세요.', 'tp_statue', brush(5)),
  single('tp_aqueduct_gate', '수문 문양', '수문 석판의 문양을 순서대로 누르세요.', 'tp_aqueduct', glyphs(4)),
  single('tp_tomb_trap', '묘실 함정 건너기', '열쇠 문양 판만 밟아 관 앞까지 가세요.', 'tp_tomb', tiles(5)),
  single('tp_vault_lock', '보물고 자물쇠', '열쇠 문양과 같게 네 다이얼을 돌리세요.', 'tp_vault', dials(4)),
  single('tp_vault_disc', '보물고 원반', '원반을 돌려 금빛 홈을 모두 맞추세요.', 'tp_vault', rings(3)),
  single('tp_camp_drone', '드론 탐지 자료', '탐지기로 땅속 유물 두 개를 찾으세요.', 'tp_camp', scanner(2)),
  single('tp_lab_sort', '유물 감별', '혼자 다르게 생긴 유물을 골라내세요.', 'tp_lab', specimen(3)),
  single('tp_gen_fuel', '발전기 연료 조절', '연료 레버를 초록 눈금에 맞추세요.', 'tp_gen', levers(4, 6)),
  single('tp_library_scroll', '두루마리 봉인', '봉인 문양을 순서대로 누르세요.', 'tp_library', glyphs(5)),
  single('tp_pool_lotus', '연꽃 디딤돌', '열쇠 문양 연잎만 밟아 연못을 건너세요.', 'tp_pool', tiles(4)),
  single('tp_oracle_flame', '신탁 불씨', '불씨가 살아날 때까지 풀무를 누르고 있으세요.', 'tp_oracle', hold(6500)),
  single('tp_signal_antenna', '안테나 각도', '안테나 레버를 초록 눈금에 맞추세요.', 'tp_signal', levers(3, 6)),
  single('tp_signal_relay', '통신 중계선', '끊어진 중계선을 같은 색끼리 이으세요.', 'tp_signal', wires(5)),
  single('tp_scan_cave', '지하 공동 탐지', '레이더로 땅속 공동 세 곳을 찾으세요.', 'tp_scan', scanner(3)),
]);

/** 이 맵의 위기: 횃불 소등(시야) 하나 — 고유 사보타주는 '돌 굴리기'(위기 아님, boulders.js) */
export const TEMPLE_CRISES = Object.freeze(['tp_dark']);
