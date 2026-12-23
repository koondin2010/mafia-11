// 사이코소시오패스 — 중립. 사이코패스 설정이 2명이면 둘 다 이 직업(countRange [2,2] — 1명이면 일반 사이코패스).
//   · 처음엔 능력이 없다: 추적 버튼은 꺼진 채 보이고(showLocked), 투표로 추방되면 그냥 죽는다(승리 없음)
//   · 가짜 미션을 전부 끝내면 다른 사이코소시오패스의 이름이 뜨고 그쪽으로 화살표(pointers) + 버튼이 킬로 바뀐다
//   · 킬은 그 한 사람만(targetHint 'pointed' · canTarget) — 죽이면 원작 사이코패스(psycho)가 된다(game.changeRole)
//   · 승패 집계는 시민(countsAs: citizen), 자리도 시민팀 자리에서
import { TEAM, PHASE } from '../../shared/constants.js';
import { setPointer } from '../systems/pointers.js';

const UNLOCK_READY_MS = 3000;
const PTR = 'rival';

/** 같은 직업의 다른 한 사람(배정 직후 정한다) */
function findRival(game, me) {
  for (const p of game.players.values()) if (p.id !== me.id && p.roleId === me.roleId) return p;
  return null;
}

export default {
  id: 'psychosocio',
  name: '사이코소시오패스',
  team: TEAM.NEUTRAL,
  countsAs: TEAM.CITIZEN,
  description: '판에 둘이 있어요. 가짜 미션을 다 하면 다른 한 명이 누군지 알게 되고, 그 사람을 죽이면 사이코패스가 됩니다. 그 전에 추방되면 그냥 죽어요.',
  iconId: 'rolePsycho',
  color: '#c99a2e',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'rolePsycho',
  countRange: [2, 2],
  abilities: [
    {
      id: 'kill',
      name: '킬',
      key: 'Q',
      iconId: 'blade',
      face: 'kill',
      description: '다른 사이코소시오패스만 죽일 수 있습니다. 가짜 미션을 모두 끝내면 쓸 수 있어요.',
      cooldown: 'killCooldown',
      initialCooldown: null,
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'pointed',
      phases: ['playing'],
      locked: true,
      showLocked: true,
      lockedIcon: 'eyeTrack',
      lockedName: '추적',
      uses: null,
      canTarget(ctx, target) { return !!ctx.player.state.rivalId && target.id === ctx.player.state.rivalId; },
      canUse() { return true; },
      use(ctx, target, ability) {
        return ctx.game.kill(ctx.player, target, ability);
      },
    },
  ],
  hooks: {
    onAssigned(ctx) {
      ctx.player.state.rivalId = findRival(ctx.game, ctx.player)?.id ?? null;
    },
    onFakeMissionComplete(ctx) {
      if (!ctx.allDone || ctx.player.unlocked?.kill) return;
      const me = ctx.player;
      if (me.state.rivalId === undefined) me.state.rivalId = findRival(ctx.game, me)?.id ?? null;
      const rival = me.state.rivalId ? ctx.game.getPlayer(me.state.rivalId) : null;
      ctx.game.unlockAbility(me, 'kill', UNLOCK_READY_MS);
      if (rival) setPointer(me, PTR, { kind: 'player', playerId: rival.id });
      ctx.sendPrivate({ t: 'abilityResult', ability: 'rival', targetId: rival?.id ?? null, name: rival?.name ?? null, alive: !!rival?.alive });
    },
    onKill(ctx) {
      if (ctx.victim.id !== ctx.player.state.rivalId) return;
      // 상대를 잡으면 원작 사이코패스로 — 지금 킬(시체·쿨타임·승패)이 다 끝난 뒤
      ctx.game.afterAction(() => { if (ctx.game.phase === PHASE.PLAYING && ctx.player.alive && ctx.player.roleId === 'psychosocio') ctx.game.changeRole(ctx.player, 'psycho'); });
    },
  },
};
