// 영매사 — 시민팀. 전용 능력으로 지금 유령(죽은 사람)이 몇 명인지 확인한다. 결과는 본인 화면 가운데에만.
import { TEAM } from '../../shared/constants.js';
import { setPointer } from '../systems/pointers.js';

const GHOST_ARROW_MS = 3000; // 교령 뒤 유령 위치 화살표가 떠 있는 시간

export default {
  id: 'medium',
  name: '영매사',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '유령의 수를 확인하고, 잠깐 유령들이 있는 쪽을 화살표로 봅니다.',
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
      sound: 'seance',
      description: '지금 유령이 몇 명인지 확인하고, 3초 동안 유령 위치를 화살표로 봅니다.',
      cooldown: 10,
      initialCooldown: 10,
      target: 'none',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx) {
        let ghosts = 0;
        const points = [];
        for (const p of ctx.game.players.values()) {
          if (p.alive) continue;
          ghosts += 1;
          points.push({ x: p.x, y: p.y }); // 쓴 순간의 위치(따라가지 않는다)
        }
        if (points.length) setPointer(ctx.player, 'seance', { kind: 'points', points, until: ctx.now + GHOST_ARROW_MS / ctx.game.timeScale });
        ctx.sendPrivate({ t: 'abilityResult', ability: 'seance', ghosts });
        return { ok: true };
      },
    },
  ],
  hooks: {},
};
