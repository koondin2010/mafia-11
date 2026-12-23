// 사이코패스 — 중립. 능력은 없다. 투표로 추방되면 혼자 승리한다.
//   · 승패 집계(마피아 동수 판정 등)에서는 시민으로 센다(countsAs: citizen) — 자리도 시민팀 자리에서 뽑는다
//   · 시민이 마피아를 다 잡아 이기거나 마피아가 이기면 사이코패스는 패배(팀이 다르므로)
//   · 추방되면 onDeath(cause 'eject') → game.declareWin(...) — 결과 화면을 보여 준 뒤 게임이 끝난다
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'psycho',
  name: '사이코패스',
  team: TEAM.NEUTRAL,
  countsAs: TEAM.CITIZEN,
  description: '투표를 통해 자신이 추방되면 승리합니다! 의심을 사도록 머리를 쓰세요.',
  iconId: 'rolePsycho',
  color: '#e0b43a',
  hasMissions: false, // 진행도에 기여하지 않는다 (가짜 미션 목록으로 섞여 든다)
  fakeMissions: true,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'rolePsycho',
  countRange: [1, 1], // 2명으로 하면 둘 다 사이코소시오패스(psychosocio.js)
  abilities: [],
  hooks: {
    onDeath(ctx) {
      if (ctx.cause !== 'eject') return;
      ctx.game.declareWin({ winner: TEAM.NEUTRAL, reason: 'psychoEjected', winnerIds: [ctx.player.id], winnerName: '사이코패스' });
    },
  },
};
