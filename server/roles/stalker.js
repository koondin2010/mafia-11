// 스토커 — 시민팀. 스토킹(Q, 5초): 가까운 사람을 찍으면 그 사람 쪽 화살표가 계속 뜬다(마지막 한 명만).
//   그 사람이 죽으면 화살표가 시체를 가리킨다(시체가 사라지면 화살표도 사라짐). 화살표는 systems/pointers.js.
import { TEAM } from '../../shared/constants.js';
import { setPointer } from '../systems/pointers.js';

export default {
  id: 'stalker',
  name: '스토커',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '가까운 사람을 찍어 계속 따라다닙니다. 마지막으로 찍은 사람 쪽에 화살표가 뜨고, 죽으면 시체를 가리킵니다.',
  iconId: 'roleStalker',
  color: '#7a5c99',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleStalker',
  abilities: [
    {
      id: 'stalk',
      name: '스토킹',
      key: 'Q',
      iconId: 'eyeTrack',
      sound: 'lockOn',
      description: '가까운 한 명을 찍어 화살표로 계속 추적합니다.',
      cooldown: 5,
      initialCooldown: 5,
      range: 2.5,
      target: 'nearbyPlayer',
      targetHint: 'any',
      phases: ['playing'],
      uses: null,
      canTarget(ctx, target) { return ctx.player.pointers?.stalk?.playerId !== target.id; },
      canUse() { return true; },
      use(ctx, target) {
        setPointer(ctx.player, 'stalk', { kind: 'player', playerId: target.id });
        ctx.sendPrivate({ t: 'abilityResult', ability: 'stalk', targetId: target.id, name: target.name });
        return { ok: true };
      },
    },
  ],
  hooks: {},
};
