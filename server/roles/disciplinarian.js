// 군기반장 — 마피아팀. 기본 킬 + "군기": 가까운 시민에게 표식을 붙이면 다음 회의가 끝날 때까지 유지되고,
// 그 회의에서 대상은 채팅을 칠 수 없다. 다른 사람에게 쓰면 표식은 가장 최근 대상으로 옮겨 간다.
// 표식은 군기반장 본인과 유령에게만 보인다(systems/marks.js).
import { TEAM } from '../../shared/constants.js';
import mafia from './mafia.js';
import { setMark, hasMark } from '../systems/marks.js';

export default {
  id: 'disciplinarian',
  name: '군기반장',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '회의 시간에 한 명을 음소거시킵니다. 가까운 승무원에게 군기를 잡으면 다음 회의에서 그 사람은 채팅할 수 없습니다.',
  iconId: 'roleDisciplinarian',
  color: '#a35a2a',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: true,
  visionSetting: 'visionMafia',
  canVent: true,
  countSetting: 'roleDisciplinarian',
  abilities: [
    mafia.abilities[0],
    {
      id: 'discipline',
      name: '군기',
      key: 'F',
      iconId: 'whistle',
      sound: 'disciplineWhistle', // 본인에게만: 짧은 호루라기 삑
      description: '가까운 승무원 한 명에게 군기를 잡습니다. 다음 회의에서 그 사람은 채팅할 수 없습니다.',
      cooldown: 25,
      initialCooldown: 15,
      range: 2.5,
      target: 'nearbyPlayer',
      targetHint: 'unmarked',
      phases: ['playing'],
      uses: null,
      canTarget(ctx, target) {
        if (ctx.game.getRoleOf(target)?.team === ctx.game.getRoleOf(ctx.player)?.team) return false;
        return !hasMark(ctx.game, target.id); // 이미 군기 먹은 사람에게는 못 쓴다
      },
      canUse() { return true; },
      use(ctx, target) {
        return setMark(ctx.game, ctx.player, target, { kind: 'discipline', mutes: true });
      },
    },
  ],
  hooks: {},
};
