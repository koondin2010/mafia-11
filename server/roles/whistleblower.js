// 휘슬블로어 — 시민팀. 능력은 없다. 내 시체가 신고되면, 투표가 시작될 때
//   그 시체를 신고한 사람에게만(진영 무관) 범인이 알려진다(휘파람 + 범인 카드에 초록 피 화살).
//   처리는 systems/meeting.js가 직업 속성 whistleOnReport만 보고 한다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'whistleblower',
  name: '휘슬블로어',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '내 시체가 신고되면, 투표가 시작될 때 신고한 사람에게 범인을 알려 줍니다.',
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
