// 탐정 — 시민팀. 조사(Q): 가까운 사람이 이번 라운드(지난 회의 뒤)에 사람을 죽였는지 확인한다(20초).
//   추리(패시브): 투표에서 마피아팀에게 표를 던졌으면, 투표가 끝난 뒤 "추리에 성공했습니다"가 본인에게만 뜬다.
//   p.roundKills는 킬 경로(kill.js·bombs.js·삼키기)가 세고, 회의가 끝나면 0으로 돌아간다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'detective',
  name: '탐정',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '가까운 사람이 이번 라운드에 사람을 죽였는지 확인합니다. 마피아에게 투표하면 추리 성공을 알 수 있어요.',
  iconId: 'roleDetective',
  color: '#b08850',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleDetective',
  abilities: [
    {
      id: 'inspect',
      name: '조사',
      key: 'Q',
      iconId: 'magnifier',
      sound: 'scan',
      description: '가까운 한 명이 이번 라운드에 사람을 죽였는지 확인합니다.',
      cooldown: 20,
      initialCooldown: 10,
      range: 2.5,
      target: 'nearbyPlayer',
      targetHint: 'any',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx, target) {
        ctx.sendPrivate({ t: 'abilityResult', ability: 'inspect', targetId: target.id, name: target.name, killed: (target.roundKills ?? 0) > 0 });
        return { ok: true };
      },
    },
  ],
  hooks: {
    onVoteResolved(ctx) {
      const { game, player } = ctx;
      if (!player.alive) return;
      const target = game.meeting?.votes?.get(player.id);
      const t = target && target !== 'skip' ? game.getPlayer(target) : null;
      if (t && game.getRoleOf(t)?.team === TEAM.MAFIA) ctx.sendPrivate({ t: 'abilityResult', ability: 'deduce', name: t.name });
    },
  },
};
