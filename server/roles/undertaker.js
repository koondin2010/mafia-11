// 장의사 — 시민팀. 시체를 조사해 그 사람의 직업을 알아낸다(본인에게만).
//   패시브(seesInfection): 역병에 감염된 시체 표식이 보인다 → 조사 결과에도 감염 여부가 함께 나온다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'undertaker',
  name: '장의사',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '시체를 조사해 직업을 확인합니다. 역병에 감염된 시체를 알아볼 수 있습니다.',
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
        ctx.sendPrivate({
          t: 'abilityResult', ability: 'autopsy', bodyId: body.id,
          name: dead?.name ?? '', color: body.color, roleName: role?.name ?? '?', team: role?.team ?? null,
          infected: !!body.infection,
        });
        return { ok: true };
      },
    },
  ],
  hooks: {},
};
