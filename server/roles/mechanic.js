// 기계공 — 시민팀이지만 벤트를 쓸 수 있다(벤트 시스템은 직업 속성 canVent만 본다).
import { TEAM } from '../../shared/constants.js';
import { ventAction } from '../systems/vents.js';

export default {
  id: 'mechanic',
  name: '기계공',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '벤트를 드나들 수 있는 승무원. 한 번에 10초까지 머물 수 있고, 나온 뒤 15초가 지나야 다시 들어갈 수 있어요.',
  iconId: 'roleMechanic', // 직업 아이콘 (client/js/icons.js)
  color: '#4a7fb5',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  canVent: true,
  ventCooldown: 15, // 벤트에서 나온 뒤 다시 들어가기까지(초) — 쿨타임은 능력 id 'vent'에 걸린다
  ventMaxSec: 10, // 한 번 들어가면 최대 10초 — 다 되면 강제로 나온다
  countSetting: 'roleMechanic',
  abilities: [
    {
      id: 'vent', // 벤트 시스템이 나올 때 이 id로 쿨타임을 건다(직업 속성 ventCooldown)
      name: '벤트',
      key: 'Q',
      iconId: 'vent',
      description: '가까운 벤트로 들어갑니다. 10초 안에 나와야 하고, 나온 뒤 15초 쿨타임.',
      cooldown: 15,
      initialCooldown: null,
      target: 'nearbyVent',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx, vent) {
        const r = ventAction(ctx.game, ctx.player.id, { action: 'enter', ventId: vent.id });
        return { ...r, cooldownHandled: true }; // 쿨타임은 나올 때 시작(vents.js)
      },
    },
  ],
  hooks: {},
};
