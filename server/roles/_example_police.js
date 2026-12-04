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
//  - abilities 배열을 클라가 읽어 능력 버튼을 자동으로 만든다(client/js/abilities.js).
//  - 공통 검증(페이즈·생존·쿨타임·사거리·벽)은 systems/abilities.js가 한다. 직업은 직업만의 조건만 쓴다:
//      canTarget(ctx, target)  선택. 대상 조건 (예: 마피아 킬은 target 팀 ≠ 내 팀). false면 'invalidTarget'
//      canUse(ctx)             선택. 사용 조건
//      use(ctx, target)        실행(target = 검증된 플레이어 객체). { ok, reason?, cooldownHandled? }를 반환할 수 있다
//  - phases: ['playing'] | ['meeting'] | ['playing','meeting'] — 언제 쓸 수 있는지(기본 playing). 서버가 페이즈를 검증한다.
//  - target 'anyAlivePlayer': 거리 무관, 살아있는 다른 플레이어. 회의 화면의 플레이어 카드에 버튼이 자동으로 붙는다.
//  - uses: 게임당 횟수(null = 무제한). 시스템이 센다.
//  - voteWeight: 투표 가중치(기본 1). 예: 2면 이 직업의 한 표가 2표로 집계된다(systems/vote.js가 이 속성만 본다).
//  - 훅은 전부 선택이다. 반환값은 onKillAttempt만 의미가 있다({ cancel: true, reason }이면 킬 취소).
//      onKill(ctx: { victim })  내가 누군가를 죽였을 때(킬러 직업에서 호출)
//      onDeath(ctx: { killer }) 내가 죽었을 때(피해자 직업에서 호출)
// ──────────────────────────────────────────────────────────────
import { TEAM } from '../../shared/constants.js';

export default {
  id: 'police',
  name: '경찰',
  team: TEAM.CITIZEN,
  countsAs: TEAM.CITIZEN,
  description: '회의 중 한 번, 한 사람이 마피아 팀인지 조사할 수 있습니다.',
  color: '#3498db',
  hasMissions: true, // 진짜 미션 수행 (진행도에 반영)
  fakeMissions: false, // true면 가짜 목록 (hasMissions가 false일 때의 기본값)
  seesTeammates: false,
  visionSetting: 'visionCrew', // 시야 반경 설정 키 (서버 시야 필터·클라 시야 마스크가 사용)
  voteWeight: 1, // 투표 가중치(선택, 기본 1)

  abilities: [
    {
      id: 'investigate',
      name: '조사',
      key: 'E',
      description: '회의 중 1회, 대상 1명의 소속 팀을 확인합니다.',
      cooldown: null,
      iconId: 'dot',
      target: 'anyAlivePlayer', // 회의 중: 거리 무관, 살아있는 다른 플레이어
      phases: ['meeting'], // 토론·투표 중에만
      uses: 1, // 게임당 1회 (시스템이 센다)
      canTarget(ctx, target) {
        return target.id !== ctx.player.id; // 예시: 자기 자신은 조사할 수 없다
      },
      canUse(ctx) {
        return ctx.player.alive;
      },
      use(ctx, target) {
        // 결과는 본인에게만: 직업 이름이 아니라 "팀"만 알려준다.
        const team = ctx.game.getRoleOf(target).team;
        ctx.sendPrivate({ t: 'abilityResult', ability: 'investigate', targetId: target.id, team });
        return { ok: true };
      },
    },
  ],

  hooks: {
    // 훅 예시: 회의가 시작될 때마다 무언가 하고 싶다면
    onMeetingStart(ctx) {
      void ctx; // TODO
    },
    // 내가 죽었을 때 (반환값 무시)
    onDeath(ctx) {
      void ctx; // 예: 조사 기록 정리
    },
  },
};
