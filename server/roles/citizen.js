// 시민 — 미션을 수행하고 회의에서 마피아를 찾아낸다. 특수 능력 없음.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'citizen',
  name: '시민',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '우주선의 승무원. 미션을 완수하고 회의에서 침입자를 찾아내세요.',
  iconId: 'roleCitizen', // 직업 아이콘 (client/js/icons.js)
  color: '#1abc9c',
  hasMissions: true,
  fakeMissions: false, // 가짜 미션 목록(진행도에 영향 없음, 겉모습은 진짜와 같음)
  seesTeammates: false,
  visionSetting: 'visionCrew', // 시야 반경 설정 키 (서버 시야 필터·클라 시야 마스크가 사용)
  abilities: [],
  hooks: {},
};
