// ──────────────────────────────────────────────────────────────
//  샘플 직업: 경찰 (레지스트리에 등록되어 있지 않음!)
// ──────────────────────────────────────────────────────────────
//  "새 직업을 이렇게 만든다"를 보여주는 예시 파일이다.
//  실제로 쓰려면:
//    1) 이 파일을 roles/police.js 로 복사하고 TODO를 구현한다.
//    2) roles/index.js 의 ROLE_DEFS 배열에 import 해서 추가한다.
//    3) roles/distribution.js 의 citizen.special 에
//         { roleId: 'police', minPlayers: 6 }
//       처럼 넣으면 6명 이상일 때 시민 한 자리가 경찰로 바뀐다.
//  그 외 시스템 코드(game.js, lobby.js, winCheck.js 등)는 손대지 않는다.
//  - team / countsAs 가 'citizen' 이므로 승패 판정에서 시민으로 센다.
//  - abilities 배열을 클라가 읽어 능력 버튼(키 E)을 자동으로 만든다(다음 단계).
// ──────────────────────────────────────────────────────────────
import { PHASE, TEAM } from '../../shared/constants.js';

export default {
  id: 'police',
  name: '경찰',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '회의 중 한 번, 한 사람이 마피아 팀인지 조사할 수 있습니다.',
  color: '#3498db',
  hasMissions: true,
  seesTeammates: false,
  visionSetting: 'visionCrew', // 시야 반경 설정 키 (서버 시야 필터·클라 시야 마스크가 사용)

  abilities: [
    {
      id: 'investigate',
      name: '조사',
      key: 'E',
      description: '회의 중 1회, 대상 1명의 소속 팀을 확인합니다.',
      cooldown: null,
      target: 'player', // 거리 무관, 아무 플레이어
      usableIn: [PHASE.MEETING_DISCUSS, PHASE.MEETING_VOTE],
      uses: 1, // 게임당 1회
      canUse(ctx) {
        const used = ctx.player.state.investigateUsed ?? 0;
        return ctx.player.alive && used < 1;
      },
      use(ctx, targetId) {
        const target = ctx.game.getPlayer(targetId);
        if (!target) return;
        ctx.player.state.investigateUsed = (ctx.player.state.investigateUsed ?? 0) + 1;
        // 결과는 본인에게만: 직업 이름이 아니라 "팀"만 알려준다.
        const team = ctx.game.getRoleOf(target).team;
        ctx.sendPrivate({ t: 'abilityResult', ability: 'investigate', targetId, team });
      },
    },
  ],

  hooks: {
    // 훅 예시: 회의가 시작될 때마다 무언가 하고 싶다면
    onMeetingStart(ctx) {
      void ctx; // TODO
    },
  },
};
