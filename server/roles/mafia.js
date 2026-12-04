// 마피아 — 쿨타임마다 근처 플레이어를 제거한다.
import { PHASE, TEAM } from '../../shared/constants.js';

export default {
  id: 'mafia',
  name: '마피아',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '승무원 사이에 숨어든 침입자. 들키지 않게 승무원을 하나씩 제거하세요.',
  color: '#e74c3c',
  hasMissions: false, // 가짜 미션 목록을 보여준다(4단계)
  seesTeammates: true,
  visionSetting: 'visionMafia', // 시야 반경 설정 키 (서버 시야 필터·클라 시야 마스크가 사용)

  abilities: [
    {
      id: 'kill',
      name: '제거',
      key: 'Q',
      description: '사거리 안의 승무원 한 명을 제거합니다.',
      cooldown: 'killCooldown', // 설정 키 이름(초) 또는 숫자(초)
      target: 'nearbyPlayer',
      usableIn: [PHASE.PLAYING],
      uses: null, // null = 무제한
      canUse(ctx) {
        // TODO(3단계): 쿨타임·사거리·대상 생존 여부 검사
        return ctx.game.phase === PHASE.PLAYING && ctx.player.alive;
      },
      use(ctx, targetId) {
        // TODO(3단계): 킬 처리 → 대상 사망, 시체 생성, 쿨타임 리셋, 승패 판정
        void ctx; void targetId;
      },
    },
  ],

  hooks: {},
};
