// 폭탄마 — 마피아팀. 킬 대신 폭탄을 몰래 단다. 5초 뒤 받은 사람이 알아채고, 심은 순간부터 15초 뒤 터진다.
// 받은 사람은 3초 뒤부터 가까운 아무에게나 넘길 수 있다(systems/bombs.js — 직업과 무관한 공용 규칙).
// 터져 죽은 시체는 까맣게 타서 신고할 수 없다. 회의 동안 폭탄 시계는 멈춘다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'bomber',
  name: '폭탄마',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '킬 대신 가까운 사람에게 몰래 폭탄을 답니다. 5초 뒤 그 사람이 알아채고, 단 순간부터 15초 뒤 터집니다. 받은 사람은 가까운 사람에게 넘길 수 있고(남은 시간 그대로), 터진 시체는 타 버려 신고할 수 없어요.',
  iconId: 'roleBomber',
  color: '#c0392b',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: true,
  visionSetting: 'visionMafia',
  canVent: true,
  countSetting: 'roleBomber', // 마피아팀 자리에서 먼저 채운다
  abilities: [
    {
      id: 'bomb',
      name: '폭탄',
      key: 'Q',
      iconId: 'bomb',
      description: '사거리 안의 한 명에게 몰래 폭탄을 답니다(쿨타임은 킬의 1.5배).',
      cooldown: 'killCooldown',
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'notTeammates',
      phases: ['playing'],
      uses: null,
      cooldownScale: 1.5, // 킬 쿨타임의 1.5배(11 — 10.24엔 2배)
      resetWithKill: true, // 회의가 끝나면 킬처럼 쿨타임을 처음부터
      sound: 'bombPlant',
      /** 동료가 아니고, 이미 폭탄을 든 사람이 아니어야 한다 */
      canTarget(ctx, target) {
        return ctx.game.getRoleOf(target)?.team !== ctx.game.getRoleOf(ctx.player)?.team && !ctx.game.holdsBomb(target);
      },
      canUse() { return true; },
      use(ctx, target) {
        return ctx.game.plantBomb(ctx.player, target);
      },
    },
  ],
  hooks: {},
};
