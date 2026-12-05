// 정치인 — 시민팀. 투표로 추방되지 않는다(ejectImmune). 최다 득표를 받으면 결과에 "정치인은 추방되지 않았습니다."
//   판정은 systems/meeting.js resolveMeeting이 이 속성만 보고 한다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'politician',
  name: '정치인',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '투표에서 추방되지 않습니다.',
  iconId: 'rolePolitician',
  color: '#3e63dd',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  ejectImmune: true,
  visionSetting: 'visionCrew',
  countSetting: 'rolePolitician',
  abilities: [],
  hooks: {},
};
