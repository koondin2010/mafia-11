# MAFIA 11

## 1. 프로젝트 소개

**MAFIA 11**은 2D 탑다운 실시간 멀티플레이 마피아 게임이다. 무대는 우주선이다. 설치 없이 브라우저 링크로 접속하고, 저사양 학교 노트북에서도 돌아가는 것을 목표로 한다. 친구끼리 방 코드로 모이고, 마피아팀과 시민팀이 대결한다.

### 실행 / 테스트
```bash
npm install
npm start            # http://localhost:3000  (PORT 환경변수로 변경)
npm run dev          # 파일 변경 시 자동 재시작
npm test             # node:test — winCheck, roles, emergency, lobby, game, theme, movement, vision, map
npm run validate-map # 맵 검증 + 허브→각 방 이동 시간 출력 (서버 부팅 때도 자동 실행, 실패 시 부팅 중단)
node tools/botClient.js --room ABCD --count 6 [--url ws://localhost:3000/ws]   # 테스트용 봇 입장·준비·랜덤 이동
NODE_ENV=production npm start   # 운영 모드 (디버그 패널/디버그 메시지 비활성)
```
- **작업 방식(사용자 승인):** 작업이 끝나고 `npm test`·`npm run validate-map`·화면 확인을 통과하면 `main`에 합쳐 push까지 한다(Render가 main을 자동 배포). 테스트가 실패하거나 찜찜한 점이 있으면 합치지 말고 먼저 보고한다.
- 기술 스택(변경 금지): Node.js + Express + `ws` / 순수 HTML·CSS·JS(ES modules) + Canvas. 프레임워크·번들러·빌드 단계와 에셋 파일은 쓰지 않는다.
- 단일 프로세스, DB 없이 메모리에만 저장한다. 정적 파일은 서버가 서빙한다(`/` → `client/`, `/shared` → `shared/`). WebSocket 경로는 `/ws`.
- 기존 게임(어몽어스 등)의 캐릭터, 로고, 이름, 에셋은 쓰지 않는다. 캐릭터는 오리지널 디자인(물방울 몸통 + 외눈 + 안테나, `client/js/render/character.js`)이다. **몸통·눈·안테나 모양은 바꾸지 않는다**(인게임 연출: 좌우 반전, 짧은 두 다리의 걷기 교차 + 바운스).

## 2. 확정 설계

- **테마: 우주선.** 맵은 거대한 우주선 하나다(`server/map/shipLayout.js`). 장소 이름과 미션 이름/설명은 전부 우주선 느낌으로 통일한다. 학교 테마는 쓰지 않는다.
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
│  ├─ map/
│  │  ├─ shipLayout.js  우주선 레이아웃(사람이 고치는 데이터: 방·복도·기둥·소품·미션 지점)
│  │  ├─ buildMap.js    레이아웃 → 타일 그리드/방 룩업/오브젝트/스폰, serializeMap
│  │  ├─ validateMap.js 맵 검증(도달성·벽 위 오브젝트·허브 중앙·통로 폭·장소 15곳) + 이동 거리 통계
│  │  └─ index.js       맵 레지스트리(LAYOUTS), loadMaps/getMap/getSerializedMap
│  ├─ roles/
│  │  ├─ index.js       레지스트리, 스키마 검증, assignRoles, getVisibleRoleInfo, serializeRole, callRoleHook
│  │  ├─ distribution.js 직업 구성표(데이터)
│  │  ├─ mafia.js / citizen.js
│  │  └─ _example_police.js  등록 안 된 샘플 직업
│  └─ systems/
│     ├─ winCheck.js    진영 카운트 + 미션 진행도만 보는 승패 판정 순수 함수
│     ├─ movement.js    input 적용(seq 순서 검사·정규화), 틱 이동, 스폰 배치
│     └─ vision.js      시야 반경(직업 visionSetting) + 타일 DDA 시선 검사
├─ client/
│  ├─ index.html, manifest.json, icons/
│  ├─ css/tokens.css    디자인 토큰(색·글자·간격·반경·모션·--u 단위·맵 색) — 색은 여기서만 정의
│  ├─ css/style.css     화면별 레이아웃 (토큰만 참조)
│  └─ js/
│     ├─ main.js        상태 사본 + 화면 전환 + 서버 메시지 처리
│     ├─ net.js         WebSocket (location.host 기준, wss 자동), 연결 실패 안내
│     ├─ dom.js         DOM 헬퍼 (텍스트는 textContent)
│     ├─ orientation.js 가로 고정·강제 회전·전체화면, 포인터 좌표 변환(isRotated/toLocalPoint)
│     ├─ prefs.js       기기별 표시 설정(저사양/미니맵/회전) localStorage, canvasDpr()
│     ├─ icons.js       인라인 SVG 아이콘
│     ├─ world.js       맵 로드, 내 위치 예측·보정, 다른 플레이어 보간
│     ├─ input.js       키보드 + 터치 조이스틱/버튼
│     ├─ hud.js         방 이름·안내문·메뉴·토글
│     ├─ render/        character.js, playerRender.js, mapRender.js(청크), camera.js, fog.js, minimap.js, stars.js, palette.js
│     └─ screens/       title.js, room.js, roleReveal.js, game.js
├─ shared/              서버·클라 공용 ES 모듈
│  ├─ constants.js      메시지 타입, 페이즈·전환표, 설정 스키마(기본/최소/최대), 색상, 에러 코드, 제한값, WORLD(타일·속도·틱)
│  ├─ physics.js        충돌 그리드 + 원-AABB 이동(서버 판정과 클라 예측이 같은 코드를 씀)
│  └─ theme.js          우주선 테마: 장소 15곳, 미션 18개, 미니게임 유형
├─ tools/               validateMap.js, botClient.js, makeIcons.cjs(아이콘 PNG 재생성)
└─ test/                node:test (_helpers.js = 가짜 시계·클라이언트)
```

### 메시지 흐름
- C→S: `createRoom, joinRoom, leaveRoom, setSettings, setReady, setColor, chat, startGame, backToLobby, debug, input{seq,dx,dy}`
- S→C: `welcome, roomState, settings, chatMsg, roleReveal, phaseChange, leftRoom, error{code,msg}, snap`
- HTTP: `GET /api/map/:id` → 직렬화된 맵(타일·방 룩업 문자열, 방, 오브젝트). 스폰 좌표는 보내지 않는다.
- 검증은 두 층이다. `net.js`가 모양(타입·필수 필드·크기)을 보고, `lobby.js`가 값의 범위·권한(방장)·페이즈를 본다.
- **직업이 담긴 모든 전송은 `getVisibleRoleInfo`를 거친다.** 대상은 `roomState`(플레이어별로 따로 생성)와 `roleReveal`(동료 목록)이다. `phaseChange`에는 직업 정보를 넣지 않는다. GAME_OVER의 전원 공개도 `roomState` + `revealAll`로 처리한다.

### 이동·스냅샷 (2단계)
- **고정 스텝 입력 (중요):** 클라는 이동 중일 때만 1/30초마다 `input{seq,dx,dy}` 1개를 보낸다. **입력 1개 = 정확히 1/30초 분량의 이동.** 서버는 입력을 대기열에 쌓고, 틱(20Hz)마다 흐른 실제 시간만큼의 "이동 예산"(최대 0.5초)으로 대기열을 순서대로 소화한다. 그래서 클라 예측과 서버 결과가 같은 입력·같은 dt로 계산되어 네트워크가 흔들려도 어긋나지 않고, 입력을 많이 보내도 더 빨라지지 않는다. 입력 시간 단위를 바꾸려면 `WORLD.INPUT_HZ` 하나만 바꾼다.
- **조이스틱 값이 바뀔 때마다 보내는 방식으로 되돌리지 말 것.** 폰에서는 매 프레임(60~120Hz) 값이 바뀌어서 레이트리밋에 걸려 1~4초 만에 끊겼던 버그의 원인이다.
- 레이트리밋: 이동 입력은 토큰 버킷(40/s, 순간 60개)으로 초과분만 조용히 버리고 **끊지 않는다**. 일반 메시지는 20/s 고정 창이고, 경고 누적은 깨끗한 1초마다 하나씩 줄어든다.
- 이동 속도 `WORLD.BASE_SPEED_TILES`(4.2타일/s) × `moveSpeed`. 원-AABB 충돌(서브스텝·슬라이딩)은 `shared/physics.js`. PLAYING이 아니면 입력 무시. 틱 오류는 잡아서 로그만 남긴다(서버 전체가 죽지 않게).
- 스냅샷은 **받는 사람마다 따로** 만든다: `{tick, st, ack, self:{x,y,roomId}, others:[{id,x,y,facing,moving}], phase}` (`st` = 서버 시각 ms, `ack` = 서버가 처리 끝낸 마지막 입력 seq). `others`에는 시야 반경 안 + 벽에 안 막힌 사람만 넣는다. 직업·미션 정보는 절대 넣지 않는다(누수 테스트 있음).
- 클라: 나는 고정 스텝 예측 + `ack` 이후 입력 재적용으로 보정(오차 2타일 초과 시 즉시 맞춤), 화면에는 스텝 사이를 보간해서 그린다. 다른 사람은 서버 시각(`st`) 기준 120ms 지연 보간(도착 시각이 흔들려도 일정한 속도).
- 측정: 지연 40~400ms로 흔들리는 연결에서 20초 조이스틱 이동 → 끊김 0, 보정 0회, 프레임 속도 변동 3.5%.

## 4. 맵 편집 / 추가
- 맵 데이터는 **타일 단위**, 물리는 px(1타일 = `WORLD.TILE` 32px). 타일 코드: `0` 우주(빈칸) `1` 벽 `2` 방 바닥 `3` 복도 `4` 소품. 이동은 2·3만 가능, 시야는 0·1만 막는다(소품 너머는 보임).
- 방 고치기: `server/map/shipLayout.js`에서 `rooms[].rect/cut/pillars/props/missionSpots`, `corridors`를 고친다(파일 머리 주석 참고) → `npm run validate-map`.
- 검증 항목: ① 모든 방이 허브에서 도달 가능 ② 미션 지점·스폰이 통과 가능한 바닥 ③ 허브와 긴급 버튼이 맵 중앙 ④ 통로 폭 3 이상 ⑤ theme.js 장소 15곳 + 미션 전부 배치. 하나라도 실패하면 서버가 부팅하지 않는다.
- 새 맵: 같은 형태의 레이아웃 파일을 만들고 `server/map/index.js`의 `LAYOUTS`에 한 줄 추가. 클라는 `/api/map/:id`로 받는다.
- 장소·미션 **이름**은 `shared/theme.js`, **위치**는 레이아웃 파일. 미션은 theme.js에서 그 방에 속한 순서대로 `missionSpots`에 놓인다.
- 현재 허브→가장 먼 방(연료 저장고) 약 76타일 ≈ 18.1초(기본 속도 4.2타일/s). 목표 20~25초보다 약간 짧다(120×80 크기의 한계).
- 맵 색은 중성 회색 계열(`--map-*` 토큰). 방 바닥 > 복도 > 벽 순으로 밝다. 카메라는 화면 높이에 18타일(`WORLD.VIEW_HEIGHT_TILES`), 기본 시야는 시민 8 · 마피아 10타일.

## 5. 디자인 규칙
- 색·글자 크기·간격·반경·모션은 전부 `client/css/tokens.css`의 변수로만 쓴다. CSS든 Canvas든 색을 직접 적지 않는다. Canvas는 `render/palette.js`의 `colors()`로 CSS 변수를 읽는다. (예외: 레이아웃 파일의 방 `tint`는 맵 데이터)
- 금지: 네온 그라데이션, glow, 글래스모피즘, 이모지 아이콘(아이콘은 `icons.js`의 인라인 SVG), 가운데 카드 한 장짜리 화면, 큰 radius(반경은 6px 고정), 의미 없는 그림자, 마케팅 문구.
- 글자 크기 12/14/16/20/28/44, 8px 그리드, 모션 160~220ms ease-out. 폰트는 Pretendard(CDN) + 시스템 폰트 대체.
- 크기는 `--u` 단위(16:9 기준 화면 크기에 비례)로 잡는다. 확인 해상도: 1920×1080, 1366×768, 1024×768, 844×390, 667×375.

## 6. 가로 화면 / 강제 회전
- 모든 화면은 가로(16:9 기준) 전용이다. 세로 터치 기기에서는 회전 안내 오버레이가 뜨고, [이 상태로 가로 화면 보기]를 누르면 `html.rotated`로 CSS 강제 회전한다(선택은 prefs에 저장).
- **포인터 좌표는 반드시 `orientation.js`의 `toLocalPoint()` / `localRect()`를 거친다.** 회전 상태에서 `clientX/Y`를 그대로 쓰면 조이스틱·클릭 좌표가 뒤틀린다. 회전 여부는 `isRotated()`로만 판단하고, 화면 크기는 `localViewport()`를 쓴다.
- 첫 터치 때 전체화면 + `screen.orientation.lock('landscape')`를 시도한다(실패해도 무시). 캔버스 DPR은 최대 2, 저사양 모드는 1(시야 광선 96→48, 비네팅 끔).

## 7. 새 직업 추가 방법

**체크리스트**
1. `server/roles/<id>.js` 파일 하나를 만든다(`_example_police.js` 복사 추천).
2. `server/roles/index.js`의 `ROLE_DEFS` 배열에 import해서 추가한다.
3. 몇 명일 때 등장할지 `server/roles/distribution.js`의 해당 진영 `special`에 넣는다.
4. 능력 로직은 직업 파일의 `abilities[].canUse/use`에, 이벤트 반응은 `hooks`에 쓴다.
5. `npm test`를 돌린다. 정의가 잘못되었으면 서버가 부팅 중에 에러를 낸다.
6. 시야는 `visionSetting: 'visionCrew' | 'visionMafia'`(어느 방 설정 값을 쓸지)로 정한다. 시스템은 이 속성만 본다. (1단계의 `visionCitizen` 설정은 `visionCrew`로 이름이 바뀌었다.)
7. **하지 말 것:** `game.js`, `lobby.js`, `winCheck.js`, `vision.js`에 `if (roleId === '...')`를 추가하지 말 것. 시스템 코드는 직업의 속성(`team`, `countsAs`, `seesTeammates`, `hasMissions`)과 훅만 참조한다.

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
  visionSetting: 'visionCrew', // 시야 반경으로 쓸 설정 키 ('visionCrew' | 'visionMafia')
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

## 8. 진행 상황

- [x] **1단계 — 틀**: 골격, 통신, 로비/방/대기실/설정/채팅, 페이즈 상태머신 + 타이머, 직업 시스템 골격(배정·정보노출·승패판정), 긴급 버튼 공용 쿨타임 로직, 우주선 테마 데이터, 테스트, 문서
- [x] **2단계 — 맵·이동·시야·화면**: 가로 고정/강제 회전, 디자인 토큰 정리, 우주선 맵(120×80, 검증 도구), 20Hz 서버 이동·충돌, 시야 필터 스냅샷, 예측/보정/보간, 시야 마스크, 미니맵/전체 지도, 상호작용 안내(동작은 미구현), 저사양 모드, 봇
- [ ] 3단계 — 킬·시체·유령 (`mafia.js`의 `kill.use` TODO, `killCooldown`·`killRange`)
- [ ] 4단계 — 미션 (theme.js `MISSIONS`, 미니게임 hold/wires/code, `Game.missionProgress` TODO, 마피아 가짜 미션)
- [ ] 5단계 — 회의·투표·승패 (`Game.resolveVotes` TODO, 회의 UI, `revealRoleOnEject`, HUD에 `emergencyRemainingMs`)
- [ ] 6단계 — 안정화·봇·배포 (세션 토큰으로 재접속 복구, 게임 중 이탈 처리, 봇, 배포)

### 디버그 (개발 모드 전용)
게임 화면 우상단 설정(톱니) 메뉴 안에 있다. 버튼: 긴급 버튼(쿨타임 검사), 시체 신고(모의, 쿨타임 무시), 다음 페이즈(현재 페이즈 타이머 즉시 만료), 마피아/시민 승리.
