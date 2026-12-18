// 저격수 — 마피아팀. 게임에서 두 번(총알 2발), 투표 시간에 마피아가 아닌 사람 하나를 골라 직업을 맞힌다.
//   맞히면 그 사람이 그 자리에서 저격당해 죽고(시체 없음, 카드에 총알 자국), 틀리면 "저격수가 저격에 실패했습니다..."와 함께 저격수가 죽는다.
//   고를 수 있는 직업 목록 = 이번 판에 있는 마피아팀이 아닌 모든 직업(회의 시작 메시지 guessRoles — 능력 속성 guessRoles).
//   승패는 회의 결과를 보여 준 뒤 판정한다(afterMeeting).
import { PHASE, TEAM, S2C } from '../../shared/constants.js';
import { killPlayer } from '../systems/kill.js';
import { callRoleHook } from './index.js';
import { checkAllVoted } from '../systems/meeting.js';

function die(game, victim, killer, cause) {
  killPlayer(game, victim, { createBody: false, cause });
  if (killer) victim.killedBy = killer.id;
  callRoleHook(victim.roleId, 'onDeath', game.ctxFor(victim, { killer, cause }));
}

export default {
  id: 'sniper',
  name: '저격수',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '투표 시간에 두 번, 한 사람의 직업을 맞혀 저격합니다. 맞히면 그 사람이, 틀리면 내가 죽습니다.',
  iconId: 'roleSniper',
  color: '#a33b3b',
  hasMissions: false,
  fakeMissions: true,
  seesTeammates: true,
  visionSetting: 'visionMafia',
  canVent: true,
  countSetting: 'roleSniper',
  abilities: [
    {
      id: 'kill',
      name: '킬',
      key: 'Q',
      iconId: 'blade',
      face: 'kill',
      description: '사거리 안의 한 명을 제거합니다(쿨타임 2배).',
      cooldown: 'killCooldown',
      cooldownScale: 2, // 저격이 있는 대신 킬 쿨타임 2배
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'notTeammates',
      phases: ['playing'],
      uses: null,
      canTarget(ctx, target) { return ctx.game.getRoleOf(target)?.team !== ctx.game.getRoleOf(ctx.player)?.team; },
      canUse() { return true; },
      use(ctx, target, ability) { return ctx.game.kill(ctx.player, target, ability); },
    },
    {
      id: 'snipe',
      name: '저격',
      key: 'S',
      iconId: 'scope',
      description: '투표 시간에 한 사람의 직업을 맞혀 저격합니다(총알 2발, 회의마다 한 발).',
      cooldown: null,
      initialCooldown: null,
      target: 'anyAlivePlayer',
      phases: ['meeting'],
      usableIn: [PHASE.MEETING_VOTE],
      uses: 2,
      guessRoles: true,
      canTarget(ctx, target) { return ctx.game.getRoleOf(target)?.team !== TEAM.MAFIA; },
      // 회의마다 한 발만 — 두 발은 다른 회의에 나눠 쓴다
      canUse(ctx) { return typeof ctx.guess === 'string' && ctx.guess.length > 0 && ctx.player.state.snipedAt !== ctx.game.meeting?.startedAt; },
      use(ctx, target) {
        const { game, player } = ctx;
        player.state.snipedAt = game.meeting?.startedAt;
        const hit = target.roleId === ctx.guess;
        if (hit) {
          die(game, target, player, 'snipe');
          player.stats.kills += 1;
        } else {
          die(game, player, null, 'snipeFail');
        }
        game.emit('broadcast', { msg: { t: S2C.SNIPE, ok: hit, deadId: hit ? target.id : player.id } });
        checkAllVoted(game); // 죽은 사람은 투표에서 빠진다 — 남은 사람이 다 했으면 조기 종료
        return { ok: true };
      },
    },
  ],
  hooks: {},
};
