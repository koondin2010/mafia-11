// 휘슬블로어 — 시민팀. 휘슬(F)을 가까운 사람에게 건다(새로 걸면 옮겨 감 — 제일 최근 한 명만).
//   내가 누군가에게 죽으면, 그 뒤 첫 회의의 투표가 시작될 때 휘슬이 걸린 사람에게만(살아 있으면) 범인이 알려진다
//   (휘파람 + 범인 카드에 초록 피 화살). 처리는 systems/meeting.js가 직업 속성 whistleToMarked만 보고 한다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'whistleblower',
  name: '휘슬블로어',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '가까운 사람에게 휘슬을 겁니다. 내가 죽으면 마지막으로 휘슬을 건 사람에게 범인이 알려집니다.',
  iconId: 'roleWhistle',
  color: '#5fc98a',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  whistleToMarked: true,
  visionSetting: 'visionCrew',
  countSetting: 'roleWhistle',
  abilities: [
    {
      id: 'whistle',
      name: '휘슬',
      key: 'F',
      iconId: 'whistle',
      sound: 'whistlePeep',
      description: '가까운 한 명에게 휘슬을 겁니다(마지막 한 명만 기억).',
      cooldown: 15,
      initialCooldown: 10,
      range: 2.5,
      target: 'nearbyPlayer',
      targetHint: 'any',
      phases: ['playing'],
      uses: null,
      canTarget(ctx, target) { return ctx.player.whistleTo !== target.id; },
      canUse() { return true; },
      use(ctx, target) {
        ctx.player.whistleTo = target.id;
        ctx.sendPrivate({ t: 'abilityResult', ability: 'whistle', targetId: target.id, name: target.name });
        return { ok: true };
      },
    },
  ],
  hooks: {},
};
