// 보안관(예전 자경단 — id·설정 키는 그대로 vigilante·roleVigilante) — 시민팀.
//   킬을 쿨타임마다 쓸 수 있다(킬 쿨타임·사거리 설정). 대신 시민팀을 직접 죽이면 자기도 죽는다(오발).
//   연인이 따라 죽는 것은 직접 죽인 것이 아니라 상관없다 — 직접 쏜 대상의 팀만 본다. 중립은 시민이 아니다.
import { PHASE, TEAM } from '../../shared/constants.js';
import { killPlayer } from '../systems/kill.js';
import { callRoleHook } from './index.js';
import { checkGameEnd } from '../systems/gameEnd.js';

export default {
  id: 'vigilante',
  name: '보안관',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '쿨타임마다 가까운 사람을 쏠 수 있습니다. 하지만 시민을 쏘면 나도 죽습니다.',
  iconId: 'roleVigilante', // 직업 아이콘 (client/js/icons.js)
  color: '#8e4ec6',
  hasMissions: true,
  fakeMissions: false,
  seesTeammates: false,
  visionSetting: 'visionCrew',
  countSetting: 'roleVigilante',
  abilities: [
    {
      id: 'kill',
      name: '사격',
      key: 'Q',
      iconId: 'gun',
      fx: 'shot', // 총격 연출 + 총소리(총잡이와 같음)
      teleport: false, // 쏘는 거라 시체 자리로 가지 않는다
      description: '사거리 안의 한 명을 쏩니다. 시민이면 나도 죽어요.',
      cooldown: 'killCooldown',
      initialCooldown: 'killInitialCooldown',
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'any',
      phases: ['playing'],
      uses: null,
      canUse() { return true; },
      use(ctx, target, ability) {
        const { game, player } = ctx;
        const misfire = game.getRoleOf(target)?.team === TEAM.CITIZEN;
        const r = game.kill(player, target, ability);
        if (r.ok && misfire && player.alive && game.phase === PHASE.PLAYING) {
          const body = killPlayer(game, player, { cause: 'misfire' });
          callRoleHook(player.roleId, 'onDeath', game.ctxFor(player, { killer: null, cause: 'misfire', body }));
          checkGameEnd(game);
        }
        return r;
      },
    },
  ],
  hooks: {},
};
