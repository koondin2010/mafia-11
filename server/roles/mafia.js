// 마피아 — 쿨타임마다 근처 승무원을 제거한다.
// 킬 판정(쿨타임·사거리·벽·대상 조건)은 시스템(systems/abilities.js)이 이 정의의 속성만 보고 한다.
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'mafia',
  name: '마피아',
  team: TEAM.MAFIA,
  countsAs: TEAM.MAFIA,
  description: '승무원 사이에 숨어든 침입자. 들키지 않게 승무원을 하나씩 제거하세요.',
  iconId: 'roleMafia', // 직업 아이콘 (client/js/icons.js)
  color: '#e74c3c',
  hasMissions: false, // 진짜 미션 없음 (진행도에 기여하지 않는다)
  fakeMissions: true, // 가짜 미션 목록(진행도에 영향 없음, 겉모습은 진짜와 같음)
  seesTeammates: true,
  visionSetting: 'visionMafia', // 시야 반경 설정 키 (서버 시야 필터·클라 시야 마스크가 사용)
  canVent: true, // 벤트 사용 (systems/vents.js가 이 속성만 본다)
  voteWeight: 1, // 투표 가중치 (systems/vote.js가 이 속성만 본다)

  abilities: [
    {
      id: 'kill',
      name: '제거',
      key: 'Q',
      iconId: 'blade',
      face: 'kill', // 버튼에 KILL 글자
      description: '사거리 안의 승무원 한 명을 제거합니다.',
      cooldown: 'killCooldown', // 설정 키 이름(초) 또는 숫자(초)
      initialCooldown: 'killInitialCooldown', // 게임 시작 직후 대기
      range: 'killRange', // 설정 키(short|normal|long → RANGE_PRESETS) 또는 타일 수
      target: 'nearbyPlayer',
      targetHint: 'notTeammates', // 클라 하이라이트용 설명. 실제 판정은 canTarget
      phases: ['playing'], // 'playing' | 'meeting' — 어느 페이즈에 쓸 수 있는지
      uses: null, // null = 무제한
      /** 같은 팀은 대상이 될 수 없다 */
      canTarget(ctx, target) {
        return ctx.game.getRoleOf(target)?.team !== ctx.game.getRoleOf(ctx.player)?.team;
      },
      canUse() {
        return true; // 생존·쿨타임·사거리·벽 검사는 시스템이 공통으로 한다
      },
      /** 킬 파이프라인(systems/kill.js) 실행. 쿨타임도 파이프라인이 건다 */
      use(ctx, target, ability) {
        return ctx.game.kill(ctx.player, target, ability);
      },
    },
  ],

  hooks: {},
};
