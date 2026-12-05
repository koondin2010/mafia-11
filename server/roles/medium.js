// 영매사 — 시민팀. 전용 능력으로 지금 유령(죽은 사람)이 몇 명인지 확인한다. 결과는 본인 화면 가운데에만.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'medium',
  name: '영매사',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '유령의 수를 확인합니다.',
  iconId: 'roleMedium',
  color: '#8e4ec6',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleMedium',
  abilities: [
    {
      id: 'seance',
      name: '교령',
      key: 'Q',
      iconId: 'ghostCount',
      description: '지금 유령이 몇 명인지 확인합니다.',
      cooldown: 30,
      initialCooldown: 30,
      target: 'none',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx) {
        let ghosts = 0;
        for (const p of ctx.game.players.values()) if (!p.alive) ghosts += 1;
        ctx.sendPrivate({ t: 'abilityResult', ability: 'seance', ghosts });
        return { ok: true };
      },
    },
  ],
  hooks: {},
};
