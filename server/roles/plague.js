// 역병의사 — 마피아팀. 직접 킬은 게임당 한 번(uses: 1). 대신 시체에 역병을 감염시킬 수 있다.
//   · 시체 근처에서는 킬 버튼이 "감염"으로 바뀐다(같은 slot 'kill' — 클라가 대상이 있는 능력을 보여 준다)
//   · 감염된 시체 표시는 감염시킨 팀(마피아)에게만 보인다
//   · 감염된 시체를 다른 팀이 신고하면 신고자가 감염 → 그 회의가 끝나면 몸에 초록 연출 → 다음 회의가 열릴 때 사망
// 감염의 전파·발병·사망은 systems/infection.js가 시체/플레이어 상태만 보고 처리한다(직업 ID 분기 없음).
import { TEAM, INFECTION } from '../../shared/constants.js';
import { infectBody } from '../systems/infection.js';

export default {
  id: 'plague',
  name: '역병의사',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '킬은 한 번만 할 수 있지만, 시체에 역병을 감염시킵니다. 감염된 시체를 신고한 시민은 다음 회의 때 쓰러집니다. 마피아 중 혼자 남으면 킬을 기본 쿨타임으로 계속 쓸 수 있어요.',
  iconId: 'rolePlague',
  color: '#5f8f3e',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: true,
  visionSetting: 'visionMafia',
  canVent: true,
  countSetting: 'rolePlague',
  abilities: [
    // 같은 slot은 버튼 하나를 나눠 쓴다. 대상이 있는 능력 중 앞의 것이 보이고, 없으면 마지막(킬)이 보인다
    {
      id: 'infect',
      name: '감염',
      key: 'Q',
      iconId: 'biohazard',
      sound: 'infect',
      description: '가까운 시체에 역병을 감염시킵니다.',
      cooldown: 1,
      initialCooldown: null,
      range: INFECTION.INFECT_RANGE_TILES,
      target: 'nearbyBody',
      targetHint: 'uninfectedBody',
      slot: 'kill',
      phases: ['playing'],
      uses: null,
      canTarget(_ctx, body) { return !body.infection; }, // 이미 감염된 시체는 다시 못 한다
      canUse() { return true; },
      use(ctx, body) {
        return infectBody(ctx.game, body, ctx.player);
      },
    },
    {
      id: 'kill',
      name: '제거',
      key: 'Q',
      iconId: 'blade',
      face: 'kill',
      description: '게임당 한 번, 사거리 안의 승무원을 제거합니다. 마피아 중 혼자 남으면 제한이 풀려요.',
      cooldown: 'killCooldown',
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'notTeammates',
      slot: 'kill',
      phases: ['playing'],
      uses: 1,
      unlimitedWhenAlone: true, // 마피아팀 중 혼자 남으면 횟수 제한 없이 기본 쿨타임으로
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
