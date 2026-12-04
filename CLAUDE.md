# MAFIA 11

## 1. 프로젝트 소개

**MAFIA 11**은 2D 탑다운 실시간 멀티플레이 마피아 게임이다. 무대는 우주선이다. 설치 없이 브라우저 링크로 접속하고, 저사양 학교 노트북에서도 돌아가는 것을 목표로 한다. 친구끼리 방 코드로 모이고, 마피아팀과 시민팀이 대결한다.

### 실행 / 테스트
```bash
npm install
npm start            # http://localhost:3000  (PORT 환경변수로 변경)
npm run dev          # 파일 변경 시 자동 재시작
npm test             # node:test — winCheck, roles, emergency, lobby, game, theme
NODE_ENV=production npm start   # 운영 모드 (디버그 패널/디버그 메시지 비활성)
```
- 기술 스택(변경 금지): Node.js + Express + `ws` / 순수 HTML·CSS·JS(ES modules) + Canvas. 프레임워크·번들러·빌드 단계와 에셋 파일은 쓰지 않는다.
- 단일 프로세스, DB 없이 메모리에만 저장한다. 정적 파일은 서버가 서빙한다(`/` → `client/`, `/shared` → `shared/`). WebSocket 경로는 `/ws`.
- 기존 게임(어몽어스 등)의 캐릭터, 로고, 이름, 에셋은 쓰지 않는다. 캐릭터는 오리지널 디자인(물방울 몸통 + 외눈 + 안테나, `client/js/character.js`)이다.

## 2. 확정 설계

- **테마: 우주선.** 맵은 거대한 우주선 하나다(나중 단계에서 제작). 장소 이름과 미션 이름/설명은 전부 우주선 느낌으로 통일한다. 학교 테마는 쓰지 않는다.
- **게임 이름: MAFIA 11.** 타이틀, 브라우저 탭 제목, 문서 전부 이 이름을 쓴다.
- 서버가 모든 게임 상태의 단일 진실이다(server-authoritative). 직업 정보는 본인에게만 전송한다(마피아는 동료까지).
- 직업은 나중에 대량으로 세분화할 예정이다. 그래서 직업 시스템은 반드시 확장 가능하게 설계한다.
- 승리 조건
  - 마피아팀: 기본은 살아있는 마피아 수 ≥ 살아있는 시민팀 수. 설정에 따라 시민 전멸로 바꿀 수 있다.
  - 시민팀: 마피아 전원 제거, 또는 시민 미션 전부 완료.
- 마피아는 쿨타임마다 킬을 하고, 시민은 맵의 미션을 수행한다. 신고 또는 긴급 버튼 → 회의 → 토론 → 투표 → 추방 순서로 진행한다. 맵 중앙에 긴급 회의 버튼이 있는 방(`hub`)이 있다. 내 위치만 표시되는 미니맵/전체 지도가 있다.
- **긴급 회의 규칙 (중요)**
  - 플레이어별 긴급 회의 횟수 제한은 **없다**.
  - 대신 **메인 긴급 버튼 자체에 공용 쿨타임**이 있다. 시체 신고로 열린 회의든 긴급 버튼으로 열린 회의든, **회의가 끝나는 순간(RESULT 종료 후 PLAYING 복귀 시점)부터** 쿨타임이 시작된다. 그동안은 **모든 플레이어가 긴급 버튼을 쓸 수 없다**.
  - 게임 시작 직후에도 초기 쿨타임이 적용된다.
  - **시체 신고는 쿨타임의 영향을 받지 않는다.**
  - 쿨타임 값은 방 설정 `emergencyCooldown`(기본 30초, 10~120)과 `emergencyInitialCooldown`(기본 15초, 0~60)으로 조절한다.
  - "플레이어당 긴급 회의 횟수" 설정은 만들지 않는다.
- 페이즈: `LOBBY → ROLE_REVEAL → PLAYING → MEETING(DISCUSS → VOTE → RESULT) → PLAYING … → GAME_OVER → LOBBY`

### 1단계에서 정한 세부 규칙
- 방장은 준비 없이 시작할 수 있다. 시작 조건은 **최소 4명 + 방장 외 전원 준비**다.
- [대기실로 돌아가기]: 게임 중에는 **방장만** 누를 수 있고, 누르면 방 전체가 복귀한다. GAME_OVER 화면에서는 누구나 누를 수 있다. 복귀하면 설정은 유지되고 준비 상태는 초기화된다.
- 게임이 진행 중인 방에는 새로 입장할 수 없다.
- 채팅은 대기실(LOBBY)에서만 된다. 서버는 제어문자 제거와 길이 검사를 하고, 클라는 사용자 텍스트를 **항상 `textContent`로만 렌더**한다. 이것이 HTML 이스케이프 역할을 한다(`innerHTML`에 사용자 텍스트를 넣지 말 것).
- 세션 토큰은 localStorage(`mafia11.token`)에 저장해 create/join 때 서버로 보낸다. 재접속 복구는 6단계에서 다룬다.

## 3. 폴더 구조

```
mafia-11/
├─ server/
│  ├─ index.js          진입점: Express 정적 서빙 + ws 연결 (PORT, NODE_ENV)
│  ├─ net.js            JSON 파싱, 메시지 스키마(모양) 검증, 연결당 레이트리밋, 하트비트
│  ├─ lobby.js          방 생성/입장/퇴장, 설정, 준비, 색상, 채팅, 시작/복귀, 디버그 (값·권한·페이즈 검증)
│  ├─ game.js           Game 클래스: 페이즈 상태머신(전환표 기반), 이벤트 발행, 회의 소집
│  ├─ phaseTimer.js     페이즈 타이머 헬퍼(시작/연장/즉시만료/취소, 시계 주입 가능)
│  ├─ settings.js       방 설정 검증/보정, 마피아 수 계산
│  ├─ emergency.js      긴급 버튼 공용 쿨타임 (now 주입)
│  ├─ roles/
│  │  ├─ index.js       레지스트리, 스키마 검증, assignRoles, getVisibleRoleInfo, serializeRole, callRoleHook
│  │  ├─ distribution.js 직업 구성표(데이터)
│  │  ├─ mafia.js / citizen.js
│  │  └─ _example_police.js  등록 안 된 샘플 직업
│  └─ systems/winCheck.js    진영 카운트 + 미션 진행도만 보는 승패 판정 순수 함수
├─ client/
│  ├─ index.html, style.css
│  └─ js/
│     ├─ main.js        상태 사본 + 화면 전환 + 서버 메시지 처리
│     ├─ net.js         WebSocket (location.host 기준, wss 자동), 연결 실패 안내
│     ├─ dom.js         DOM 헬퍼 (텍스트는 textContent)
│     ├─ character.js   캐릭터 Canvas 그리기 (2단계 맵 렌더링에서 재사용)
│     └─ screens/       title.js, room.js, roleReveal.js, gamePlaceholder.js
├─ shared/              서버·클라 공용 ES 모듈
│  ├─ constants.js      메시지 타입, 페이즈·전환표, 설정 스키마(기본/최소/최대), 색상, 에러 코드, 제한값
│  └─ theme.js          우주선 테마: 장소 15곳, 미션 18개, 미니게임 유형
└─ test/                node:test (_helpers.js = 가짜 시계·클라이언트)
```

### 메시지 흐름
- C→S: `createRoom, joinRoom, leaveRoom, setSettings, setReady, setColor, chat, startGame, backToLobby, debug`
- S→C: `welcome, roomState, settings, chatMsg, roleReveal, phaseChange, leftRoom, error{code,msg}`
- 검증은 두 층이다. `net.js`가 모양(타입·필수 필드·크기)을 보고, `lobby.js`가 값의 범위·권한(방장)·페이즈를 본다.
- **직업이 담긴 모든 전송은 `getVisibleRoleInfo`를 거친다.** 대상은 `roomState`(플레이어별로 따로 생성)와 `roleReveal`(동료 목록)이다. `phaseChange`에는 직업 정보를 넣지 않는다. GAME_OVER의 전원 공개도 `roomState` + `revealAll`로 처리한다.

## 4. 새 직업 추가 방법

**체크리스트**
1. `server/roles/<id>.js` 파일 하나를 만든다(`_example_police.js` 복사 추천).
2. `server/roles/index.js`의 `ROLE_DEFS` 배열에 import해서 추가한다.
3. 몇 명일 때 등장할지 `server/roles/distribution.js`의 해당 진영 `special`에 넣는다.
4. 능력 로직은 직업 파일의 `abilities[].canUse/use`에, 이벤트 반응은 `hooks`에 쓴다.
5. `npm test`를 돌린다. 정의가 잘못되었으면 서버가 부팅 중에 에러를 낸다.
6. **하지 말 것:** `game.js`, `lobby.js`, `winCheck.js`에 `if (roleId === '...')`를 추가하지 말 것. 시스템 코드는 직업의 속성(`team`, `countsAs`, `seesTeammates`, `hasMissions`)과 훅만 참조한다.

**정의 형태**
```js
import { PHASE, TEAM } from '../../shared/constants.js';
export default {
  id: 'police', name: '경찰',
  team: TEAM.CITIZEN,          // 'mafia' | 'citizen' | 'neutral'
  countsAs: TEAM.CITIZEN,      // 승패 판정에서 어느 진영으로 셀지
  description: '회의 중 한 번, 한 사람의 팀을 조사합니다.',
  color: '#3498db',
  hasMissions: true,           // false면 가짜 미션 목록 표시
  seesTeammates: false,        // true면 같은 team의 직업이 보임
  abilities: [{
    id: 'investigate', name: '조사', key: 'E', description: '...',
    cooldown: null,            // 설정 키('killCooldown') | 초(number) | null
    target: 'player',          // 'nearbyPlayer' | 'player' | 'self' | 'none'
    usableIn: [PHASE.MEETING_DISCUSS, PHASE.MEETING_VOTE],
    uses: 1,                   // 게임당 횟수, null = 무제한
    canUse(ctx) { return ctx.player.alive && !ctx.player.state.used; },
    use(ctx, targetId) { /* ctx.game, ctx.player, ctx.now, ctx.sendPrivate(msg) */ },
  }],
  hooks: {                     // 전부 선택
    // onAssigned, onKillAttempt, onDeath, onMeetingStart,
    // onVoteCast, onVoteResolved, onMissionComplete, onRoundStart
  },
};
```
```js
// distribution.js — 6명 이상이면 시민 한 자리를 경찰로
citizen: { filler: 'citizen', special: [{ roleId: 'police', minPlayers: 6 }] },
```
- 클라는 `roleReveal.role.abilities`(함수가 빠진 공개 정의)를 보고 능력 버튼을 자동으로 만든다(2~3단계에서 구현).
- 새 **진영**(중립 등)을 추가하려면 `shared/constants.js`의 `TEAM`과 `server/systems/winCheck.js`의 `WIN_RULES`에 규칙 함수를 하나 추가한다.

## 5. 진행 상황

- [x] **1단계 — 틀**: 골격, 통신, 로비/방/대기실/설정/채팅, 페이즈 상태머신 + 타이머, 직업 시스템 골격(배정·정보노출·승패판정), 긴급 버튼 공용 쿨타임 로직, 우주선 테마 데이터, 테스트, 문서
- [ ] 2단계 — 맵·이동·미니맵·시야 (theme.js 장소로 우주선 맵 제작, `character.js` 재사용, `moveSpeed`·`vision*` 설정 사용)
- [ ] 3단계 — 킬·시체·유령 (`mafia.js`의 `kill.use` TODO, `killCooldown`·`killRange`)
- [ ] 4단계 — 미션 (theme.js `MISSIONS`, 미니게임 hold/wires/code, `Game.missionProgress` TODO, 마피아 가짜 미션)
- [ ] 5단계 — 회의·투표·승패 (`Game.resolveVotes` TODO, 회의 UI, `revealRoleOnEject`, HUD에 `emergencyRemainingMs`)
- [ ] 6단계 — 안정화·봇·배포 (세션 토큰으로 재접속 복구, 게임 중 이탈 처리, 봇, 배포)

### 디버그 (개발 모드 전용)
자리표시 게임 화면 아래에 있다. 버튼: 긴급 버튼(쿨타임 검사), 시체 신고(모의, 쿨타임 무시), 다음 페이즈(현재 페이즈 타이머 즉시 만료), 마피아/시민 승리.
