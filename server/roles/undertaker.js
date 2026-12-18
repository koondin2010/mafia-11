// 장의사 — 시민팀. 시체를 조사해 그 사람의 직업을 알아낸다(본인에게만).
//   패시브(seesInfection): 역병에 감염된 시체 표식이 보인다 → 조사 결과에도 감염 여부가 함께 나온다.
import { TEAM, WORLD } from '../../shared/constants.js';
import { setPointer, setWaiting, endPointersToBody } from '../systems/pointers.js';

const TRACK_COOLDOWN = 30; // 추적: 조사보다 긴 쿨타임 — 가리킨 시체를 조사하거나 시체가 사라지면 그때부터 돈다

export default {
  id: 'undertaker',
  name: '장의사',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '시체를 조사해 직업을 확인합니다. 가장 먼 시체를 화살표로 찾을 수 있고, 역병에 감염된 시체를 알아볼 수 있습니다.',
  iconId: 'roleUndertaker',
  color: '#6b7a8f',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  seesInfection: true, // 감염된 시체 표식(스냅샷 bodies[].infected)을 받는다
  visionSetting: 'visionCrew',
  countSetting: 'roleUndertaker',
  abilities: [
    {
      id: 'autopsy',
      name: '조사',
      key: 'Q',
      iconId: 'magnifier',
      sound: 'scan',
      description: '가까운 시체 하나의 직업을 확인합니다.',
      cooldown: 15,
      initialCooldown: 10,
      range: 2.2,
      target: 'nearbyBody',
      targetHint: 'unexaminedBody',
      phases: ['playing'],
      uses: null,
      canTarget(ctx, body) { return !(ctx.player.state.examined ?? []).includes(body.id); },
      canUse() { return true; },
      use(ctx, body) {
        const dead = ctx.game.getPlayer(body.playerId);
        const role = dead ? ctx.game.getRoleOf(dead) : null;
        (ctx.player.state.examined ??= []).push(body.id);
        endPointersToBody(ctx.game, ctx.player, body.id, ctx.now); // 추적하던 시체면 화살표 끝 → 추적 쿨타임 시작
        ctx.sendPrivate({
          t: 'abilityResult', ability: 'autopsy', bodyId: body.id,
          name: dead?.name ?? '', color: body.color, roleName: role?.name ?? '?', team: role?.team ?? null,
          infected: !!body.infection,
        });
        return { ok: true };
      },
    },
    {
      id: 'track',
      name: '추적',
      key: 'F',
      iconId: 'arrowFar',
      sound: 'sonar',
      description: '아직 조사하지 않은 시체 중 가장 먼 시체를 화살표로 가리킵니다. 그 시체를 조사해야 다시 쓸 수 있어요.',
      cooldown: TRACK_COOLDOWN,
      initialCooldown: 15,
      target: 'none',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx) {
        const { game, player } = ctx;
        const examined = player.state.examined ?? [];
        let best = null, bd = -1;
        for (const b of game.bodies) {
          if (b.unreportable || examined.includes(b.id)) continue;
          const d = Math.hypot(b.x - player.x, b.y - player.y);
          if (d > bd) { bd = d; best = b; }
        }
        if (!best) {
          ctx.sendPrivate({ t: 'abilityResult', ability: 'track', found: false });
          return { ok: false, reason: 'noTarget', cooldownHandled: true }; // 시체가 없으면 쿨타임 없이 다시 누를 수 있다
        }
        setPointer(player, 'track', { kind: 'body', bodyId: best.id, onEndCooldown: { abilityId: 'track', ms: TRACK_COOLDOWN * 1000 } });
        setWaiting(player, 'track', true);
        ctx.sendPrivate({ t: 'abilityResult', ability: 'track', found: true, tiles: Math.round(bd / WORLD.TILE) });
        return { ok: true, cooldownHandled: true };
      },
    },
  ],
  hooks: {},
};
