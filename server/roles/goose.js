// 캐나다 거위 — 킬을 당해 직접 죽으면, 죽인 사람이 그 자리에서 캐나다 거위를 신고하게 된다(즉시 회의).
// 킬 시스템·회의 시스템은 손대지 않는다: onDeath 훅에서 game.forceReport(...)를 "킬 처리가 끝난 뒤"로 예약한다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'goose',
  name: '캐나다 거위',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '킬을 당해 직접 죽으면, 죽인 대상이 당신을 즉시 신고하게 됩니다.',
  iconId: 'roleGoose', // 직업 아이콘 (client/js/icons.js)
  color: '#c98a3e',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleGoose', // 대기실 설정 "직업 → 시민팀 → 캐나다 거위" 인원
  abilities: [],
  hooks: {
    onDeath(ctx) {
      if (ctx.cause !== 'kill' || !ctx.killer || !ctx.body) return;
      // 킬 파이프라인(쿨타임·승패 판정)이 끝난 뒤 실행된다. 그 사이 게임이 끝났으면 회의는 열리지 않는다
      ctx.game.afterAction(() => ctx.game.forceReport(ctx.killer.id, ctx.body.id));
    },
  },
};
