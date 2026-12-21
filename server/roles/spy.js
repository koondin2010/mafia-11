// 스파이 — 마피아팀. 처음엔 킬이 없다. 가짜 미션을 1개 더 받고(extraMissions), 가짜 미션을 전부 끝내면
// 골드건(쿨타임 절반 킬)이 해금된다. 해금은 game.unlockAbility — 시스템은 능력의 locked 속성만 본다.
import { TEAM } from '../../shared/constants.js';

const UNLOCK_READY_MS = 5000; // 해금 직후 바로 쓰지 못하게 짧은 대기

export default {
  id: 'spy',
  name: '스파이',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '추가 미션을 받습니다. 모든 가짜 미션을 끝내면 강력한 킬 능력을 얻습니다.',
  iconId: 'roleSpy',
  color: '#c9a227',
  hasMissions: false,
  fakeMissions: true,
  extraMissions: 1, // 방 설정 미션 수보다 하나 더(11 — 그 전엔 2)
  seesTeammates: true,
  visionSetting: 'visionMafia',
  canVent: true,
  countSetting: 'roleSpy',
  abilities: [
    {
      id: 'kill',
      name: '골드건',
      key: 'Q',
      iconId: 'gunGold',
      face: 'killIcon', // 금색 권총 + 작은 KILL
      description: '쿨타임이 절반인 킬. 가짜 미션을 모두 끝내면 쓸 수 있습니다.',
      cooldown: 'killCooldown',
      cooldownScale: 0.5,
      initialCooldown: null,
      range: 'killRange',
      target: 'nearbyPlayer',
      targetHint: 'notTeammates',
      phases: ['playing'],
      locked: true,
      gold: true,
      uses: null,
      canTarget(ctx, target) {
        return ctx.game.getRoleOf(target)?.team !== ctx.game.getRoleOf(ctx.player)?.team;
      },
      canUse() { return true; },
      use(ctx, target, ability) {
        return ctx.game.kill(ctx.player, target, ability);
      },
    },
  ],
  hooks: {
    onFakeMissionComplete(ctx) {
      if (!ctx.allDone || ctx.player.unlocked?.kill) return;
      ctx.game.unlockAbility(ctx.player, 'kill', UNLOCK_READY_MS);
      ctx.sendPrivate({ t: 'abilityResult', ability: 'unlock', unlocked: 'kill', name: '골드건' });
    },
  },
};
