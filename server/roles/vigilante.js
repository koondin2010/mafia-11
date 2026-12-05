// 자경단 — 게임 전체에서 딱 한 번 킬을 할 수 있는 승무원. 대상 팀은 가리지 않는다(잘못 쏘면 시민이 죽는다).
// 킬 판정은 마피아와 같은 파이프라인(systems/kill.js)을 쓴다. 횟수 제한은 능력의 uses 속성을 시스템이 본다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'vigilante',
  name: '자경단',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '딱 한 번, 가까이 있는 사람을 제거할 수 있습니다. 신중하게 고르세요.',
  iconId: 'roleVigilante', // 직업 아이콘 (client/js/icons.js)
  color: '#8e4ec6',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleVigilante',
  abilities: [
    {
      id: 'kill',
      name: '처단',
      key: 'Q',
      iconId: 'blade',
      description: '게임당 한 번, 사거리 안의 한 명을 제거합니다.',
      cooldown: 'killCooldown',
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'any',
      phases: ['playing'],
      uses: 1,
      canUse() { return true; },
      use(ctx, target, ability) {
        return ctx.game.kill(ctx.player, target, ability);
      },
    },
  ],
  hooks: {},
};
