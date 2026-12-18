// 아옵 — 중립. 시민도 마피아도 아닌 단독 생존형: 산 사람을 통째로 삼킨다(시체 없음).
//   · 삼키기(eat): 킬과 같은 사거리·쿨타임 설정을 쓴다. 삼켜진 사람의 처리는 systems/belly.js
//   · 혼자 살아남으면 즉시 승리(soloKiller — winCheck.js). 살아 있는 동안엔 마피아를 다 잡아도 시민이 이기지 못한다
//   · 승패 집계(마피아 동수 판정 등)에서는 시민 자리로 센다(countsAs: citizen) — 자리도 시민팀 자리에서 뽑는다
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'aop',
  name: '아옵',
  team: TEAM.NEUTRAL,
  countsAs: TEAM.CITIZEN,
  description: '살아 있는 사람을 통째로 삼킵니다. 시체는 남지 않아요. 마지막까지 혼자 살아남으면 승리!',
  iconId: 'roleAop',
  color: '#c46ad9',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleAop',
  revealNameOnEject: true, // 추방되면 "마피아가 아니었습니다" 대신 "아옵이었습니다"
  soloKiller: true, // 혼자 남으면 단독 승리 · 살아 있는 동안 시민의 '마피아 전멸' 승리를 막는다
  abilities: [
    {
      id: 'eat',
      name: '삼키기',
      key: 'Q',
      iconId: 'mouth',
      description: '사거리 안의 한 명을 통째로 삼킵니다. 회의가 열리면 소화돼요.',
      cooldown: 'killCooldown',
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      rangeBonus: 1, // 킬 사거리 + 1타일
      target: 'nearbyPlayer',
      targetHint: 'any',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx, target) {
        return ctx.game.swallow(ctx.player, target);
      },
    },
  ],
  hooks: {},
};
