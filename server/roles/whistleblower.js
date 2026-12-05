// 휘슬블로어 — 시민팀. 능력은 없다. 내 시체가 신고되면, 투표가 시작될 때
//   마피아가 아닌(canSabotage 아님) 산 사람 한 명에게만 범인이 알려진다(휘파람 + 범인 카드에 초록 피 화살).
//   처리는 systems/meeting.js가 직업 속성 whistleOnReport만 보고 한다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'whistleblower',
  name: '휘슬블로어',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '내 시체가 신고되면, 투표가 시작될 때 마피아가 아닌 누군가 한 명에게 범인을 알려 줍니다.',
  iconId: 'roleWhistle',
  color: '#5fc98a',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  whistleOnReport: true,
  visionSetting: 'visionCrew',
  countSetting: 'roleWhistle',
  abilities: [],
  hooks: {},
};
