// MAFIA 11 — 외계 온실 테마 데이터 (순수 데이터). 미션 지점 위치는 server/map/greenhouseLayout.js의 stations.
// 장소·미션 id는 모든 맵에서 겹치지 않게 gh_ 로 시작한다(getMission/getLocation이 맵 구분 없이 찾는다).

export const GREENHOUSE = Object.freeze({ id: 'greenhouse', name: '외계 온실', fullName: '케플러 정원 돔' });

export const GREENHOUSE_LOCATIONS = Object.freeze([
  { id: 'gh_atrium', name: '중앙 돔', description: '분수와 긴급 회의 버튼이 있는 유리 돔 광장.' },
  { id: 'gh_nursery', name: '묘목장', description: '어린 외계 식물이 자라는 육묘 선반.' },
  { id: 'gh_hydro', name: '수경 재배실', description: '흙 없이 물로 키우는 재배 수로.' },
  { id: 'gh_fungi', name: '균류 동굴', description: '빛나는 버섯이 자라는 어두운 동굴.' },
  { id: 'gh_carniv', name: '식충 식물원', description: '사람만 한 덫잎이 입을 벌린 구역.' },
  { id: 'gh_vault', name: '종자 금고', description: '얼어붙은 씨앗 서랍이 늘어선 저온 금고.' },
  { id: 'gh_lab', name: '유전자 실험실', description: '현미경과 배양기가 놓인 실험실.' },
  { id: 'gh_pollen', name: '꽃가루 정원', description: '꽃과 수분 드론이 떠다니는 정원.' },
  { id: 'gh_compost', name: '퇴비장', description: '퇴비 통에서 김이 오르는 구석.' },
  { id: 'gh_lights', name: '조명 제어실', description: '돔 전체의 생장등을 조절하는 방.' },
  { id: 'gh_air', name: '공조실', description: '거대한 환기 팬이 도는 공기 정화실.' },
  { id: 'gh_pond', name: '연못 정원', description: '둥근 잎이 떠 있는 고요한 연못.' },
  { id: 'gh_canopy', name: '수관 전망대', description: '거대한 나무 꼭대기를 내려다보는 데크.' },
  { id: 'gh_shed', name: '농기구 창고', description: '삽과 호스, 씨앗 포대가 쌓인 창고.' },
]);

const hold = (ms) => ({ type: 'hold', params: { durationMs: ms } });
const wires = (n) => ({ type: 'wires', params: { count: n } });
const water = (pots, tol = 7) => ({ type: 'water', params: { pots, tolerance: tol } });
const prune = (leaves, bad) => ({ type: 'prune', params: { leaves, bad } });
const bloom = (flowers, length) => ({ type: 'bloom', params: { flowers, length } });
const seeds = (count) => ({ type: 'seeds', params: { count } });
const nutrient = (tol = 11) => ({ type: 'nutrient', params: { tolerance: tol } });
const pipes = (cols, rows) => ({ type: 'pipes', params: { cols, rows } });
const single = (id, name, desc, roomId, kind) => ({ id, name, desc, steps: [{ id: 'main', roomId, ...kind }] });

export const GREENHOUSE_MISSIONS = Object.freeze([
  {
    id: 'gh_seed_plant', name: '씨앗 파종', desc: '금고에서 씨앗을 고른 뒤 묘목장에 심고 물을 주세요.',
    steps: [{ id: 'pick', roomId: 'gh_vault', ...seeds(8) }, { id: 'sow', roomId: 'gh_nursery', ...water(4) }],
  },
  {
    id: 'gh_pollen_study', name: '꽃가루 분석', desc: '정원에서 꽃가루를 모으고 실험실에서 양액을 배합하세요.',
    steps: [{ id: 'collect', roomId: 'gh_pollen', ...bloom(6, 5) }, { id: 'mix', roomId: 'gh_lab', ...nutrient(11) }],
  },
  {
    id: 'gh_compost_feed', name: '퇴비 공급', desc: '퇴비를 뒤집어 숙성시키고 수경 수로에 거름 배관을 이으세요.',
    steps: [{ id: 'turn', roomId: 'gh_compost', ...hold(8000) }, { id: 'feed', roomId: 'gh_hydro', ...pipes(5, 3) }],
  },
  single('gh_fountain', '분수 배관 수리', '끊긴 분수 배관을 돌려 물길을 이으세요.', 'gh_atrium', pipes(5, 3)),
  single('gh_nursery_trim', '묘목 솎아 내기', '시든 떡잎만 골라 잘라 내세요.', 'gh_nursery', prune(10, 4)),
  single('gh_hydro_level', '수로 수위 맞추기', '수로마다 물을 표시선까지 채우세요.', 'gh_hydro', water(3, 6)),
  single('gh_fungi_prune', '독버섯 솎기', '색이 변한 버섯만 골라 뽑으세요.', 'gh_fungi', prune(12, 5)),
  single('gh_carniv_feed', '식충 식물 먹이', '덫잎이 다 닫힐 때까지 먹이 집게를 누르고 있으세요.', 'gh_carniv', hold(7500)),
  single('gh_carniv_trim', '시든 덫잎 정리', '갈색으로 시든 덫잎만 잘라 내세요.', 'gh_carniv', prune(9, 3)),
  single('gh_vault_sort', '종자 서랍 정리', '씨앗을 모양이 같은 서랍에 넣으세요.', 'gh_vault', seeds(7)),
  single('gh_lab_scope', '현미경 회로 복구', '끊어진 현미경 조명 회로를 이으세요.', 'gh_lab', wires(5)),
  single('gh_pollen_dance', '수분 드론 신호', '꽃이 피는 순서를 기억해 그대로 눌러 주세요.', 'gh_pollen', bloom(6, 4)),
  single('gh_grow_lamp', '생장등 색 맞추기', '세 가지 빛을 섞어 견본과 같은 색을 만드세요.', 'gh_lights', nutrient(10)),
  single('gh_air_purge', '공기 정화기 가동', '정화 필터가 다 돌 때까지 누르고 있으세요.', 'gh_air', hold(9000)),
  single('gh_pond_level', '연못 수위 조절', '연못 칸마다 물을 표시선까지 맞추세요.', 'gh_pond', water(4, 7)),
  single('gh_canopy_prune', '높은 가지 치기', '병든 가지만 골라 잘라 내세요.', 'gh_canopy', prune(10, 4)),
  single('gh_shed_sort', '씨앗 포대 정리', '포대에서 쏟아진 씨앗을 모양별로 담으세요.', 'gh_shed', seeds(6)),
  single('gh_shed_hose', '물 호스 연결', '창고 급수 호스 배관을 이으세요.', 'gh_shed', pipes(4, 3)),
]);

/** 이 맵의 위기 사보타주: 조명(시야) + 포자(제한 시간 · 느려짐) — 정의는 shared/constants.js SABOTAGE.CRISES */
export const GREENHOUSE_CRISES = Object.freeze(['gh_lights', 'gh_spores']);
