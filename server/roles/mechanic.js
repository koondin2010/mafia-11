// 기계공 — 시민팀이지만 벤트를 쓸 수 있다(벤트 시스템은 직업 속성 canVent만 본다).
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'mechanic',
  name: '기계공',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '벤트를 드나들 수 있는 승무원. 벤트로 빠르게 이동하며 미션을 완수하세요.',
  iconId: 'roleMechanic', // 직업 아이콘 (client/js/icons.js)
  color: '#4a7fb5',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  canVent: true,
  countSetting: 'roleMechanic',
  abilities: [],
  hooks: {},
};
