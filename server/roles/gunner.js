// 총잡이 — 마피아팀. 킬 사거리가 조금 더 길고, 대상에게 다가가지 않고 원격으로 쏜다(킬러는 제자리).
// 대신 킬 쿨타임은 마피아의 1.5배. 쏘는 순간 총격 연출 + 근처에 크게 들리는 총소리(fx: 'shot').
// 사거리·쿨타임·연출은 전부 능력 속성(rangeBonus·cooldownScale·teleport·fx)이고, 킬 시스템은 이 속성만 본다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'gunner',
  name: '총잡이',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '킬 사거리가 조금 더 길지만, 쿨타임도 1.5배입니다. 다가가지 않고 멀리서 쏩니다.',
  iconId: 'roleGunner',
  color: '#b5523b',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: true,
  visionSetting: 'visionMafia',
  canVent: true,
  countSetting: 'roleGunner', // 마피아팀 자리에서 먼저 채운다
  abilities: [
    {
      id: 'kill',
      name: '사격',
      key: 'Q',
      iconId: 'gun',
      face: 'killIcon', // 권총 + 작은 KILL
      description: '사거리 안의 승무원을 멀리서 쏩니다.',
      cooldown: 'killCooldown',
      cooldownScale: 1.5, // 마피아 킬 쿨타임의 1.5배(11 — 그 전엔 2배)
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      rangeBonus: 1.5, // 킬 사거리 + 1.5타일
      teleport: false, // 시체 위치로 이동하지 않는다
      fx: 'shot', // 총격 연출 + 총소리
      target: 'nearbyPlayer',
      targetHint: 'notTeammates',
      phases: ['playing'],
      uses: null,
      canTarget(ctx, target) {
        return ctx.game.getRoleOf(target)?.team !== ctx.game.getRoleOf(ctx.player)?.team;
      },
      canUse() { return true; },
      use(ctx, target, ability) {
        return ctx.game.kill(ctx.player, target, ability);
      },
    },
  ],
  hooks: {},
};
