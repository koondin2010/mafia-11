# MAFIA 11

## 1. 프로젝트 소개

**MAFIA 11**은 2D 탑다운 실시간 멀티플레이 마피아 게임이다. 무대는 우주선(기본)·외계 온실·사막 기지·협곡 기지·고대 사원 다섯 맵 중 하나다(대기실 설정, 10.11·10.16·10.19). 설치 없이 브라우저 링크로 접속하고, 저사양 학교 노트북에서도 돌아가는 것을 목표로 한다. 친구끼리 방 코드로 모이고, 마피아팀과 시민팀이 대결한다.

### 실행 / 테스트
```bash
npm install
npm start            # http://localhost:3000  (PORT 환경변수로 변경)
npm run dev          # 파일 변경 시 자동 재시작
npm test             # node:test — winCheck, roles, emergency, lobby, game, theme, movement, vision, map, kill, missions, meeting, roles2, roles3, roles4, sabotage, colors, reconnect, roleContract, http, accounts, accountsPassword, practice, maps2, spectate
npm run check        # ESLint(no-unused-vars·no-undef) + test + validate-map + cheat-test — 배포 전 한 번에
npm run cheat-test   # 실제 서버에 조작된 클라처럼 공격 37가지 → docs/SECURITY_CHECK.md 갱신
npm run loadtest     # 방 10 × 봇 10, 60초 → docs/PERF.md 부하 표 갱신
node tools/clientPerf.js [low4,normal4,low1,normal1]   # 헤드리스 Chromium 프레임 측정(Playwright 있을 때)
npm run validate-map # 맵 검증 + 허브→각 방 이동 시간 출력 (서버 부팅 때도 자동 실행, 실패 시 부팅 중단)
node tools/botClient.js --room ABCD --count 6 [--url ws://localhost:3000/ws] [--aggressive]   # 테스트용 봇 입장·준비·랜덤 이동
node tools/botClient.js --create --count 7 --aggressive   # 브라우저 없이 봇끼리 방 생성→시작→끝까지 (마피아 봇은 쫓아가서 킬)
node tools/botClient.js --create --count 7 --missions     # 시민 봇이 BFS로 스테이션까지 가서 미션을 풀어 시민 미션 승리까지 (마피아 봇은 가짜 미션 2개)
node tools/botClient.js --create --count 7 --aggressive --missions   # 킬 + 미션이 섞인 게임이 끝까지 가는지
node tools/botClient.js --create --count 7 --aggressive --missions --meetings   # + 보이는 시체 신고 · 회의에서 토론 건너뛰기 요청(70%)·무작위 투표(가끔 건너뛰기)·채팅
node tools/botClient.js --create --count 7 --aggressive --missions --meetings --roles   # + 역병의사·폭탄마·사이코패스 각 1명 (방장 봇이 직업 세부 설정을 켜고 설정)
node tools/botClient.js --create --count 7 --missions --map desert   # 맵 고르기(ship·greenhouse·desert·canyon·temple) — 봇이 새 미니게임도 풀고 케이블카도 탄다
npm run soak         # 서버를 띄우고 7봇(--aggressive --missions --meetings, 짝수 판은 --roles 추가) 게임 20판(4판씩 동시) — 전부 GAME_OVER에 도달해야 통과
npm run soak -- --flaky --random-roles   # + 봇이 무작위로 끊겼다가 세션 토큰으로 resume · 판마다 직업 인원 무작위 (끝나면 /stats로 메모리·남은 방 출력)
node tools/botClient.js --create --count 7 --flaky --random-roles ...   # 봇 단독으로도 같은 옵션
node tools/botClient.js --room ABCD --count 7 --stay --missions   # 게임이 끝나도 나가지 않고 다음 판도 준비 (브라우저로 여러 판 확인)
# --aggressive --missions 조합이면 마피아팀 봇이 가끔 전력·산소 위기·문(문마다) 닫기를 쓰고, 산 시민 봇은 수리 지점으로 가서 고친다
MAFIA_TIME_SCALE=5 npm start   # 개발 전용 시간 배속: 페이즈 타이머·능력/긴급 쿨타임을 5배 빠르게 (운영 모드에선 무시)
NODE_ENV=production npm start   # 운영 모드 (디버그 패널/디버그 메시지/시간 배속 비활성)
docker build -t mafia11 . && docker run -p 3000:3000 mafia11   # Node 22 alpine · 운영 의존성만 · node 사용자 · /healthz 헬스체크
# 환경변수: .env.example (PORT, NODE_ENV, ALLOWED_ORIGINS, STATS_TOKEN, MAX_ROOMS, MAX_CONN_PER_IP, MAFIA_TIME_SCALE, TRUST_PROXY, DATABASE_URL, ADMIN_TOKEN, GOOGLE_CLIENT_ID, DATA_DIR, MAFIA_DEV_LOGIN)
MAFIA_DEV_LOGIN=1 npm start   # 개발 전용: 첫 화면에 "개발용 로그인"(구글 없이 이름으로) — 통계·결과 화면 확인용
```
- **대화 언어:** 최종 답변뿐 아니라 작업 중간에 쓰는 진행 메모(도구 실행 사이의 한두 줄)도 전부 한국어로 쓴다.
- **작업 방식(사용자 승인):** 작업이 끝나고 `npm test`·`npm run validate-map`·화면 확인을 통과하면 `main`에 합쳐 push까지 한다(Render가 main을 자동 배포). 테스트가 실패하거나 찜찜한 점이 있으면 합치지 말고 먼저 보고한다.
- **배포 시점(사용자 요청):** 배포하면 서버가 다시 켜져 메모리의 방이 모두 사라지고, 게임 중이면 다 같이 튕긴다. 그래서 `main`에 push하기 **바로 전에** `npm run wait-idle`(`tools/waitIdle.js` — 라이브 `/api/rooms`에서 게임 중(대기실 아님: 카운트다운·게임·회의·결과 화면)인 방이 하나도 없는 상태가 90초 이어질 때까지 기다림, 최대 180분, 비지 않으면 종료 코드 2 = 배포 안 함)을 돌리고, 통과한 뒤에만 합쳐 push한다. 기다리는 동안은 브랜치(`claude/stage-2`)에만 올려 둔다. 체험 방(혼자)은 기다리지 않는다.
- 기술 스택(변경 금지): Node.js + Express + `ws` / 순수 HTML·CSS·JS(ES modules) + Canvas. 프레임워크·번들러·빌드 단계와 에셋 파일은 쓰지 않는다.
- 단일 프로세스, 게임 상태는 DB 없이 메모리에만 저장한다. 예외: 선택 기능인 계정 기록(전적·레벨·도전과제·비밀번호 해시)만 `DATABASE_URL`(Postgres, 무료 Neon 등)이 있으면 표 `mafia11_accounts` 하나에, 없으면 `DATA_DIR/accounts.json` 파일 하나에 쓴다(9단계·10.8). 시작할 때 전부 읽어 메모리에 두고 바뀐 계정만 1초 모아 쓴다. 정적 파일은 서버가 서빙한다(`/` → `client/`, `/shared` → `shared/`). WebSocket 경로는 `/ws`.
- 기존 게임(어몽어스 등)의 캐릭터, 로고, 이름, 에셋은 쓰지 않는다. 캐릭터는 오리지널 디자인(물방울 몸통 + 외눈 + 안테나, `client/js/render/character.js`)이다. **몸통·눈·안테나 모양은 바꾸지 않는다**(인게임 연출: 좌우 반전, 짧은 두 다리의 걷기 교차 + 바운스). `drawCharacterPose(..., pose)`의 `pose`: `'alive'`(기본, 기존과 동일) / `'ghost'`(반투명, 다리 대신 물결치며 흐려지는 아랫단, 둥실 떠다님, 이름 반투명) / `'dead'`(옆으로 쓰러짐, 살짝 어둡게, 얇은 외곽 그림자, **눈 감음**(눈꺼풀 + 선, `drawCharacter(..., eyeClosed)`), 바닥에 초록 체액 자국). 킬 순간에는 초록 체액이 튀는 연출(`drawSplat`, 650ms)이 한 번 나온다 — 서버가 갓 생긴 시체에 400ms 동안 `fresh:true`를 붙이고, 클라는 시체 id당 한 번만 재생한다. 색은 `--splat`/`--splat-dark` 토큰.

## 2. 확정 설계

- **테마: 맵마다 하나.** 우주선(`shipLayout.js`, 기본) · 외계 온실(`greenhouseLayout.js`) · 사막 기지(`desertLayout.js`) · 협곡 기지(`canyonLayout.js`) · 고대 사원(`templeLayout.js`) — 장소·미션 이름/설명은 그 맵 느낌으로 통일한다(`shared/theme*.js`). 학교 테마는 쓰지 않는다.
- **게임 이름: MAFIA 11.** 타이틀, 브라우저 탭 제목, 문서 전부 이 이름을 쓴다.
- 서버가 모든 게임 상태의 단일 진실이다(server-authoritative). 직업 정보는 본인에게만 전송한다(마피아는 동료까지).
- 직업은 나중에 대량으로 세분화할 예정이다. 그래서 직업 시스템은 반드시 확장 가능하게 설계한다.
- 승리 조건
  - 마피아팀: **아옵(단독 승리형 `soloKiller`)이 살아 있지 않고** 살아있는 시민팀 수 ≤ 마피아 수. 설정에 따라 시민 전멸로 바꿀 수 있다. (산소 사보타주 시간 초과도 마피아 승리)
  - 시민팀: 마피아와 아옵이 모두 없음, 또는 시민 미션 전부 완료.
  - 아옵: 판에 혼자 남음 — "혼자"를 셀 때 배 속 사람은 빠진다(11). 그래서 마지막 사람을 삼키면 신고·회의 없이 바로 승리. 마피아·시민 판정에서는 배 속 사람도 소화 전까지 산 사람. 마피아와 1:1로 남으면 끝나지 않고 둘 중 하나가 상대를 잡아야(삼켜야) 한다.
- 마피아는 쿨타임마다 킬을 하고, 시민은 맵의 미션을 수행한다. 신고 또는 긴급 버튼 → 회의 → 토론 → 투표 → 추방 순서로 진행한다. 맵 중앙에 긴급 회의 버튼이 있는 방(`hub`)이 있다. 내 위치만 표시되는 미니맵/전체 지도가 있다.
- **긴급 회의 규칙 (중요)**
  - 플레이어별 긴급 회의 횟수는 방 설정 `emergencyPerPlayer`(기본 3회, 0~9, 0 = 무제한 — 10.23 사용자 요청으로 바뀜). 시체 신고는 횟수와 무관.
  - 대신 **메인 긴급 버튼 자체에 공용 쿨타임**이 있다. 시체 신고로 열린 회의든 긴급 버튼으로 열린 회의든, **회의가 끝나는 순간(RESULT 종료 후 PLAYING 복귀 시점)부터** 쿨타임이 시작된다. 그동안은 **모든 플레이어가 긴급 버튼을 쓸 수 없다**.
  - 게임 시작 직후에도 초기 쿨타임이 적용된다.
  - **시체 신고는 쿨타임의 영향을 받지 않는다.**
  - 쿨타임 값은 방 설정 `emergencyCooldown`(기본 40초 — 10.23 전엔 30, 10~120)과 `emergencyInitialCooldown`(기본 15초, 0~60)으로 조절한다.
- 페이즈: `LOBBY → ROLE_REVEAL → PLAYING → MEETING(DISCUSS → VOTE → RESULT) → PLAYING … → GAME_OVER → LOBBY`

### 1단계에서 정한 세부 규칙
- 방장은 준비 없이 시작할 수 있다. 시작 조건은 **최소 4명 + 방장 외 전원 준비**다.
- [대기실로 돌아가기]: 게임 중에는 **방장만** 누를 수 있고, 누르면 방 전체가 복귀한다. GAME_OVER 화면에서는 누구나 누를 수 있다. 복귀하면 설정은 유지되고 준비 상태는 초기화된다.
- 게임이 진행 중인 방에는 새로 입장할 수 없다.
- 채팅은 대기실(LOBBY)에서만 된다. 서버는 제어문자 제거와 길이 검사를 하고, 클라는 사용자 텍스트를 **항상 `textContent`로만 렌더**한다. 이것이 HTML 이스케이프 역할을 한다(`innerHTML`에 사용자 텍스트를 넣지 말 것).
- 기기 토큰은 localStorage(`mafia11.token`)에 저장해 create/join 때 서버로 보낸다(강퇴한 기기 재입장 차단용). 재접속은 별도의 **세션 토큰**(`mafia11.session`, 6단계)으로 한다.
- **열린 방 목록**: 첫 화면에 `GET /api/rooms`(`lobby.listOpenRooms()` — 코드·방장 이름·인원·입장 가능 여부, 최대 30개)를 3초마다 받아 보여 준다. 누르면 닉네임만 넣고 바로 입장(코드 입력 불필요). 게임 중인 방은 관전 허용이면 "관전"(눈 아이콘)으로 눌러서 구경(10.32), 아니면 "게임 중"으로 비활성.

## 3. 폴더 구조

```
mafia-11/
├─ server/
│  ├─ index.js          진입점: Express 정적 서빙(보안 헤더·CSP·캐시·gzip) + /healthz·/stats·/diag·/api + ws 연결 + 종료 처리 (env는 .env.example)
│  ├─ accounts.js     계정(선택): 아이디·비밀번호(scrypt) · 구글 ID 토큰 검증(JWKS RS256, node:crypto) · 계정 토큰(sha256만 저장) · 저장 백엔드(파일 / Postgres `pg`) · 관리자 비밀번호 초기화 · /api/config·/api/auth/*·/api/me* · 판 기록(경험치·도전과제)
│  ├─ log.js            JSON 한 줄 로그(log.info/warn/error) + metrics(틱 시간·메시지·바이트) — 채팅 내용은 기록하지 않는다
│  ├─ net.js            JSON 파싱, 메시지 스키마(모양) 검증, 연결당 레이트리밋, Origin·IP당 연결 상한(verifyClient), 하트비트(sweepDead)
│  ├─ lobby.js          방 생성/입장/퇴장, 설정, 준비, 색상, 채팅, 시작/복귀, 디버그 (값·권한·페이즈 검증) + 세션 토큰·재접속(resume/fullState)·유예·강퇴·잠금·방 정리·통계 + 체험 방(createPractice)
│  ├─ practice.js       체험 모드: 봇 자리(스폰 반대편 + 방마다)·시작 직업(구성표 filler)·직업 바꾸기·봇 되살리기·체험 방 설정
│  ├─ game.js           Game 클래스: 페이즈 상태머신(전환표 기반), 이벤트 발행, 회의 소집
│  ├─ phaseTimer.js     페이즈 타이머 헬퍼(시작/연장/즉시만료/취소, 시계 주입 가능)
│  ├─ settings.js       방 설정 검증/보정, 마피아 수 계산
│  ├─ emergency.js      긴급 버튼 공용 쿨타임 (now 주입)
│  ├─ missions/
│  │  ├─ index.js       미션 단계 유형 레지스트리 getMissionType(id)
│  │  └─ types/         hold · wires · switches · levers · calibrate · oxygen — { id, generate(params, rand) → {publicPuzzle, secret}, minMs(params), check(secret, answer), verify } (벽 패널 여부는 theme.js MINIGAME_TYPES.wall)
│  ├─ map/
│  │  ├─ shipLayout.js  우주선 레이아웃(사람이 고치는 데이터: 방·복도·기둥·소품·미션 지점)
│  │  ├─ buildMap.js    레이아웃 → 타일 그리드/방 룩업/오브젝트/스폰, serializeMap
│  │  ├─ validateMap.js 맵 검증(도달성·벽 위 오브젝트·허브 중앙·통로 폭·장소 15곳) + 이동 거리 통계
│  │  └─ index.js       맵 레지스트리(LAYOUTS), loadMaps/getMap/getSerializedMap
│  ├─ roles/
│  │  ├─ index.js       레지스트리, 스키마 검증, assignRoles, getVisibleRoleInfo, serializeRole, callRoleHook
│  │  ├─ distribution.js 직업 구성표(데이터)
│  │  ├─ mafia.js / gunner.js(총잡이) / plague.js(역병의사) / spy.js(스파이) / disciplinarian.js(군기반장) / bomber.js(폭탄마) / citizen.js / goose.js(캐나다 거위) / mechanic.js(기계공) / vigilante.js(보안관) / sniper.js(저격수) / detective.js(탐정) / stalker.js(스토커) / undertaker.js(장의사) / politician.js(정치인) / medium.js(영매사) / whistleblower.js(휘슬블로어) / psycho.js(사이코패스, 중립) / psychosocio.js(사이코소시오패스, 중립 둘) / aop.js(아옵, 중립)
│  │  └─ _example_police.js  등록 안 된 샘플 직업 (회의 중 1회 조사 · phases·uses·voteWeight 예시)
│  └─ systems/
│     ├─ winCheck.js    진영 카운트 + 미션 진행도만 보는 승패 판정 순수 함수
│     ├─ movement.js    input 적용(seq 순서 검사·정규화), 틱 이동(유령은 벽 무시), 스폰 배치
│     ├─ vision.js      시야 반경(직업 visionSetting) + 시선 검사(hasLineOfSight는 shared/physics.js)
│     ├─ abilities.js   능력 공통 검증(useAbility) + 쿨타임(init/reset/set/remaining)
│     ├─ kill.js        킬 파이프라인(performKill), 사망 처리(killPlayer), 시체(clearBodies)
│     ├─ missions.js    미션 배정·세션(시작/제출/취소/타임아웃)·진행도·퇴장 처리·스냅샷 진행도
│     ├─ meeting.js     신고·긴급 버튼 검증, 회의 시작/투표 접수/조기 종료/결과(추방)·공개 규칙
│     ├─ vote.js        투표 집계 순수 함수 tallyVotes (voteWeight·동점·건너뛰기)
│     ├─ vents.js       벤트 enter/move/exit (직업 canVent), 연출 ventFx
│     ├─ sabotage.js    사보타주: 전력(정전 — 시간 제한 없음, 시민 시야 축소) · 산소(제한 시간·시간 초과 = 마피아 승리) + 문 닫기(그리드 고체화·밀어내기·문별 쿨타임)
│     ├─ belly.js       삼키기(배 속): isActive·swallow·tickBelly(삼킨 사람을 따라감)·releaseBelly(삼킨 사람 사망)·digestAll(회의 = 소화)
│     ├─ lovers.js      연인 한 쌍 배정(시민+시민 또는 시민+마피아)·loverInfoFor
│     ├─ marks.js       표식(군기): 대상별 {kind, by, mutes} — 건 사람·유령에게만 보임, 회의 끝나면 지움
│     ├─ infection.js   역병: 시체 감염(infectBody)·신고 전파(spreadOnReport)·발병(advanceInfections)·회의 시 사망(plagueDeaths)
│     ├─ cable.js       케이블카(협곡): 승강 지점 E → 곤돌라 transit · 지진 중 멈춤 · 스냅샷 self.transit/others[].cable
│     ├─ pointers.js    화살표 포인터(장의사 추적·영매사 유령·스토커): set/clear/setWaiting(조사할 때까지 쿨타임 대기)·tickPointers·pointersFor → 스냅샷 self.pointers
│     ├─ bombs.js       폭탄(폭탄마): 달기·5초 뒤 알림·단 순간부터 15초 퓨즈(고정)·넘기기(남은 시간 그대로)·회의 중 정지(끝나면 최소 5초)·폭발 = 탄 시체(신고 불가)
│     ├─ boulders.js    돌 굴리기(사원): 트랙별 경고→굴러감→부서짐 · 치이면 가루 더미(신고 불가) · 스냅샷 rolling/boulderReadyMs
│     ├─ air.js         바깥 공기(사막): 에어록 통과(transit)·산소통 100초·질식(느려짐 → 사망 + 모래 더미)·스냅샷 self.air/outdoor/suffocate/transit/speedMul
│     └─ gameEnd.js     checkGameEnd — 승리 판정 → GAME_OVER (킬·퇴장·추방 결과 뒤 호출)
├─ client/
│  ├─ index.html, manifest.json, icons/
│  ├─ diag.html         연결 진단 페이지(/diag): HTTP·WebSocket·왕복 지연·버전 + 한국어 안내 (js/diag.js, css/diag.css)
│  ├─ css/tokens.css    디자인 토큰(색·글자·간격·반경·모션·--u 단위·맵 색) — 색은 여기서만 정의
│  ├─ css/style.css     화면별 레이아웃 (토큰만 참조)
│  └─ js/
│     ├─ main.js        상태 사본 + 화면 전환 + 서버 메시지 처리
│     ├─ intro.js       첫 실행 오프닝(캔버스 연출 → 로고, 아무 키 = 시작, 탭당 한 번) introDone
│     ├─ loading.js     첫 연결 전 로딩 화면(복도를 걷는 승무원·팁·재시도/진단)
│     ├─ net.js         WebSocket (location.host 기준, wss 자동), 자동 재연결(0.5→5초 백오프·탭 복귀/온라인 즉시), 5초 ping → rtt, 15초 무응답 = 끊김
│     ├─ help.js        "게임 방법" 모달(4페이지, 직업 페이지는 /api/roles 자동) + 게임 중 F1/? 조작 도움말
│     ├─ audio.js       공용 오디오: 잠금 해제·마스터/효과음 버스·음량(prefs)·탭 숨김 일시정지·최소 간격/동시 재생 상한·effects()(흔들림·파티클·큰 섬광 허용 여부)
│     ├─ dom.js         DOM 헬퍼 (텍스트는 textContent)
│     ├─ orientation.js 가로 고정·강제 회전·전체화면, 포인터 좌표 변환(isRotated/toLocalPoint)
│     ├─ prefs.js       기기별 표시 설정(저사양/미니맵/회전) localStorage, canvasDpr()
│     ├─ icons.js       인라인 SVG 아이콘
│     ├─ world.js       맵 로드, 내 위치 예측·보정, 다른 플레이어 보간
│     ├─ input.js       키보드 + 터치 조이스틱/버튼
│     ├─ abilities.js   능력 버튼 자동 생성, 대상 선택(사거리·벽·동료 제외), 쿨타임 게이지
│     ├─ cableUi.js     케이블(늘어진 줄)·곤돌라·승강장 그림 · 탄 사람 표시
│     ├─ boulderUi.js   굴러오는 돌·문 안 돌·흙먼지·부서짐 그림 + 거리별 소리·흔들림 + 미니맵 점
│     ├─ airlockUi.js   에어록 지점·해치 열림·모래 더미·통과 그늘·질식 비네팅/흔들림
│     ├─ sabotageUi.js  위기 HUD(남은 초·경보 테두리)·수리 지점·문 그리기·사보타주 지도 버튼
│     ├─ emergencyPanel.js 긴급 회의 판(큰 버튼 · 쿨타임/위기면 유리 돔)
│     ├─ missionModal.js 미션 모달(퍼즐 → 미니게임 mount, 제출/취소/결과 중계, Esc)
│     ├─ minigames/     index.js(레지스트리) · hold · wires(판 여러 개 가능) · switches · levers · calibrate · oxygen(산소 생성실 전용) · stage.js(캔버스 미니게임 틀) · 온실 water·prune·bloom·seeds·nutrient·pipes · 사막 solar·signal·rover·balance·fuses·crank · tank(에어록 전용 산소통 끼우기) · 협곡 drill·stars·crystal·plasma·relay·specimen · 사원 glyphs·rings·brush·dials·scanner·tiles(templeGlyphs.js 공용 문양)
│     ├─ account.js     첫 화면 로그인(아이디·비밀번호 창 / 구글 GIS 버튼 / 개발용)·가입·비밀번호 바꾸기·통계 창·칭호 장착, 계정 토큰 localStorage `mafia11.account`
│     ├─ sideChat.js    게임 중 채팅 판(유령 ghost · 배 속 belly) + 안 읽은 수 배지
│     ├─ hud.js         방 이름·안내문·메뉴·토글
│     ├─ sound.js       효과음(WebAudio 합성, 파일 없음) sfx(name) — 음소거 설정을 따른다
│     ├─ ambience.js    방마다 아주 옅은 배경 잡음(전력실 지직·엔진 웅웅·원자로 맥동·산소 쉭 …) setAmbience({active, roomId})
│     ├─ practice.js    체험 모드 HUD: [체험] [직업](목록 → practiceRole) [봇 리셋] [나가기]
│     ├─ music.js       배경 음악(WebAudio 실시간 연주) setMusic({active, mode})
│     ├─ mapIntro.js    맵별 게임 시작 연출(장면 + 맵 이름 로고 → 페이드아웃) playMapIntro/endMapIntro
│     ├─ render/        pointerArrows.js(내 캐릭터 옆 화살표), abilityFx.js(본인 능력 연출), logo.js(MAFIA 11 철판 글자 로고), mapTitles.js(맵 이름 로고 SPACE·ALGAMOTO·SOULS·POWER FALAISE·MINDS), mapScenes.js(대기실·시작 연출 맵 장면), mapFx.js(인게임 맵별 움직이는 요소), mapLooks.js(맵별 바깥·벽·바닥·고유 소품·스테이션 그림) + mapLooksCanyon.js(협곡 기지) + mapLooksTemple.js(고대 사원: 정글·사암·이끼·첨단 장비 구역·돌 길), xmas.js(매년 12월·1월 크리스마스 장식: 첫 화면 전구·눈 + 허브 벽 옆 트리(시야 무관)·방 곳곳 선물·바닥 눈 · 캐릭터 산타모자는 character.js), mapDecor.js(벽 생활 소품·바닥 소품·테이블 위 잡동사니·방 이름 자리), character.js, playerRender.js, mapRender.js(청크), camera.js, fog.js, minimap.js, stars.js, palette.js, ventAnim.js(벤트 뚜껑·웅크리기)
│     └─ screens/       title.js, room.js, roleReveal.js, game.js, meeting.js(게임 화면 위 회의 오버레이), victory.js(결과: 승리한 사람 줄 세우기 + 도전과제)
├─ shared/              서버·클라 공용 ES 모듈
│  ├─ constants.js      메시지 타입, 페이즈·전환표, 설정 스키마(기본/최소/최대), 색상, 에러 코드, 제한값, WORLD(타일·속도·틱)
│  ├─ needle.js         calibrate 바늘 위치 needleAt(t, period, phase) — 서버 판정·클라 그림·봇이 같은 식
│  ├─ shapes.js         대각선·곡선 벽 칸(mapShapes — 현으로 자른 다각형, 10.36)
│  ├─ propShapes.js     둥근·얇은 소품 판정 표(PROP_SHAPES 타원 — physics·받침판 그림 공용, 10.37)
│  ├─ physics.js        충돌 그리드 + 원-AABB 이동 + 유령 이동(moveFree) + 타일 DDA 시선(서버 판정과 클라가 같은 코드를 씀)
│  ├─ progress.js       계정 진행도(장식): 경험치(XP)·레벨 곡선·도전과제(승리 1/10/50/100)·통계 항목(WIN_STATS)
│  ├─ theme.js          맵 테마 레지스트리 MAP_THEMES(+ 우주선: 장소 15곳, 미션 23개) · stationIdOf/getMission/allSteps/missionsOf/locationsOf/isOutdoorMission
│  ├─ themeGreenhouse.js / themeDesert.js / themeCanyon.js / themeTemple.js  외계 온실(장소 14·미션 18) · 사막 기지(장소 17·미션 20, minOutdoor 2) · 협곡 기지(장소 17·미션 23) · 고대 사원(장소 19·미션 30) — id는 gh_/ds_/cn_/tp_
│  ├─ boulder.js        돌 굴리기 공용 시간 함수(boulderAt·pointOnTrack) — 서버 판정·클라 그림이 같은 식
│  └─ pipes.js          배관 돌리기 공용 판정(traceFlow) — 서버 검증·클라 그림·봇이 같은 코드
├─ tools/               validateMap.js, waitIdle.js(배포 전 게임 중인 방 대기), botClient.js(--flaky·--random-roles 포함), soak.js, cheatTest.js, loadTest.js, clientPerf.js, makeIcons.cjs(아이콘 PNG 재생성)
├─ docs/                DEPLOY · PERF · SECURITY_CHECK · AUDIO_AUDIT · QA · KNOWN_ISSUES
├─ Dockerfile, .dockerignore, .env.example, eslint.config.js, README.md
└─ test/                node:test (_helpers.js = 가짜 시계·클라이언트)
```

### 메시지 흐름
- C→S: `resume{token}, spectate{code}, ping{c}, kick{playerId}, transferHost{playerId}, setLock{locked}, createPractice{name}, practiceRole{roleId}, practiceReset{}, createRoom, joinRoom, leaveRoom, setSettings, setReady, setColor, chat, startGame, backToLobby, debug, input{seq,dx,dy}, useAbility{id,targetId?,guess?}, missionStart{missionId}, missionSubmit{answer}, missionCancel{}, report{}, emergency{}, vote{target}, skipDiscuss{on}, vent{action,ventId?}, bombPass{targetId}, sabotage{kind:<위기 id>|'doors'|'boulder', doorId?, trackId?}` (net.js가 `SABOTAGE.CRISES` 키·doors·boulder만 통과)
- S→C (체험 모드: `roomState.practice`, `roleReveal.replay: 'role'|'reset'`): `welcome{dev,serverNow,serverVersion}, session{token,roomCode}, spectateStart{room,settings,phase,meeting?,gameOver?,snapshot?}, spectateEnd{reason:lobby|roomGone,msg}, resumed{fullState}, resumeFailed{reason:expired|roomGone|kicked,msg}, replaced, kicked, roomClosed, pong{c,serverNow}, roomState, settings, chatMsg, roleReveal, phaseChange, leftRoom, error{code,msg}, snap, abilityDenied{id,reason}(요청자만), youDied{}(본인만), gameOver{winner,reason,reasonText,players[{id,name,color,role,alive}]}, missionAssigned{list}·missionListUpdate{list}·missionPuzzle{missionId,stepIndex,type,puzzle}·missionResult{ok,reason?,closed?,stage?,missionId?,stepIndex?,missionDone?}`(전부 본인만), `meetingStart · voteStatus · discussSkip{ids,needed} · meetingResult · reportDenied · emergencyDenied · ventDenied · abilityResult · sabotageDenied{kind,reason,remainingMs?}`, `snipe{ok,deadId}`(전원) · `presence{name,kind:left|back|gone}`(게임 중 다른 사람에게)
- HTTP(계정, 9단계·10.8): `/api/config` · `/api/auth/register|password|google|dev|logout` · `/api/me` · `/api/me/title` · `/api/me/password` · `/api/admin/reset-password`(ADMIN_TOKEN). S→C `accountResult`(로그인한 본인만, GAME_OVER).
- HTTP: `GET /healthz`(`{ok,version}`) · `GET /stats`(STATS_TOKEN이 맞을 때만, 아니면 404) · `GET /diag` · `GET /api/roles`(공개 직업 정보) · `GET /api/map/:id` → 직렬화된 맵(타일·방 룩업 문자열, 방, 오브젝트, `stations`). 스폰 좌표는 보내지 않는다. `GET /api/rooms` → 열린 방 목록.
- 검증은 두 층이다. `net.js`가 모양(타입·필수 필드·크기)을 보고, `lobby.js`가 값의 범위·권한(방장)·페이즈를 본다.
- **직업이 담긴 모든 전송은 `getVisibleRoleInfo`를 거친다.** 대상은 `roomState`(플레이어별로 따로 생성)와 `roleReveal`(동료 목록)이다. `phaseChange`에는 직업 정보를 넣지 않는다. GAME_OVER의 전원 공개도 `roomState` + `revealAll`로 처리한다.

### 이동·스냅샷 (2단계)
- **고정 스텝 입력 (중요):** 클라는 이동 중일 때만 1/30초마다 `input{seq,dx,dy}` 1개를 보낸다. **입력 1개 = 정확히 1/30초 분량의 이동.** 서버는 입력을 대기열에 쌓고, 틱(20Hz)마다 흐른 실제 시간만큼의 "이동 예산"(최대 0.5초)으로 대기열을 순서대로 소화한다. 그래서 클라 예측과 서버 결과가 같은 입력·같은 dt로 계산되어 네트워크가 흔들려도 어긋나지 않고, 입력을 많이 보내도 더 빨라지지 않는다. 입력 시간 단위를 바꾸려면 `WORLD.INPUT_HZ` 하나만 바꾼다.
- **조이스틱 값이 바뀔 때마다 보내는 방식으로 되돌리지 말 것.** 폰에서는 매 프레임(60~120Hz) 값이 바뀌어서 레이트리밋에 걸려 1~4초 만에 끊겼던 버그의 원인이다.
- 레이트리밋: 이동 입력은 토큰 버킷(40/s, 순간 60개)으로 초과분만 조용히 버리고 **끊지 않는다**. 일반 메시지는 20/s 고정 창이고, 경고 누적은 깨끗한 1초마다 하나씩 줄어든다.
- 이동 속도 `WORLD.BASE_SPEED_TILES`(3.7타일/s, 10.10에서 4.2 → 3.7) × `moveSpeed`. 원-AABB 충돌(서브스텝·슬라이딩)은 `shared/physics.js`. PLAYING이 아니면 입력 무시. 틱 오류는 잡아서 로그만 남긴다(서버 전체가 죽지 않게).
- 스냅샷은 **받는 사람마다 따로** 만든다: `{tick, st, ack, self:{x,y,roomId}, others:[{id,x,y,facing,moving}], phase}` (`st` = 서버 시각 ms, `ack` = 서버가 처리 끝낸 마지막 입력 seq). `others`에는 시야 반경 안 + 벽에 안 막힌 사람만 넣는다. 직업·미션 정보는 절대 넣지 않는다(누수 테스트 있음).
- 클라: 나는 고정 스텝 예측 + `ack` 이후 입력 재적용으로 보정(오차 2타일 초과 시 즉시 맞춤), 화면에는 스텝 사이를 보간해서 그린다. 다른 사람은 서버 시각(`st`) 기준 120ms 지연 보간(도착 시각이 흔들려도 일정한 속도).
- 측정: 지연 40~400ms로 흔들리는 연결에서 20초 조이스틱 이동 → 끊김 0, 보정 0회, 프레임 속도 변동 3.5%.

### 킬·시체·유령 (3단계)
- **킬 파이프라인** (`server/systems/abilities.js` 검증 → 직업의 `use` → `server/systems/kill.js performKill`):
  1. 검증(`useAbility`): PLAYING · 사용자 생존 · 직업에 능력 있음 · 쿨타임 끝 · 대상 존재+생존 · 자기 자신 아님 · `canTarget` 통과(킬: 다른 팀) · 사거리(중심 간 거리, `resolveRangeTiles`) · 사이에 벽 없음(타일 DDA `hasLineOfSight`, `shared/physics.js` — 클라 대상 표시도 같은 함수). 실패 시 요청자에게만 `abilityDenied{id,reason}`.
  2. 피해자 직업의 `onKillAttempt` → `{cancel:true, reason}`이면 킬 취소 + 킬러 쿨타임 `KILL.FAIL_COOLDOWN_MS`(3초).
  3. 사망(`alive=false`, `ghost=true`) → 4. 시체 생성(피해자 마지막 위치), `KILL.TELEPORT`면 킬러를 시체 위치로 → 5. 킬러 쿨타임 시작 → 6. `onDeath`(피해자)·`onKill`(킬러) → 7. `checkGameEnd`.
  - 다른 사람에게 킬 알림은 없다. 피해자에게만 `youDied`(사유 없음).
- **쿨타임**: 플레이어마다 `cooldowns {abilityId: readyAt}`. 게임 시작 시 `initAbilityCooldowns`가 능력의 `initialCooldown`(킬 = `killInitialCooldown`)으로 채운다. 스냅샷 `self.cooldowns`에는 **남은 ms만** 보낸다. `resetAbilityCooldowns(game, {onlyAbility:'kill'})`는 회의 후 쿨타임 재시작용이고, `game.js` PLAYING 진입(MEETING_RESULT에서 올 때)의 TODO(5단계) 자리에서 `clearBodies`와 함께 연결한다.
- **시체**: `game.bodies = [{id, playerId, color, x, y, roomId}]`. 스냅샷에는 `{id,color,x,y}`만(이름·직업 없음). 살아있는 사람에게는 플레이어와 같은 시야 필터, 유령에게는 전부. `clearBodies(game)`.
- **유령 규칙**: 속도 같음, 벽 무시(`moveFree`), 맵 경계 안. 유령은 모든 사람·유령·시체를 반경/벽 무관하게 받는다. **살아있는 사람의 스냅샷에는 유령이 절대 없다**(유령 항목은 `ghost:true`로 유령에게만). 유령은 킬·신고·긴급 버튼·능력 불가, 미션은 가능(4단계). 클라: 시야 마스크 없음 + 옅은 어두운 틴트(0.25), 미니맵/전체 지도에 모든 플레이어 점(유령 시점에서만).
- **유령의 직업 보기**: `getVisibleRoleInfo`에서 "보는 사람이 유령이고 `ghostSeesRoles`(**기본 OFF**, 대기실 설정 → 진행 탭 "유령에게 직업 공개"에서 켬)면 전원 공개" — 이 규칙은 그 한 곳에만 있다. 생사(`alive`)는 유령과 GAME_OVER에만 `roomState`로 보낸다. 사망 시 `roomState` 갱신도 유령에게만.
- **승패**: `server/systems/gameEnd.js checkGameEnd(game)` 하나만 쓴다(킬 직후, PLAYING 중 퇴장 직후 — 퇴장 = 제거). 미션 총합 0은 미션 승리가 아니다. 승리 시 GAME_OVER + `gameOver`(전원 직업·생존 공개) → 결과 화면(승리 팀, 플레이어/직업/생존 표, [대기실로 돌아가기]). GAME_OVER 이후 입력·능력은 무시.
- **클라 능력 UI** (`client/js/abilities.js`): `roleReveal.role.abilities` 메타(`id,key,label,iconId,cooldownKey,target,range,targetHint`)로 버튼을 자동 생성(직업 ID 분기 없음). 키보드는 능력의 `key`(킬 Q), 터치는 버튼. 쿨타임 중엔 원형 게이지 + 남은 초, 대상 없으면 흐리게, 대상 있으면 `--mafia` 강조 + 대상 발밑 `--mafia` 링(동료 제외). 신고 버튼은 `REPORT_RANGE_TILES`(2.5) 안에 시체가 있을 때 활성, 누르면 "아직 사용할 수 없어요"(5단계), 유령에겐 안 보임(키 R). 마피아 동료(및 유령에게 공개된 마피아) 이름표는 `--mafia`.

### 미션 (4단계)
- **데이터** (`shared/theme.js MISSIONS`): `{ id, name, desc, steps: [{ roomId, type, params }] }`. 단계 유형 params: `hold {durationMs}` · `wires {count 5~6, panels?}` · `switches {count}` · `levers {count, tolerance}` · `calibrate {count 3, width, periodMs}` · `oxygen {slots, clogged, band}` (8단계에서 code 삭제, 아래 "8단계" 참고). 단계형(2단계, 서로 다른 방, 순서대로) 3개 + 단일 20개, 단계 총 26개.
- **스테이션** (맵): 단계마다 하나, `stationId = "<missionId>:<stepIndex>"`, 레이아웃 `rooms[].stations: { 'fuel_transfer:0': [x, y] }`(타일, 그 단계의 방 안). 비고체 오브젝트. 클라 데이터 `{stationId, missionId, stepIndex, type, x, y, roomId}`. 검증 ⑥: 모든 단계에 스테이션 정확히 1개 · 자기 방 안 · 통과 가능 · 모든 방에 ≥1 · 서로 2.5타일 이상.
- **스테이션 표시** (매 프레임, `mapRender.drawStation`): 모양은 유형별(hold 탱크·밸브 / wires 배선 패널 / switches 스위치 판 / levers 레버 / calibrate 계기판 / oxygen 필터·펌프) — 한눈에 무슨 미니게임인지 보이게. 유형이 `MINIGAME_TYPES[type].wall`이고 지점 바로 위가 벽이면 벽에 걸린 패널로 그린다(`station.wall`). 상태는 **나 기준만**: 기본(어둡게 + 작은 불) / 내 현재 단계(앰버 느린 깜빡임 + 외곽선) / 내가 끝낸 단계(`--ok` 불). 다른 사람의 완료는 절대 표시하지 않는다.
- **직업 속성**: `hasMissions`(진짜) / `fakeMissions`(가짜 목록, 기본값 `!hasMissions`). 둘 다 false면 목록 없음. `onMissionComplete` 훅은 진짜 단계 완료에서만.
- **배정** (`systems/missions.js assignMissions`, PLAYING 첫 진입): 서로 다른 미션 `missionsPerPlayer`개(기본 3 — 11 전엔 2, 풀보다 크면 풀 크기) — 그중 `floor(n/2)`개는 연계(단계 2개 이상) 미션(10.15), 첫 단계 방이 같은 미션은 2개까지. 서버 상태 `player.missions = [{missionId, stepIndex, doneSteps, fake}]`, 진행도 `game.missionStats {done,total}`은 **단계 수**로 센다(진짜만). 퇴장하면 그 사람의 진짜 미완료 단계만 total에서 빼고 `checkGameEnd`.
- **세션 프로토콜**: `missionStart{missionId}` → 검증(PLAYING · 배정됨 · 현재 단계 스테이션 · 미완료 · 1.5타일 이내 · 살아 있으면 시선(유령 생략) · 열린 세션 없음 · 초당 3회) → `missionPuzzle{type, puzzle=publicPuzzle}` (secret은 서버에만). 세션 중엔 이동 정지. `missionSubmit{answer}` → 검증(정답 · 최소 시간 `MISSION.MIN_MS`: hold ≥ 90%, wires ≥ 1.5초, 나머지는 유형별 · 거리 1.5+0.5타일) → 성공 `missionResult{ok:true, closed:true}` + `missionListUpdate`. 오답/너무 빠름은 세션 유지(`closed` 없음), 거리 이탈·페이즈는 닫힘. 세션은 60초 타임아웃·취소·연결 끊김·사망(킬 시 피해자 세션 취소)·회의에서 끝난다(`missionResult{ok:false, reason, closed:true}`). 시작 실패는 `missionResult{ok:false, reason, stage:'start'}`.
- **가짜 미션**: 같은 세션·같은 퍼즐로 진행되고 목록에 체크도 되지만, 진행도·훅·승패에는 반영되지 않는다.
- **승패**: 진짜 단계 완료 → `done++` → `onMissionComplete` → `checkGameEnd` → 100%면 시민 승리.
- **5단계에서 호출할 함수**: `cancelAllMissionSessions(game, 'meeting')`(회의 시작 시 모든 세션 종료) · `snapshotProgressForMeeting(game)`(`missionBarMode='meeting'`일 때 회의 시점 진행도 고정). 자리는 `game.js` MEETING_DISCUSS 진입의 TODO(5단계).
- **진행 바**: 스냅샷 `progress {done,total}` — 방 설정 `missionBarMode`: `always`(기본, 실시간) / `meeting`(회의 때만 갱신) / `hidden`(안 보냄). 상단 가운데, 퍼센트는 tabular 숫자.
- **정보 노출 규칙**: 목록은 본인에게만, 진짜/가짜 구분 필드 없이 같은 모양(`publicList`). 퍼즐은 publicPuzzle만. 다른 사람에게는 스냅샷 `others[].busy`(세션 중, 진짜/가짜 동일) 하나만 → 머리 위 공구 아이콘. 지도 마커는 내 현재 단계 스테이션만.
- **클라 HUD**: 좌상단 접히는 미션 목록(이름·방·단계 n/2, 완료는 체크 + 취소선, 유령 안내 문구 없음 — 10.3), 내 현재 단계 스테이션 근처에서만 "E + 미션 이름" 프롬프트(터치는 사용 버튼), 미니맵/전체 지도 마커.
- **미니게임 모달**: `--bg-1` 패널, 왼쪽 이름·설명·"단계 1/2", 오른쪽 미니게임. 어두운 배경(blur 없음), 닫기 버튼·Esc = 취소. 성공하면 0.4초 표시 후 닫힘. 터치 대상 44px 이상, 좌표는 `toLocalPoint/localRect`.
  - hold: 누르는 동안 게이지가 차고 떼면 천천히 빠짐(Space도 됨) → 가득 차면 `{held:true}`
  - wires: 양쪽 벽에서 끊어져 나온 전선(단자 머리 + 피복 + 벗겨진 구리 가닥, 오른쪽은 좌우 반전)을 같은 색끼리 잇는다. 왼쪽 고정, 오른쪽 섞임. 구분은 색만(기호 없음, 10.5 — 사용자 결정), 끌거나 탭-탭으로 연결, 이은 선은 피복 전선처럼 살짝 처지며 구리 끝을 덮는다. 틀린 연결은 사라짐 → `{pairs:[[l,r],...]}`. 색 `--wire-1~6`·`--wire-copper`
  - switches / levers / calibrate / oxygen: 아래 "8단계" 참고
- **새 미니게임 유형 추가**: ① `server/missions/types/<id>.js`(`generate/minMs/check/verify`) + `server/missions/index.js`에 등록 ② `shared/constants.js MISSION.MIN_MS`에 최소 시간 ③ `client/js/minigames/<id>.js`(`{ id, mount(container, puzzle, api) → { unmount(), wrong?(reason) } }`, `api = { submit, cancel, now, elapsed }`) + `minigames/index.js`에 등록 ④ theme.js 미션 단계에서 `type: '<id>'` ⑤ 봇 `tools/botClient.js solvePuzzle`에 풀이 추가 ⑥ `npm test`.

### 회의 (5단계)
```
PLAYING ──report / emergency──▶ MEETING_DISCUSS ──discussTime(0이면 건너뜀)──▶ MEETING_VOTE
  ──voteTime (산 사람 전원 투표 시 2초 뒤)──▶ MEETING_RESULT ──7초(MEETING_RESULT_MS)──▶
  checkGameEnd ? GAME_OVER : PLAYING (시체 정리 · 허브 원형 배치 · 킬 쿨타임=killCooldown · 긴급 공용 쿨타임 시작)
```
| 트리거 | C→S | 조건 | 실패 응답 |
|---|---|---|---|
| 시체 신고 | `report {}` | PLAYING · 살아 있음 · 벤트 밖 · 시체 2.5타일 이내 · 벽 너머 불가. **긴급 쿨타임과 무관** | `reportDenied {reason: range\|blocked\|dead\|vent\|phase}` |
| 긴급 버튼 | `emergency {}` | PLAYING · 살아 있음 · 벤트 밖 · 버튼 3.4타일 이내(테이블이 4×4라 2타일은 닿지 않음) · 공용 쿨타임 | `emergencyDenied {reason: limit\|cooldown\|range\|dead\|vent\|phase, remainingMs}` |
| 캐나다 거위 | (훅) | 킬로 죽으면 `afterAction`으로 킬러 명의 `forceReport` | — |
- **동시 요청**: 서버는 단일 스레드라 먼저 처리된 요청이 회의를 열고, 나머지는 `phase`로 거부된다. 유령은 둘 다 못 한다.
- **긴급 버튼 규칙**: 게임 시작 후 `emergencyInitialCooldown`, 회의(원인 무관)가 끝난 뒤 `emergencyCooldown` 동안 모두가 못 누른다. 사람별 횟수는 `emergencyPerPlayer`(10.23, 다 쓰면 `emergencyDenied{reason:'limit'}`). 스냅샷 `emergencyRemainingMs`(공용 정보)·`self.emergencyLeft`(제한이 있을 때 본인 남은 횟수) → HUD 칩 "긴급 회의 N초 · K회 / 가능 · K회 / 다 씀", 버튼 앞 안내에 남은 초.
- **회의 시작** (`beginMeeting`, MEETING_DISCUSS 진입): 입력 큐 비움(이동 정지) · 벤트에서 꺼냄 · `cancelAllMissionSessions('meeting')`(클라는 토스트 없이 모달 닫음) · `snapshotProgressForMeeting` · `onMeetingStart` 훅 → 수신자별 `meetingStart {kind, callerId, callerName, bodyRoomId?/bodyRoomName?(showBodyRoom이고 신고일 때만), players[{id,name,color,alive,role?}], discussMs, voteMs, resultMs, anonymousVotes, canVote}`. `role`은 `getVisibleRoleInfo`를 거친 것만(자기 자신·마피아 동료·유령 공개 옵션).
- **토론 건너뛰기**: `skipDiscuss {on}` — DISCUSS 중 · 산 사람만 · 켜고 끌 수 있음. 모두에게 `discussSkip {ids, needed}`(`meetingStart.skipNeeded`도 같은 값). `needed = max(1, 산 사람(연결 중) − 1)`이고, 요청한 산 사람(연결 중) 수가 needed 이상이 되면 즉시 MEETING_VOTE(투표 시간은 처음부터 전부). 누가 나가면 needed를 다시 계산해 바로 검사한다(`removePlayer`). `discussTime`이 0이면 DISCUSS가 없으니 해당 없음. 클라: 토론 중 하단 [토론 건너뛰기 n/m] 토글 + 카드에 건너뛰기 표시.
- **투표**: `vote {target: playerId | 'skip'}` — VOTE 중 · 산 사람만 · 한 번(변경 불가) · 산 사람 대상(자기 자신 가능). 모두에게 `voteStatus {votedIds}`(누가 했는지만, 대상은 비공개). 거부는 요청자에게 `voteStatus {denied, votedIds}`. 산 사람(연결 중) 전원이 투표하면 2초 뒤 결과, 연결이 끊긴 사람은 기권으로 빠져 회의가 멈추지 않는다.
- **집계** (`vote.js tallyVotes`, 순수): 직업 `voteWeight`(기본 1)로 가중. 단독 최다이고 건너뛰기보다 **많아야** 추방. 결과 `{ejectedId|null, reason: majority|tie|skip|none, tally, skip, voteMap}`. 미투표는 기권(집계 제외), 죽은 사람의 표/죽은 대상은 무시.
- **결과** `meetingResult {ejectedId, reason, tally, skip, voteMap?, ejectedRole?{name,team} | roleHidden?}` — `anonymousVotes`면 voteMap 제거(득표 수만), `revealRoleOnEject`면 추방자 직업 이름·팀 공개. 추방은 시체 없는 사망(`killPlayer(..., {createBody:false, cause:'eject'})`) + `onDeath{cause:'eject'}` → `onVoteResolved` 훅. 승패는 결과를 보여 준 뒤 판정.
- **채팅**: 대기실과 회의(DISCUSS·VOTE·RESULT). 8단계부터 게임 중에도 유령끼리(ghost)·배 속(belly) 채팅이 된다(아래). 회의 중 산 사람 말 → 전원, 유령 말 → **유령에게만**(서버가 수신자를 거른다, `channel: alive|ghost`). 1초 1개 · 100자 · textContent로 표시. 회의 채팅은 대기실 기록에 남지 않는다. PLAYING에서 산 사람(배 속 아님)·GAME_OVER에선 거부.
- **화면** (`screens/meeting.js`): 카드 등장 연출(`enter`)은 회의마다 처음 한 번만 — 표·선택으로 다시 그릴 때는 `is-settled`(투표 확인 말풍선도 처음 뜰 때만)라 격자가 깜빡이지 않는다(10.7). 배너 "시체 발견"/"긴급 회의"(1.7초) → 카드 그리드(character.js) + 채팅(유령 말은 흐린 기울임 + "유령" 태그) + 페이즈·남은 초·시간 막대(마지막 5초 빨강·틱 소리). 투표: 카드 선택 → 카드 아래 "투표할까요? [투표] [취소]"(7단계) / [건너뛰기]. 결과: 카드에 투표자 색 칩(익명이면 "N표") → 추방 연출(무대 왼쪽 밖에서 오른쪽 밖까지 같은 속도로 회전하며 쭉 날아가 사라짐 — 거리는 무대 폭 기준이라 강제 회전 화면에서도 멈추지 않음) + **타자 연출**(`typeLines`: 글자마다 62ms·`sfx('type')` 뜨드득 방송음, "○○은 마피아가 ‥ 아니었습니다."처럼 문장 중간 0.52초·줄 사이 0.64초 쉼, 안 친 글자는 `visibility:hidden`으로 자리만 잡아 가운데 정렬이 흔들리지 않음, 조사 은/는은 끝 숫자·영문도 읽는 소리로) "○○는 마피아였습니다 / 마피아가 아니었습니다" + "마피아가 n명 남았습니다"(7단계) 또는 "아무도 추방되지 않았습니다" + 사유 → PLAYING이면 페이드아웃. 추방당한 본인은 사망 연출 대신 회의 화면 연출만.
- **GAME_OVER**: (9단계에서 바뀜 — 아래 "9단계") 승리한 사람들이 무대에 한 줄로 + "(팀) 승리" + 사유. 표(직업·생존·킬·완료 미션)는 [전체 기록]. 통계는 `player.stats {kills, missionsDone}`(가짜 미션 제외, 미션 단위).

### 벤트 · 새 직업 (5단계)
- **벤트** (맵 데이터 `shipLayout.js vents`, 방 기준 좌표 + `links`): 14개 · 5개 망. 검증 ⑦: 연결 대상 존재 · 양방향 · 자기 자신 아님 · 최소 1개 · 미션 지점과 2타일 이상. 직업 속성 `canVent: true`(마피아·기계공)만 쓴다 — 시스템은 이 속성만 본다.
- `vent {action:'enter'|'move'|'exit', ventId?}` (`systems/vents.js`): PLAYING · 생존 · `canVent` · 동작 간격 350ms. enter = 1.3타일 이내 · 벽 없음 · 미션 중 아님. move = 지금 벤트와 연결된 벤트로만. 안에 있으면 다른 사람 스냅샷에서 빠지고(유령에겐 `inVent`로 흐리게), 이동·킬·신고·긴급·미션 불가, 킬 대상도 아님. 회의·사망 시 자동으로 나온다. 스냅샷 `self.vent`, 시야 안 출입 연출 `ventFx[{x,y,age}]` + 소리. 실패는 `ventDenied {action, reason}`.
- **클라**: 근처에서 "E 벤트 들어가기"(터치: 사용 버튼). 안에서는 연결된 벤트 방향 화살표(방 이름 표시)를 누르거나 방향키/조이스틱을 그쪽으로 밀면 이동, E로 나오기.
- **캐나다 거위**(`goose`, 시민): 킬로 직접 죽으면 죽인 사람이 즉시 그 시체를 신고한 것으로 회의가 열린다(`onDeath` → `game.afterAction(() => game.forceReport(killer, body))`). 추방으로 죽으면 아무 일 없음.
- **기계공**(`mechanic`, 시민): `canVent: true` + `ventCooldown: 15`·`ventMaxSec: 10`, 능력 `vent`(Q, 10.18). **자경단**(`vigilante`, 시민 — 10.24에서 보안관으로 바뀜): `처단`(Q) 게임당 1회(`uses: 1`), 팀 무관, 쿨타임·사거리는 킬 설정을 쓴다. 남은 횟수는 스냅샷 `self.uses` → 버튼 왼쪽 위 "xN".
- **인원 설정**: 대기실 설정 "직업" 탭 = 마피아팀(마피아 수) / 시민팀(캐나다 거위·기계공·자경단 0~3명). 직업 정의의 `countSetting: 'roleGoose'`가 설정 키를 가리키고, 배정은 마피아 → 설정된 직업(앞에서부터, 자리가 모자라면 자름) → 남은 자리 일반 시민. 탭에 "지금 N명 기준 · 일반 시민 M명"을 보여 준다.
- **효과음** (`client/js/sound.js`, 이름별 60ms 스로틀, `sfx(name, {volume, i, last})`): (10.5) 게임 시작 전환 — `launch`(카운트다운 시작) → `lineup`(실루엣마다, 순서대로 높아짐) → `count`(3·2·1, 마지막 높게) → `reveal` + 팀 화음 `stingCrew/Mafia/Neutral`(본인 직업) → `mate`(동료 카드) → `enterGame`(게임 화면으로, 에어록), 대기실 입장 `dock`·인원 `join/leave`, 지도·첫 화면 시트·도움말 `slideIn/slideOut`, 체험 직업 바꿈 `slideIn`+화음 / 봇 리셋 `powerDown→powerUp`, 결과 무대 `stand`(한 명씩), 직업 팝업 닫기, 전역 클릭음 대상에 메뉴 타일·링크·색 화살표·방 목록·체험 버튼·미션 목록 머리·채팅 버튼 추가. 재접속 복구는 조용히. 이전부터: 킬·사망·신고·긴급 사이렌·투표 시작/선택/해제/확정·표 들어옴·추방·무추방·토론 건너뛰기(요청/취소/다른 사람)·미션 모달 열기/닫기·미니게임(hold 압력 틱, wires 잡기/맞음/틀림, 스위치 딸깍, 필터 뽑기)·미션 단계/완료·벤트(내 들어가기/이동/나오기, 남의 출입)·능력·신고/긴급 버튼·상호작용 프롬프트·발소리·버튼 클릭(전역, `data-quiet`가 붙은 버튼은 자기 소리만)·준비·채팅 전송/수신·직업 공개·거부·승리/패배. 상단 스피커 버튼(음소거)을 따른다. 첫 입력 전에는 브라우저 정책상 소리가 나지 않는다. **잠금 해제는 `touchend`·`pointerup`·`click`·`keydown`에서도 시도한다** — 모바일 크롬·iOS 사파리는 손가락 `pointerdown`/`touchstart`를 사용자 동작으로 치지 않아 거기서만 열면 몇 분씩 소리가 안 났다(10.6). 상태가 `running`이 아니면(`suspended`·iOS `interrupted`) 입력마다 다시 깨운다.
- **배경 음악** (`client/js/music.js`, 파일 없이 WebAudio 실시간 연주, A단조 4마디 96 BPM): `main.js route()`가 페이즈마다 `setMusic` — PLAYING은 `play`(베이스 펄스·아르페지오·하이햇), DISCUSS·RESULT는 `meeting`(낮고 조용하게), **VOTE·대기실·직업 공개·GAME_OVER·첫 화면에서는 페이드아웃 후 정지**. 음소거, 설정 메뉴 "배경 음악" 끔(prefs `music`), 탭 숨김이면 소리 없음. 킬 순간 화면이 짧게 흔들린다(저사양 모드 제외).

### 마피아 직업 · 중립 · 직업 아이콘 (6단계 전 추가)
- **총잡이**(`gunner`, 마피아팀): 킬 능력에 `rangeBonus: 1.5`(킬 사거리 + 1.5타일) · `cooldownScale: 1.5`(킬 쿨타임 1.5배 — 11 전엔 2배, 초기 쿨타임은 그대로) · `teleport: false`(시체로 이동 안 함) · `fx: 'shot'`. 서버가 `game.addShotFx` → 스냅샷 `shots[{id,age,d,x1?,y1?,x2?,y2?}]` — 양 끝 중 하나라도 보이면 좌표, 아니면 `SHOT.HEAR_TILES`(22타일) 안에서 거리 `d`만. 클라는 섬광·탄도선(`drawShot`)과 거리에 따라 작아지는 총소리, 가까우면(10타일) 화면 흔들림.
- **역병의사**(`plague`, 마피아팀): 능력 두 개가 `slot: 'kill'`로 버튼 하나를 같이 쓴다 — `infect`(target `nearbyBody`, `INFECTION.INFECT_RANGE_TILES` 2.2, 감염 안 된 시체) / `kill`(`uses: 1`). 클라는 그룹에서 "대상 있고·준비됐고·횟수 남은" 첫 능력을 보여 주고, 없으면 마지막(킬)을 보여 준다(`abilityGroups`·`setButtonAbility`).
- **감염 흐름** (`systems/infection.js`): ① 시체에 `body.infection = {team, by}` — 표식은 감염시킨 팀 스냅샷에만(`bodies[].infected`) ② **다른 팀**이 그 시체를 신고하면 신고자 감염(stage `incubating`, `meeting.js beginMeeting` → `spreadOnReport`) ③ 그 회의가 끝나 PLAYING으로 돌아올 때 `advanceInfections` → `sick` — 모두에게 초록 연출(`others[].infected`, `self.infected`) ④ 다음 `callMeeting`(신고·긴급 무관) 때 `plagueDeaths`가 시체 없이 사망(cause `'plague'`, `onDeath` 훅) → 게임이 끝나면 회의 대신 GAME_OVER, 아니면 `meetingStart.plagueDeaths[{id,name}]`로 회의 채팅에 시스템 줄. 사망 시 감염 상태는 지워진다.
- **사이코패스**(`psycho`, 중립): `team: 'neutral'`, `countsAs: 'citizen'`(마피아 승리 계산·자리는 시민), 능력 없음, 가짜 미션. 투표로 추방되면 `onDeath{cause:'eject'}`에서 `game.declareWin({winner:'neutral', reason:'psychoEjected', winnerIds, winnerName})` → 결과 화면 뒤 GAME_OVER(`evaluateWin`이 `declaredWin`을 먼저 본다). 시민이 마피아를 다 잡아 이기면 사이코패스는 패배. `gameOver`에 `winnerIds`·`winnerName`이 있으면 클라는 그 사람만 승리로 처리. 직업 공개 화면·회의 추방 문구는 `--neutral`(노랑).
- **능력 속성 추가** (`validateRoleDef`가 검증): `rangeBonus`(0~10타일) · `cooldownScale`(0 초과 10 이하) · `teleport`(기본 `KILL.TELEPORT`) · `fx: 'shot'` · `slot`(같은 slot = HUD 버튼 하나) · target `'nearbyBody'`(range 필수). 사거리·쿨타임은 서버·클라·봇 모두 `abilityRangeTiles`/`abilityCooldownMs`(shared/constants.js)로 계산한다.
- **인원 설정**(10.22에서 바뀜 — 아래 "10.22"): 직업 탭 마피아팀(`mafiaCount`, `roleGunner`, `rolePlague` 0~3) / 시민팀 / 중립(`rolePsycho` 0~2 — 2명이면 사이코소시오패스 둘(10.39), 시민 자리에서 뽑음). `roleCountsFromSettings`는 `countsAs` 기준으로 자리를 나눈다 — 특수 마피아가 마피아 자리를 먼저 채우고 남으면 일반 마피아.
- **직업 아이콘**: 직업 정의의 `iconId`(icons.js `roleMafia`·`roleGunner`·`rolePlague`·`roleCitizen`·`roleGoose`·`roleMechanic`·`roleVigilante`·`rolePsycho`). 인게임 왼쪽 아래 `#hud-role` 버튼은 이름 대신 아이콘(팀 색). 처음엔 "!"가 깜빡이고, 누르면 "(직업 이름) : (설명)" 팝업 + "!" 사라짐, 바깥을 누르면 닫힘(`hud.js setRoleBadge`). 결과 화면 표에도 아이콘.
- **토큰·소리 추가**: `--neutral(-soft)`, `--shot`, `--infect`, 맵 꾸밈 `--map-lamp/-screen/-deco-dark/-deco-light/-hazard/-cross`. 효과음 `gunshot`(거리별 `sfx(name,{volume})`), `infect`, `plague`, `rolePop`.

### 재접속 · 안정화 · 배포 (6단계)
- **세션 토큰**: 방에 들어가면 서버가 128비트 토큰을 `session{token, roomCode}`로 준다 → 클라는 localStorage `mafia11.session`에 저장하고, **연결될 때마다(welcome 직후) 가장 먼저 `resume{token}`**을 보낸다. 성공하면 `resumed`(fullState), 실패하면 `resumeFailed{reason: expired|roomGone|kicked, msg}` → 첫 화면 + 한국어 안내(`RESUME_FAIL_MSG`). 나가기·강퇴·방 삭제 시 토큰 무효(`deadTokens`에 이유 기록).
- **플레이어 id = 처음 연결의 client.id**. resume하면 새 연결의 `client.id`를 그 id로 바꾸고 `lobby.sessions`를 갈아 끼운다. 옛 연결의 메시지는 `isCurrent(client)`로 무시. 같은 토큰으로 두 번째 연결이 오면 앞 연결에 `replaced`를 보내고 넘겨받는다(클라: 연결 정지 + "이 화면에서 계속" 오버레이).
- **유예**: 끊기면 바로 지우지 않는다 — LOBBY 60초 · 게임 중 45초(`TIMING.GRACE_*`). 그동안 자리는 `offlineClient`(send 무시). PLAYING: 그 자리에 멈춘 채 다른 사람에게 평소처럼 보이고 **죽일 수 있다**(돌아오면 유령), 미션 세션은 취소(`game.setConnected`). MEETING: 기권으로 계산(조기 종료 판정에서 빠짐), VOTE 중에 돌아오면 늦게라도 투표 가능. 유예가 끝나면 기존 퇴장 로직(`removeFromRoom(..., {reason:'expired'})`) — LOBBY면 방장 위임, 게임 중이면 제거 → `checkGameEnd`. 모두 나가면 방 삭제(타이머·토큰 정리).
- **fullState** (`lobby.buildFullState`, 멱등): `room`(roomState) · `settings` · `chat` · `phase{phase,endsAt,emergencyReadyAt,round}` · `role`(`roleRevealFor` = getVisibleRoleInfo 경유) · `missions`(publicList) · `alive` · `snapshot`(PLAYING) · `meeting{start(meetingStartFor), votedIds, myVote, skipIds, skipNeeded, chat(볼 수 있는 채널 최근 50줄), result}` · `gameOver`. 클라는 기존 메시지 처리기를 순서대로 다시 태워 화면을 만든다(`meeting.restore`, `game.onResumed` = 예측 초기화 + seq 0).
- **연결 관리**: 서버는 25초마다 ping, 60초 동안 응답(pong·메시지)이 없으면 종료(`sweepDead`). 클라는 5초마다 `ping{c}` → `pong` 왕복으로 rtt(설정 메뉴·fps 줄), 15초 무응답이면 끊긴 것으로 보고 재연결. 백오프 `reconnectDelayMs` 0.5→1→2→4→5초, `visibilitychange`/`online`이면 즉시. 끊긴 동안 상단 띠 "연결이 끊겼어요 · 다시 연결 중"(입력 정지), 20초가 넘으면 [연결 진단](/diag) 링크. 처음부터 연결이 안 되면 "서버를 깨우는 중이에요 (최대 1분)".
- **오류 격리**: 한 방의 틱·타이머·핸들러 오류는 그 방만 — 5번 연속이면 `game.fail()` → `'fatal'` → `lobby.closeRoom(room,'error')`(남은 사람에게 `roomClosed` 안내, 토큰 무효). 프로세스 전체의 `uncaughtException`/`unhandledRejection`은 JSON 로그 후 종료(호스팅이 재시작).
- **제한값** (env로 변경): `MAX_ROOMS` 40 · ws `maxPayload` 4KB · Origin 검사(`ALLOWED_ORIGINS`, 비우면 같은 호스트만, Origin 없는 비브라우저는 허용) · IP당 연결 `MAX_CONN_PER_IP` 80(학교는 반 전체가 IP 하나라 넉넉하게) · 방 코드 오입력 IP당 분당 20번 · `perMessageDeflate` 끔. 방 코드 문자에서 O·0·I·1 제외(`ROOM_CODE_CHARS`). 30분 동안 아무 일 없는 LOBBY 방은 삭제(`housekeep`, 1분마다).
- **로그·지표**: `server/log.js` JSON 한 줄(채팅 내용 기록 금지). 틱 시간 측정 → 25ms 넘으면 10초에 한 번 경고. `/stats`는 STATS_TOKEN이 설정되고 맞을 때만(헤더 `x-stats-token` 또는 `?token=`, `?reset=1`로 지표 초기화).
- **HTTP**: `X-Content-Type-Options`·`Referrer-Policy`·`X-Frame-Options` + CSP(`script-src 'self'` — **인라인 스크립트·인라인 이벤트 핸들러 금지**, 스타일·폰트는 Pretendard CDN `cdn.jsdelivr.net` 허용, `connect-src`는 같은 호스트 ws/wss). index.html·JS·CSS는 `no-cache`(+ETag, 배포 즉시 반영), `?v=` 붙은 파일은 1년 immutable, 아이콘 하루. `compression`(gzip).
- **방장 도구**: 강퇴(`kick`, 대기실, 확인창, 그 기기는 그 방 재입장 불가) · 방장 넘기기(`transferHost`, 10.22 — 대기실, 확인창, 연결된 사람(봇 제외)에게만, 넘긴 사람은 준비 해제된 일반 참가자) · 잠금(`setLock`, 새 입장 차단, 방 목록에 "잠김") · 초대 링크 복사(`/?room=ABCD` → 첫 화면이 코드를 채우고 닉네임만 넣으면 입장). 게임 중인 방에 들어오면 "게임이 진행 중이에요. 끝나면 들어올 수 있어요."
- **버전 알림**: `welcome.serverVersion`(package 버전 + 커밋 해시 또는 부팅 시각)이 처음 받은 값과 다르면 "새 버전이 있어요 · 새로고침" 띠(강제 새로고침 없음). PWA manifest는 유지, 서비스 워커는 쓰지 않는다.
- **소리·연출** (`docs/AUDIO_AUDIT.md`): 소리·연출은 **그 클라가 이미 받을 자격이 있는 정보로만** 낸다(예외: 총소리 거리 — 의도됨). `client/js/audio.js`가 잠금 해제·마스터/효과음 음량(설정 메뉴 슬라이더, prefs)·음소거·탭 숨김 일시정지·같은 소리 60ms 간격·동시 8개 상한을 맡는다. `prefers-reduced-motion`이면 화면 흔들림·큰 섬광·추방 회전 등 큰 움직임을 끄고, 초당 3회 넘게 깜빡이는 연출은 없다. 저사양 모드는 파티클·흔들림 끔 + 게임 캔버스 0.6배 해상도(`prefs.LOW_SPEC_SCALE`).
- **운영 모드**(`NODE_ENV=production`): debug 메시지 거부(`DEBUG_DISABLED`), 디버그 패널 숨김, 시간 배속 무시. 클라에 `console.log` 없음.
- **검사 도구**: `test/roleContract.test.js`(등록된 모든 직업: 스키마·아이콘·정보 노출·훅 안전성·진영 집계 — 직업을 추가하면 자동 포함), `test/reconnect.test.js`, `test/http.test.js`(실제 서버: 엔드포인트·헤더·Origin·4KB·운영 모드), `tools/cheatTest.js`, soak `--flaky`(20판 모두 GAME_OVER 확인됨), loadtest(100명 ≈ CPU 12%·RSS 100MB).

### 7단계 — 사보타주 · 새 직업 · 회의 손질
- **회의 중 쿨타임 정지**: MEETING_DISCUSS 진입 때 `pauseCooldowns`(멈춘 시각 `game.cooldownPausedAt`), PLAYING으로 돌아올 때 `resumeCooldowns`가 멈춰 있던 만큼 모든 `readyAt`을 뒤로 민다(그다음 킬 재시작). 회의 중 스냅샷·`useAbility`는 멈춘 시각 기준. 모든 능력(킬·군기·교령·조사 …)에 똑같이 적용된다.
- **투표 확인**: 카드를 누르면 그 카드에서 말풍선이 떠서(아래 카드 위에 겹침, 레이아웃은 그대로) "OO에게 투표할까요?" + [✓ 투표(초록 선·반투명 채움)] [✕ 취소(빨강 선·반투명 채움)]. 건너뛰기는 하단 버튼 → 확인.
- **추방 결과 문구** (`revealRoleOnEject`, 기본 ON): "OO는 마피아였습니다." / "OO는 마피아가 아니었습니다."(마피아팀 여부만 — 중립은 구분 불가) + "마피아가 n명 남았습니다." 서버 `meetingResult.ejectedMafia`·`mafiaLeft`. 직업 이름은 보내지 않는다. `ejectImmune` 직업(정치인)이 최다 득표면 추방 없이 `immune{id, roleName}` → "정치인은 추방되지 않았습니다." + 남은 마피아 수.
- **색 겹침 없음**: 15색(`COLORS`)이 서로 충분히 다르고(`test/colors.test.js`), 한 방에서 같은 색 선택 불가.
- **사보타주** (`server/systems/sabotage.js`, 직업 속성 `canSabotage` — 기본 = 마피아팀):
  - (8단계에서 바뀜 — 전력은 정전, 산소는 oxygen 미니게임) 위기 `power`(전력실) · `oxygen`(산소 생성실) — 일반 미션보다 오래 걸린다. 한 번에 하나, 게임 시작 대기 `sabotageInitialCooldown`(기본 30초, 10.18). 두 위기는 **마피아팀 전체가 함께 쓰는 공용 쿨타임** `sabotageCooldown`(기본 50초 — 10.18 전엔 90, 10.23 전엔 60, 30~180) — 고친 뒤부터. 제한 시간 `sabotageTime`(기본 45초) 안에 아무나(산 사람) 그 방 수리 지점(`fix:<kind>`, 레이아웃 `rooms[].sabotage`)에서 수리 미션(missionId `sabotage:<kind>`, 미션 세션 재사용)을 끝내면 해결. 시간이 다 되면 `endGame('mafia','sabotage')`. 위기 중엔 긴급 버튼 불가(`emergencyDenied{reason:'sabotage'}`), 시체 신고는 가능. **신고로 회의가 열리면 위기는 멈췄다가(`suspended`), 회의가 끝나면 제한 시간을 처음부터 다시 걸고 이어진다.**
  - 문 닫기 `doors{doorId}`: `layout.doorRooms` 방(8단계: 3곳)의 출입구(buildMap이 복도-방 경계 타일을 8방향 연결로 묶어 자동 생성, 문 8개)를 **문 하나씩** 10초 동안 고체+불투명으로 → 이동·시야 차단, 걸쳐 있던 사람은 밀려남. 쿨타임은 문마다: 다시 열린 뒤 60초, 게임 시작·회의 끝 직후 10초(`DOOR_INITIAL_MS`). 회의가 열리면 전부 열림. 위기와 별개. 클라는 닫힐 때 문짝 두 개가 양끝에서 미끄러져 맞물리고(260ms, ease-out), 열릴 때는 반대로 양끝으로 빠진다(340ms, ease-in-out). 도중에 상태가 바뀌면 그 자리에서 이어서 반대로(`sabotageUi.js doorAnim`).
  - 스냅샷: 모두 `sabotage{kind,leftMs}`·`doorsClosed[doorId]`, `canSabotage` 직업만 `sabotageReadyMs`·`doorReadyMs{doorId: ms | -1(닫힘)}` (마피아팀 모두 같은 값). 거부 `sabotageDenied{reason: phase|role|rate|badRoom|active|cooldown}`.
  - 클라: 마피아팀은 **지도를 열면(M·지도 아이콘·미니맵) 그대로 사보타주 지도** — 전력실·산소 생성실 버튼 + 문마다 작은 버튼(쿨타임 남은 초를 버튼 안에, 닫힌 문은 빨강). 게임 시작 때 지도 아이콘에 "!"(처음 열면 사라짐). 별도 사보타주 버튼은 없다. 위기 중 상단 가운데 "이름 · 남은 초 · 방", 화면 테두리 1초 주기 빨간 경보(reduced-motion이면 고정), 미니맵 경고 삼각형, 수리 지점 깜빡임, 마지막 10초 틱 소리. Esc로 지도 닫기.
- **벤트 연출** (`render/ventAnim.js`): 뚜껑이 위로 젖혀졌다 닫히고(0.48초), 캐릭터는 발 기준 세로 눌림·가라앉음(`drawPlayer opts.squash/sink`, 모양은 그대로)으로 웅크려 들어가거나 튀어나온다. 서버 `ventFx[{kind:'enter'|'exit', id, color, facing}]`.
- **미션 모달**: 패널 폭을 화면에 맞춰(`min(100%, max(110u, 680px))`) 폰 회전 화면에서도 가로 스크롤 없음, 낮은 화면은 `max-height` 미디어 쿼리로 압축.
- **새 직업**
  - 장의사(`undertaker`, 시민): 조사(Q, `nearbyBody`, 15초) → 본인에게만 `abilityResult{ability:'autopsy', name, roleName, team, infected}` → 화면 가운데 표시. 패시브 `seesInfection: true`(감염 시체 표식이 보임).
  - 정치인(`politician`, 시민): `ejectImmune: true`.
  - 영매사(`medium`, 시민): 교령(Q, target `none`, 초기·재사용 10초 — 10.21에서 30 → 15, 10.22에서 10) → `abilityResult{ability:'seance', ghosts}` → "현재 n명의 유령이 있습니다."
  - 스파이(`spy`, 마피아): `extraMissions: 1`(가짜 미션 +1 — 11 전엔 +2). 킬은 `locked`·`gold`(골드건, `cooldownScale 0.5`) — 훅 `onFakeMissionComplete{allDone}`에서 `game.unlockAbility(player,'kill',5000)` → 스냅샷 `self.unlocked[]` → 버튼이 나타남 + 가운데 알림.
  - 군기반장(`disciplinarian`, 마피아): 기본 킬 + 군기(F, `nearbyPlayer`, 25초, 다른 팀·표식 없는 사람). `setMark(kind:'discipline', mutes:true)` — 한 사람에게만(새로 걸면 옮겨 감). 표식은 건 사람·유령에게만(스냅샷 `others[].mark`, 회의 카드 `players[].mark`), 걸린 사람은 그 회의 채팅 불가(`ERR.CHAT_MUTED`, 입력창 비활성), 회의가 끝나면 사라짐.
- **새 직업·능력 속성**: 직업 `ejectImmune` · `canSabotage` · `seesInfection` · `extraMissions(0~10)`, 능력 `locked`(해금 전 사용 불가, 버튼 숨김) · `gold`(황금 버튼) · target `'none'`, `targetHint` `unmarked`·`unexaminedBody`·`uninfectedBody`. 훅 `onFakeMissionComplete`. 시스템 코드는 이 속성만 본다.
- **문구 손질**: 설명이 긴 안내·"·" 나열을 짧은 한 문장으로, 능력 버튼은 팀 색, 도움말에 F·지도(사보타주) 추가.

### 8단계 — 미니게임 · 정전 · 게임 중 채팅 · 새 직업
- **문 줄이기**: `layout.doorRooms` = 식당·화물칸·무기고 3곳(문 8개).
- **미니게임**(숫자 입력 code는 삭제): 모두 서버가 정답·최소 시간(`MISSION.MIN_MS`)을 검증하고, 봇 `solvePuzzle`이 푼다.
  - switches(벽): 위 표시등과 똑같이 스위치를 켜고 끈다 → `{on}`.
  - levers: 세로 레버를 표시된 띠 안에 맞춘다(끌기·키보드) → `{values}`.
  - calibrate: 바늘이 초록 구간에 들어올 때 Space/탭 3번 — 바늘 위치는 `shared/needle.js` 시간 함수, 클라는 누른 시각(`api.elapsed()`)만 보낸다 → `{taps}`.
  - oxygen(산소 생성실 전용 오리지널): 막힌 필터를 모두 뽑고 → 펌프를 눌러 압력을 초록 구간에 맞춰 잠근다 → `{removed, pressure}`. 산소 위기 수리도 이것.
  - wires(벽): `panels: n`이면 배선판 n개를 나란히 → `{boards}`.
  - 벽 패널: `shared/theme.js MINIGAME_TYPES`의 `wall: true`(배선·스위치) + 지점이 벽 바로 아래(레이아웃 행 0) → `station.wall`, 벽에 걸린 패널로 그린다(10곳).
- **전력 차단 = 정전**(`SABOTAGE.CRISES.power`, `timed:false, blackout:true`): 제한 시간·게임 끝 없음. 켜져 있는 동안 `canSabotage`가 아닌 사람 시야 × `BLACKOUT_VISION`(0.38, 최소 2타일) — 서버 시야 필터와 스냅샷 `self.visionTiles` 둘 다. 클라는 시야 반경을 0.32초(좁아짐)/0.45초(돌아옴) 시간 상수로 부드럽게 바꾼다(reduced-motion이면 즉시). 수리 = 배선판 2개(`panels: 2`). 회의가 열려도 계속된다(멈추는 것은 timed 위기만). 위기 중 긴급 버튼은 정전·산소 모두 막힌다(`crisisBlocksEmergency`, 10.10 — 그 전엔 산소만).
- **게임 중 채팅**(`client/js/sideChat.js`, 왼쪽 아래 채팅 버튼 + 안 읽은 수 배지, 반투명 판 `--chat-glass`, blur 없음):
  - 유령(`channel:'ghost'`): PLAYING 중에도 유령끼리만. 기록 `room.ghostChat`은 회의 채팅의 유령 줄과 하나로 이어진다(회의를 열면 앞 기록을 흐리게 + "회의 시작" 줄).
  - 배 속(`channel:'belly'`): 삼킨 사람 + 지금 배 속에 있는 사람만. `game.bellyChat`(삼킨 사람별), 소화·탈출 때 비운다.
  - 서버가 보낸 사람 상태로 채널을 정한다(클라 선택 없음). fullState에 `ghostChat`·`bellyChat`.
- **새 직업·관계**
  - 휘슬블로어(`whistleblower`, 시민 — 10.24에서 휘슬 걸기로 바뀜, 속성 `whistleOnReport`): 이 사람의 시체가 신고된 회의에서 투표가 시작되면(`whistleOnVote`) **신고한 사람에게만**(진영 무관, 10.15) `whistle{killerId, victimId}` → 휘파람 소리 + 휘슬 팝업 + 범인 카드에 초록 피 화살. 시체의 `killerId`는 서버만 안다.
  - 연인(특수, 설정 `loversPairs` 0~1): 직업과 따로 붙는 관계(`p.loverId`). 시민+시민 또는 시민+마피아. 서로를 분홍(`--lover`)으로 알아본다(직업 공개·이름표·회의 카드 하트). 한 명이 죽으면(어떤 이유든) 다른 한 명도 죽는다(cause `'lover'`). 팀 승리는 그대로 따르고, 둘 다 살아서 산 사람이 3명 이하가 되면 즉시 연인 승리(`loversFinal`).
  - 아옵(`aop`, 중립, `soloKiller`): 삼키기(Q, 킬 사거리·쿨타임) — 시체 없이 배 속으로(`game.swallow`). 삼켜진 사람(`p.eatenBy`)은 살아 있지만 판에서 빠진다(`isActive` false: 움직임·능력·미션·신고·투표 제외, 다른 사람 화면에서 사라짐). **승패 집계에서는 소화되기 전까지 자기 직업 진영의 산 사람으로 센다** — 그래서 아옵이 삼킨 순간 마피아가 동수 승리하지 않고, 마피아는 회의를 열어 소화시키거나 아옵을 죽이고 나온 사람까지 잡아야 한다. 아옵도 혼자 이기려면 소화(회의)가 필요하다. 카메라·시야는 삼킨 사람 기준. 회의가 열리면 소화(시체 없는 사망, `digest`), 아옵이 죽으면 그 자리에서 모두 나온다. 판에 아옵 혼자 남으면(배 속 사람은 세지 않음, 11) 즉시 승리(`soloSurvivor`) — 아옵은 마지막 사람을 삼키는 순간 이긴다. 살아 있는 `soloKiller`가 있으면 마피아 전멸만으로는 시민 승리가 아니고, **마피아 동수 승리도 없다**(마피아와 1:1이어도 계속).
- **새 속성**: 직업 `soloKiller` · `whistleOnReport`, 미니게임 유형(`MINIGAME_TYPES`) `wall`. 시스템은 이 속성만 본다.
- **능력 버튼 얼굴**(능력 속성 `face`, `client/js/abilities.js setButtonAbility`): 버튼에 이름 글자는 없고(aria-label에만) — `face:'kill'` = 경로로 그린 굵은 기울임 **KILL** 글자(`icons.js killWordSvg`, 마피아·역병의사 킬) · `face:'killIcon'` = 아이콘 + 아래 작은 KILL(총잡이 `gun` 권총, 스파이 `gunGold` 금색 권총 = 골드건) · 없으면 아이콘만(처단·조사·교령·삼키기·군기·감염). 횟수는 `x1`처럼. 휘슬 팝업은 "휘슬 / 범인 OO"만, 화살은 금속 화살대 + 빨간 깃 + 튄 초록 피·줄기·방울 + 흘러내리는 피.
- **표면 마감 버그 수정**: `background: var(--sheen), var(--x-fill), var(--bg)`처럼 가운데 층에 색 변수를 쓰면 선언 전체가 무효라 반투명 채움이 안 그려졌다 → `linear-gradient(var(--x-fill), var(--x-fill))`로(15곳). **배경 여러 층에서 색은 마지막 층에만** 쓴다.

### 9단계 — 결과 화면 · 계정(선택) · 통계 · 도전과제
- **결과 화면** (`client/js/screens/victory.js`): 표 대신 **이긴 사람만** 별 배경 무대 위 발판에 한 줄로 선다(가운데를 보고, 살아 있으면 `alive` 자세, 죽었으면 `ghost` 자세로 둥실 — 유령은 유령 그대로). 이름 + 직업(팀 색) + "유령". 위에 승리 제목(팀 색): 마피아 승리 / 시민 승리 / `winnerName` 승리(사이코패스·아옵·연인 — `gameOver.winnerName`). 하나씩 올라오는 입장(90ms 간격, reduced-motion이면 없음). 표는 [전체 기록] 패널. 이긴 사람 = `winnerIds`가 있으면 그 사람들, 없으면 `role.team === winner`.
- **계정(선택)**: 로그인하지 않아도 지금과 똑같다. `GOOGLE_CLIENT_ID`가 있으면 첫 화면 브랜드 아래 작은 구글 로그인 버튼(GIS, 스크립트는 그때만 불러옴 → CSP에 `https://accounts.google.com/gsi/`가 그때만 추가, Referrer-Policy는 `strict-origin-when-cross-origin`). 없으면 로그인 칸 자체가 안 보인다. 개발 모드 + `MAFIA_DEV_LOGIN=1`이면 "개발용 로그인"(이름만).
  - 서버(`server/accounts.js`): 구글 ID 토큰을 JWKS(RS256)로 직접 검증(서명·iss·aud=클라이언트 ID·exp) → 구글 `sub`와 이름만 쓴다(이메일 저장 안 함) → 우리 계정 토큰 발급(저장소엔 sha256만, 계정당 8개). `GET /api/config`·`POST /api/auth/google{credential}`·`POST /api/auth/dev{name}`(개발)·`POST /api/auth/logout`·`GET /api/me`·`POST /api/me/title{title|null}` — 모두 `Authorization: Bearer`, IP당 분당 30회, 본문 4KB.
  - 저장: `DATA_DIR/accounts.json`(기본 `data/`, gitignore) — 1초 모아 임시 파일에 쓰고 rename, 종료 신호 때 flush. **Render 무료 디스크는 재배포·재시작 때 지워진다**(영구 디스크나 외부 DB가 필요 — docs/DEPLOY.md).
  - 게임 연결: `createRoom`/`joinRoom`에 `account`(계정 토큰, 선택) → 방 플레이어 `accountId`(재접속에도 유지). GAME_OVER 때 `lobby.recordAccounts` → 로그인한 사람에게만 `accountResult{won, xpGained, levelBefore, level, levelXp, levelNeed, plays, totalWins, wins, unlocked, title, newAchievements}`. 디버그 종료는 기록 안 함, 한 판에 한 번.
  - 통계 키: 팀 승리는 `mafia`/`citizen`, 중립 단독 승리는 **이긴 사람의 직업 id**(`psycho`, `aop` — 직업 데이터, 분기 없음), 연인 `lovers`. 화면 항목은 `shared/progress.js WIN_STATS`.
  - 경험치(장식, 규칙 영향 없음): 참가 20 + 팀 승리 50 / 중립·연인 승리 100. 레벨 n→n+1 = 60 + 40n.
  - 도전과제(총 승리 수): 1 최초 승리 · 10 좀 치는 놈 · 50 더 마피아 · 100 티-원. 새로 따면 결과 화면 위에서 카드가 차례로 내려온다(+XP·레벨 줄). 딴 것만 [장착]/[해제] → 대기실 플레이어 목록(`roomState.players[].title`, **LOBBY에서만 보냄** — 게임 중엔 없음)과 첫 화면 프로필에 « 칭호 »로 연하게.
- **첫 화면**: 로그인 전 = 작은 로그인 버튼 + "로그인하면 전적이 기록돼요 (선택)". 로그인 후 = 위에 [통계] 버튼, 아래 `Lv.N 이름 « 칭호 » 로그아웃`. 통계 창 = 레벨·XP 막대, 총 플레이·총 승리·승률·마피아/시민/사이코패스/아옵/연인 승리, 도전과제 목록(진행 n/목표).

### 10단계 — 오프닝 · 로딩 · 메뉴 · 대기실 · 맵 생활 소품
- **오프닝** (`client/js/intro.js`): 탭(sessionStorage `mafia11.intro`)당 처음 한 번. 1600×900 가상 무대 캔버스 — 선체가 미끄러져 들어오고 → 불 켜진 창으로 확대(승무원 5명) → 불이 한 번 깜빡이고 꺼짐 → 가운데 한 명만 빨간 윤곽의 어두운 실루엣 → 축소 + 로고 글자가 하나씩 올라옴 → "아무 키나 누르세요". 아무 키·터치로 끝(`introDone` Promise). reduced-motion이면 마지막 정지 화면(소리 없음). (10.6) 소리가 아직 안 열렸으면 별만 있는 화면에 "화면을 눌러 시작" 게이트 → 그 click·키에서 `unlockAudio()`로 소리를 연 뒤 장면과 오프닝 소리(`sound.js playIntroScore` — 우주 울림·선체 쉭·확대 상승음·불 깜빡 지직·전원 꺼짐·붉은 윤곽 저음 한 방·로고 글자마다 철판 쿵(`logoLandMs`)·표시등 삐)를 같은 순간에 시작. 소리는 오디오 시계로 한 번에 예약하고 전용 버스를 거쳐 건너뛰면 0.15초 만에 끈다. 설정 "오프닝 다시 보기".
- **로딩** (`client/js/loading.js`): 첫 `welcome` 전까지 띠 대신 전체 화면 — 복도를 걷는 승무원(+유령 동행)·팁 8개(5.2초)·상태 문구(깨우는 중이면 경과 초)·10초 뒤 [다시 시도]·20초 뒤 [연결 진단]. 저사양·reduced-motion이면 정지.
- **첫 화면**: 별 배경에 행성 호·지나가는 우주선·떠다니는 승무원(`stars.js` title 모드, 가운데 띠 안에서만). 메뉴 타일 4개(게임 방법·직업 도감(수)·설정 시트(음량·음악·저사양·오프닝 다시 보기)·새 소식) + 서버 상태 점(rtt). 닉네임 옆 캐릭터 미리보기(색 넘기기, localStorage `mafia11.color` → 대기실에서 비어 있으면 자동 선택) + 주사위(무작위 닉네임).
- **대기실**: 방 코드 글자 칸, 승무원 카드(통통 튀는 캐릭터·"나"·준비 표시)·빈 자리(점선, 최대 인원까지), 준비 막대(칸), 큰 내 캐릭터 + 색 이름, 시작 버튼 맥동(테두리 색만). 낮은 화면(≤520px)은 가로 카드로.
- **카운트다운·직업 공개**: 원형 남은 초 + 모두의 실루엣 + "승무원 N명 중 마피아 M명", 공개 카드 왼쪽에 팀 색 윤곽 큰 캐릭터 + 발판.
- **맵 생활 소품**(표시 전용, 청크 캐시): `deco.wall`에 `clock|poster|extinguisher|board|switch|calendar|coffee|chart|tools|intercom|firstaid|suits|clipboard|vending` 추가, `deco.items: [[kind, x, y, w?, h?], ...]`(방 기준 타일) — 바닥 소품(rug·cables·chair/seat·stool·ivstand·bin·cone·bucket·helmet·boots·cart·pallet·spill·mat·books·hose·tape·scale 등). 미션 지점·오브젝트·벤트·고체 소품·문 위에는 자동으로 안 놓는다(`placeFloorItems`). 평평한 것(rug·tape·mat·spill·cables)은 소품 아래도 됨. 테이블 위 잡동사니, 콘솔 화면 글줄, 침대 베개·담요 등 소품도 다듬음. 방 이름은 소품 위에 그린다. 시야: 위쪽 벽면은 맞은 타일 안에서만 살짝 보이게(`fog.js`, 벽 소품이 보이도록).
- 토큰 `--map-paper`·`--map-ink`.

### 10.8 — 아이디·비밀번호 로그인 · Postgres 저장
- **왜**: Render 무료 디스크는 재배포 때 지워져 `accounts.json` 전적이 사라진다 → 외부 무료 Postgres(`DATABASE_URL`)에 저장. 구글 없이도 쓰도록 자체 아이디·비밀번호.
- **저장 백엔드**(`server/accounts.js`): `fileBackend(file)`(동기 `loadSync`, 전체 스냅샷 쓰기) / `pgBackend(pool)`(표 `mafia11_accounts(id text pk, data jsonb, updated_at)` 자동 생성, 바뀐 계정만 `unnest` 한 문장 upsert). `AccountStore({file|backend})` — `ready` Promise, `save(a)` = 바뀐 id 표시 → 1초 뒤 `flush()`(Postgres는 이전 쓰기 뒤에 이어 붙임, 실패하면 id를 되돌리고 5초 뒤 재시도), `close()`(종료 신호 때 기다림). **처음 읽기에 실패하면 `available=false`** — 계정 경로 503, `/api/config.passwordLogin=false`(로그인 칸 숨김), 쓰지 않음(빈 저장소로 덮어쓰기 방지), 30초마다 다시 읽어 성공하면 켜짐. 게임은 그대로. `index.js`: `DATABASE_URL`이 있으면 `pg` 동적 import, 기본 SSL 인증서 검증(localhost 제외, 주소에 `sslmode=`가 있으면 그것을 따름), 풀 3개.
- **아이디·비밀번호**: 로그인 키 `pw:<소문자 아이디>`, 계정 필드 `username`·`pw{alg:'scrypt',N,r,p,s,h}`. 아이디 NFC 후 `^[\p{L}\p{N}_]{2,12}$`, 대소문자 무시 중복 불가, 표시 이름 = 아이디(게임 닉네임과 별개). 비밀번호 6~64자·아이디와 다르게. 해시는 비동기 `crypto.scrypt`(N 16384, 소금 16바이트) + `timingSafeEqual`, 없는 아이디도 더미 해시로 같은 시간. 실패 문구는 하나("아이디 또는 비밀번호가 맞지 않아요"). 같은 아이디 10분 안에 5번 틀리면 10분 잠금(429 `retrySec`). 가입 IP당 시간당 10번. 해시 await 뒤 중복을 다시 본다(동시 가입).
- **경로**: `POST /api/auth/register{username,password}` → 200 `{token,me}` · 400 `{error:'username'|'password', reason}` · 409 taken. `POST /api/auth/password{username,password}` → 401 invalid · 429 locked. `POST /api/me/password{old,new}`(Bearer) → 바꾼 기기만 남기고 다른 토큰 전부 무효. `POST /api/admin/reset-password{username}` + 헤더 `x-admin-token`(env `ADMIN_TOKEN` 16자 이상일 때만 경로가 생김) → `{tempPassword}`, 모든 기기 로그아웃. `publicMe`에 `hasPassword`(해시는 절대 안 보냄).
- **클라**(`account.js`, `#login-overlay`): 첫 화면 [로그인](`cfg.passwordLogin`) → 창(로그인/가입 탭 `.seg`, 아이디·비밀번호·확인, 가입 안내 "비밀번호를 잊으면 찾을 수 없어요…", `field-error`), Enter 제출, Esc·바깥 누르면 닫힘. 통계 창 아래 [비밀번호 바꾸기](`hasPassword`일 때만) → 같은 창의 바꾸기 모드. 오류 코드 → 한국어 문구(`errorText`).
- **검사**: `test/accountsPassword.test.js`(규칙·가입/로그인·잠금·변경·관리자·파일·가짜 pg 풀·DB 장애·HTTP), cheat-test 계정 3항목(비번 대입 잠금·가입 폭주·이상한 본문), 실제 Postgres 16으로 가입 → 종료 → 재시작 → 로그인·토큰 유지 확인.

### 10.9 — 화면 확대 · 1회용 능력 · 효과음 · 패치 내역
- **카메라·시야**: `WORLD.VIEW_HEIGHT_TILES` 18 → 13(더 가까이). 시야 기본값도 같은 비율로 `visionCrew` 8 → 6, `visionMafia` 10 → 7, 최대 15 → 11.
- **1회용 능력**(`uses`가 있는 능력 — 자경단 처단·역병의사 킬 등): 마지막 횟수를 쓰면 `useAbility`가 그 능력의 쿨타임을 지운다(`delete player.cooldowns[id]`) → 클라는 `self.uses[id] === 0`이면 쿨타임 게이지 없이 `.is-spent`(흐림·비활성).
- **능력 속성 `sound`**(`/^[a-zA-Z]{1,24}$/`, `serializeRole`로 공개): 쓴 사람 클라에서만 `sfx(a.sound || 'ability')`. 군기 = `disciplineWhistle`("휘이익" — 1.7→3.15kHz로 치솟은 뒤 28Hz 떨림으로 0.7초 끌다 위로 꺾임, `whistle()`, 군기반장에게만), 감염 = `infect`.
- **총소리** `gunshot` = "탁-탕!": 맨 앞 `crack()`(3kHz 대역 노이즈를 14ms 꽉 유지 후 70ms 감쇠 + 짧은 삼각파 몸통, 포화 없이 또렷) → 32ms 뒤 `gunBoom()`(로우패스 폭발 + 저음 펀치 두 겹 + 실내 울림 꼬리 1.6초를 `withDrive` tanh 포화에 모아 크고 둔탁하게).
- **체험 결과 화면**: GAME_OVER에서 [로비로 가기](`#btn-victory-lobby`, 체험 방일 때만) = `leaveRoom` → 첫 화면.
- **새 소식 = 패치 내역**(`title.js NEWS = [{ver, items}]`): 버전 줄을 누르면 단답 목록이 아래로 펼쳐짐(grid-rows 200ms, reduced-motion이면 즉시), 최신만 처음에 열림. **새 버전을 배포할 때마다 맨 위에 한 줄 추가**하고, 항목은 "~ 추가." "~ 수정." 같은 단답으로 쓴다.

### 10.10 — 위기 중 긴급 버튼 잠금 · 산소 경보음 · 속도·시야 · 패치 내역 창
- **긴급 버튼 잠금**: 위기(정전·산소)가 진행 중이면 긴급 버튼 불가(`crisisBlocksEmergency` = 위기 있음, 문 닫기는 해당 없음, 시체 신고는 가능). 클라는 HUD 칩 "긴급 회의 잠김"(`.is-locked`, `--alarm`) — "가능"을 띄우지 않음, 버튼 앞 안내 "긴급 회의 · 사보타주 중", 버튼 위에 유리 상자(`sabotageUi.drawEmergencyGlass`, 매 프레임, 3/4 시점 윗면·정면·뒷모서리·반사광).
- **산소 경보음**: 제한 시간 위기 중 2초마다 `crisisSiren`("빰 빰" — 220Hz 톱니 + 110Hz 사각·사인, 0.27초 두 번, 끝이 살짝 처짐). 첫 경보는 시작 알림 0.7초 뒤. `sabotageUi.updateCrisisHud`가 낸다.
- **속도·시야**: `BASE_SPEED_TILES` 4.2 → 3.7. `visionCrew`/`visionMafia`는 `float`(0.5 단위) 5.5/6.5.
- **패치 내역 창**: 새 소식은 열 때 설정 창 내용으로 높이를 재서 고정(`openSheet(..., {heightOf})`, `offsetHeight`라 강제 회전과 무관) → 안쪽 목록만 스크롤. 줄 높이 38px. 작은 패치는 묶어서 한 버전으로, **표시 버전은 빈 번호 없이 이어서** 붙인다(문서의 단계 번호와 다름). 11.1에서 패치 내역을 다시 묶어 줄였다(사용자 요청 — 크리스마스 관련은 한 줄): 10.1 = 로고·3/4 시점 · 10.2 = 문서 10.2~10.7 · 10.3 = 10.8~10.9 · 10.4 = 10.10~10.12 · 10.5 = 10.13~10.15 · 10.6 = 10.16~10.18 · 10.7 = 10.19~10.22(폭탄마·사원) · 10.8 = 10.22 손질~10.23 · 10.9 = 10.24~10.27 · 10.10 = 10.28~10.31(폭탄 15초 + 겨울 장식) · **11 = 10.32**(관전) · **11.1 = 10.33** · **11.2 = 10.34**(10.33 그림 되돌림) · **11.3 = 10.35**(맵 디테일) · **11.4 = 10.36**(대각선·곡선 벽) · **11.5 = 10.37**(소품 모양·직업 무작위) · **11.6 = 10.38**(사이코소시오패스) · **11.7 = 10.39**(사이코패스 2명 설정). 문서 각 절 제목의 "(표시 x)"는 묶기 전 옛 번호다. 다음 배포는 표시 11.8부터.

### 10.11 — 새 맵: 외계 온실 · 사막 기지 (표시 버전 10.8)
- **맵 고르기**: 방 설정 `map`(enum `ship`|`greenhouse`|`desert`, 대기실 설정 "진행" 탭 첫 줄). 체험 모드는 첫 화면 "혼자 체험하기" 옆 맵 칩(`createPractice{map}`, localStorage `mafia11.practiceMap`). 맵마다 장소·미션·위기(사보타주)·`minOutdoor`가 `shared/theme*.js`·`SABOTAGE.CRISES[*].mapId`로 갈린다. 장소·미션 id는 맵 사이에서도 겹치지 않는다(`gh_`·`ds_`).
- **외계 온실**(108×70, 방 14): 가운데 유리 돔(분수 위 긴급 테이블)에서 흙길·디딤돌로 갈라진다. 벽 = 유리벽(틀·반사·너머 잎 그림자), 방 사이 = 화단 덤불, 바깥 = 외계 밤 땅(보라 포자·검은 덤불·운석 구덩이). 바닥 deck·moss·soil·stone, 균류 동굴은 `deco.dark`.
- **사막 기지**(124×78, 방 13): 왼쪽 위 = 흙벽돌 기지(hull 안), 오른쪽·아래 = 모래밭(hull 밖, `outdoorOutsideHull`) — 바깥 장소 6곳. 바깥으로는 산소 장비실 에어록으로만 나간다(10.13). 바깥 바닥은 모래(잔물결), 바위 = 절벽(지층·발치 모래), 길은 바퀴 자국 + 주황 말뚝, 바깥 장소 경계는 말뚝 + 밧줄, 맵 밖은 모래 언덕.
- **산소통**: (10.13에서 바뀜 — 아래 "10.13") 에어록으로 나갈 때 100초가 채워지고, 다 쓰면 질식해 죽는다. 유령·배 속·벤트는 해당 없음. 스냅샷 `self.air/outdoor/speedMul` → HUD "산소통" 게이지(바깥이거나 덜 찼을 때만, 12초 아래 빨강 + 3초마다 `airLow` 삑), 방 이름 칸 "바깥 모래밭". 미션 배정은 사람마다 바깥 미션을 최소 `minOutdoor`(2)개(`pickMissions`).
- **위기(맵마다 2개)**: 시야형 1 + 고유 1. 온실 = 조명 차단(`gh_lights`, 시야, 수리 switches 8) · 포자 폭발(`gh_spores`, 제한 시간 + 모두 이동 × 0.7, 수리 pipes — 화면에 떠도는 포자). 사막 = 기지 정전(`ds_blackout`, `zone:'indoor'` 기지 안만 시야 축소, 수리 fuses) · 모래폭풍(`ds_storm`, 제한 시간 + `zone:'outdoor'` 바깥만 시야 × 0.45, 수리 crank — 바깥에 있을 때 날리는 모래 줄). 위기 속성 `zone`·`visionMul`·`slow`·`alarm`, 다른 맵 위기 요청은 거부.
- **미니게임 12종**(서버 `server/missions/types/`, 클라 `minigames/`, 봇 `tools/minigameSolve.js`): 온실 water(물 주기·빼기 밸브로 수분 띠 맞추기) · prune(시든 잎만 자르기) · bloom(꽃 피는 순서 기억) · seeds(같은 모양 서랍으로) · nutrient(세 양액 섞어 견본 색) · pipes(배관 돌려 물길 잇기), 사막 solar(패널을 해 쪽으로) · signal(주파수·진폭 다이얼로 파형 겹치기) · rover(바위 피해 경로 그리기) · balance(광석 나눠 저울 수평) · fuses(같은 숫자 퓨즈로 교체, 벽) · crank(손잡이 돌리기). 맵마다 우주선 유형과 겹치는 것은 3개 이하(온실 hold·wires, 사막 hold). 캔버스 미니게임은 `minigames/stage.js`(가상 좌표·`toLocalPoint`·rAF·`--mg-ratio`), 색은 `--mg-*` 토큰.
- **그림**(`render/mapLooks.js`, 표시 전용·청크 캐시): `html[data-map]`이 `--map-*` 토큰을 통째로 바꾸고(`palette.setMapLook`, 렌더러는 색 객체가 바뀌면 청크 캐시를 비움), 바깥(void)·벽 윗면·벽 정면·바깥 바닥·복도 표시·고유 소품 32종(온실 tree·flowerbed·seedtray·mushroom·flytrap·drawers·channel·labbench·fan·compost·reeds·pond·log·growlamp·drone·cart / 사막 bunk·watertank·generator·radio·rover·well·pumpjack·solarpanel·radar·wreck·wing·ruin·tent·orepile·minecart·drill)·벽 장식(vine·hive·drawers·rootwall)·바닥 소품 16종·미션 지점 12종을 그린다. 서버 직렬화 맵에 `inHull`(선체 안 칸) 문자열 추가. 타일 바탕은 1px 겹쳐 칠해 확대 시 격자 틈이 없다.
- **방 잡음**: 온실 물방울·외계 새·공조 울림, 사막 발전기·정수, 바깥은 바람(`outside`).

### 10.12 — 맵 아이덴티티 · 맵 이름 로고 · 시작 연출 (표시 10.9)
- **구조**: 방 속성 `shape: 'round'`(buildMap `outsideRound` — 초타원 지수 2.3)면 둥근 방. 온실 14곳 전부 둥근 돔 + 굽은 흙길(복도를 둘로 꺾음), 사막 실내 6곳은 `cut: 0` 각진 흙벽돌(관제 센터만 cut 3). 직렬화 맵 `rooms[].shape`, 클라 `mapRender.roomPath`(외곽선·미니맵 공용). 허브 바닥은 맵마다(온실 꽃잎 디딤돌 + 분수, 사막 8방위 나침반, 우주선 동심원).
- **맵 이름 로고**(`render/mapTitles.js`, 글꼴 없이 도형): 우주선 **SPACE**(각진 철판·궤도 고리·위성·항법등), 온실 **ALGAMOTO**(10.17 — 유리 글자, 그 전엔 SOUL → TIMES), 사막 **SOULS**(10.19 — 그 전엔 노란 수정 MINDS, 글자만 바꿈), 사원 **MINDS**(10.19). `drawMapTitle(g, id, cx, cy, capH, {reveal, t})` · `mountMapTitle(canvas)`(대기실). 색 `--ttl-space-*`/`--ttl-soul-*`/`--ttl-minds-*`.
- **대기실**: 오른쪽 위 "맵" 칸에 로고 + 한국어 이름, 배경(`stars.js` room 모드 → `render/mapScenes.js drawMapScene`)이 맵 장면으로 0.7초 교차 페이드 — 우주선(별·행성·가끔 지나가는 배) / 온실(달 두 개·유리 돔·흔들리는 외계 식물·포자) / 사막(띠 태양·모래 언덕 셋·레이더 도는 기지·모래 바람). 설정에서 맵을 바꾸면 `mapShip/mapGreenhouse/mapDesert` 소리. 색 `--scene-*`.
- **시작 연출**(`client/js/mapIntro.js`, `#map-intro` 캔버스): ROLE_REVEAL = 카운트다운 + 직업 공개(`ROLE_REVEAL_SHOW_MS` 3400) + **`MAP_INTRO_MS` 3800**(서버 타이머·`phaseChange.introMs`). 직업 공개가 끝나면 맵 장면(우주선 워프 → 배 도착 / 씨앗 → 새싹 → 꽃 / 해 뜨는 사막) 위에 로고 글자가 하나씩, 그다음 한국어 이름 → PLAYING에서 0.7초 페이드아웃. 소리 `introShip/introGreenhouse/introDesert`(글자 시각 `letters`에 맞춤). reduced-motion이면 정지 화면. 체험 직업 바꾸기·봇 리셋에는 없음.
- **인게임 움직이는 요소**(`render/mapFx.js drawMapFx`, 매 프레임·화면 안만, 시체·플레이어 아래 → 안개가 덮음): 우주선 원자로 맥동·엔진 불빛·콘솔 표시등 / 온실 분수·연못 물결·팬 회전·반딧불 포자 / 사막 발전기 연기·레이더 고리·태양광 반짝임·펌프잭·모래 바람 줄·모래 회오리. 저사양은 입자 줄임, reduced-motion은 정지. 깜빡임 1Hz 이하.

### 10.13 — 사막 에어록 · 질식 · 맵별 배경 음악 · 시작 효과음 (표시 10.11)
- **에어록**(레이아웃 `airlocks: [{id, room, station, hatch, outside, outHatch}]`): 사막의 바깥 통로(정문·차고문)를 없애고, 새 방 **산소 장비실**(`ds_suit`, 미션 `ds_suit_charge` hold)의 해치로만 나간다. buildMap이 해치 소품(`hatch`/`hatchOut`, 고체)·`airlocks[]`·오브젝트 `airlock:<id>:out|in`(`airlockMissionId`)을 만든다. validateMap은 도달성·폭 3 검사·거리 통계에서 해치를 건너는 다리로 본다.
- **나가기**: 장비실 지점에서 E → 미니게임 `tank`(산소통 홈을 소켓 돌기에 맞춰 돌림(탭·◀▶·방향키) → 끌어서 끼움(틀리면 걸림) → 밸브) → 성공하면 자동 통과 연출(`beginTransit`, 1.7초: 해치로 걸어가 → 0.85초에 반대편 → 걸어 나옴, 그동안 입력 무시·해치 안에선 남에게 안 보임) + 산소통 `AIR.TANK_MS` 100초. **들어오기**: 나왔던 바깥 해치 앞에서 E → hold 2.5초(`AIR.ENTER`) → 통과 연출 → 산소 해제. 미션 세션을 그대로 쓰고(`missionId` 접두사 `airlock:`), 배정 미션·진행도와 무관. MINIGAME_TYPES `tank.airlock: true`(미션 사용 검사 제외).
- **질식**: 바깥에서 산소가 0이 되면(들어가는 미니게임 중이어도) 3초(`SUFFOCATE_MS`) 동안 속도가 0.15배까지 줄고 시야가 좁아지며 화면이 웅웅(붉은 비네팅·흔들림·줌, reduced-motion이면 흔들림 없음) → 시체 없이 사망(cause `suffocate`) + 그 자리에 **모래 더미**(`game.sandPiles`, 장식, 신고 불가, 시야 필터). 통과 중·벤트 안에선 줄지 않는다. 유령·배 속·봇은 해당 없음. 스냅샷 `self.air/suffocate/transit`, `sandPiles[{id,x,y,age}]`, `hatchFx[{id,side,age}]`. HUD 산소통 게이지(20초 아래 빨강, 10초 아래 1초마다 삑), 사망 문구 "산소가 바닥났어요".
- **소리**: `hatch`·`airlock`·`tankTurn/Jam/Seat`·`valve`·`suffocate`·`sandPour`. 시작 연출 `introShip/Greenhouse/Desert`를 팀파니·금관 화음·라이저·잔향(`withVerb`·`brass`·`timpani`·`riser`)으로 다시 써서 맵 이름이 뜨는 순간(`name`)에 터지게.
- **맵별 배경 음악**(`music.js SONGS`, `setMusic({…, track})` = 방 설정 `map`): 우주선 = 기존 곡(A단조 96 BPM), 온실 = D 리디안 80 BPM(삼각파 패드·나무 튕김·물방울·셰이커), 사막 = E 프리지안 도미넌트 100 BPM(드론·프레임 드럼·튕기는 선율). 곡이 바뀌면 처음부터.
- 봇: 바깥 미션이면 에어록으로 나가고, 산소가 30초 아래거나 목표가 안이면 들어온다.
- **처음 하는 사람 안내(표시 10.12)**: `tank`는 캔버스 위에 단계 칩(1 돌려서 맞추기 → 2 소켓에 끼우기 → 3 밸브 열기, 지금 단계 앰버·끝난 단계 초록)과 지금 할 일 한 줄을 쓴다(폰 낮은 화면은 아래 안내 문단이 숨겨지므로 캔버스 안에). 산소통 위에 돌기가 들어갈 자리를 점선으로 보여 주고, 맞으면 초록 + 소켓까지 흐르는 점선 화살표, 맞은 상태에서 산소통을 누르기만 해도(Space) 쏙 들어간다. 밸브를 너무 일찍 열면 게이지를 늘려 최소 시간(`MIN_MS.tank`)을 넘긴다. 이름 `AIR.EXIT` = "밖으로 나가기"(설명에 ①②③), `AIR.ENTER` = "안으로 들어가기". 게임 화면: 사막 시작 1.5초 뒤 "바깥은 산소 장비실로 나가요" 알림, 바깥 미션이 남았으면 미션 목록 맨 위 안내 줄 + 바깥 미션 방 이름에 "· 바깥" + 지도 마커(전체 지도에 "출구"/"입구"), 바깥에선 "돌아올 땐 나온 해치 앞에서 E". 에어록 지점 위 "출구"/"입구" 글자(2칸 안이면 숨김). 도움말 시민팀 카드에 한 줄. 지도 제목은 맵 이름(우주선·온실·사막 기지 지도).

### 10.15 — 긴급 회의 판 · 휘슬 · 미션 배정 · 사막 확장 · 맵 무작위 (표시 10.13)
- **긴급 회의 판**(`client/js/emergencyPanel.js`, `#emergency-overlay` — 미션 모달과 같은 틀): 긴급 테이블 앞 E → 가운데 판(철판 + 경고 줄무늬 + 큰 빨간 버튼)이 뜨고, 판의 버튼을 누르거나 Space/Enter여야 `emergency`를 보낸다. 공용 쿨타임·위기(`crisisBlocksEmergency`) 중에도 판은 열리지만 버튼 위에 **유리 돔**이 씌워져 눌리지 않는다(두드리면 `glassTap` + 흔들림, 남은 초/"잠김" 띠). 쿨타임이 끝나면 돔이 위로 걷힌다(0.42초). 판정은 서버 그대로, 거부되면 `onEmergencyDenied`로 다시 누를 수 있게. 소리 `bigPress`·`glassTap`. 판이 열려 있으면 이동 정지(`uiBusy`).
- **휘슬블로어**: `whistleOnVote`가 무작위 대신 **신고한 사람**(`meeting.callerId`, 진영 무관 — 마피아가 신고해도, 거위 강제 신고면 킬러에게도)에게 보낸다.
- **미션 배정**(`pickMissions`): 기본 `missionsPerPlayer` 2(2~6). 그중 정확히 `floor(n/2)`개가 연계 미션(단계 2개 이상, 풀이 모자라면 가능한 만큼), 나머지는 단일. 바깥 미션 최소 수는 `min(minOutdoor, max(1, floor(n/2)))`.
- **양액 섞기** 허용 오차 완화(기본 8→11, 실험실 11, 생장등 10).
- **사막 확장**: 바깥은 오른쪽 띠(x 85~)로 줄이고 기지를 넓힘 — 새 방 보급 창고(`ds_store`, crank)·광물 분석실(`ds_lab`, signal)·**하부 산소 장비실**(`ds_suit2`, 미션 `ds_suit2_valve` crank, 에어록 `ds_lock2`). 산소 장비실은 "상부 산소 장비실". 아래 통로(`lower-hall`)가 차고에서 하부 장비실까지 쭉 이어진다. 들어올 땐 **어느 바깥 해치로나**(서버는 원래 해치를 따지지 않는다). 지도 마커·봇은 가까운 해치. 장소 17·미션 20.
- **로고 ALGAMOTO**(10.15엔 사막 — 10.17에서 온실로 옮김): 슬래브 세리프 사암 글자(옅은 지층 2줄, 금 없음) · O 두 개 속 수정 결정 · 왼쪽 모래의 수정 기둥 · 오른쪽 사와로 선인장(꼭대기 꽃) · 발치 풀 포기. 솟아오른 뒤 살짝 내려앉고(ease-out back), 다 서면 선인장이 자라고 4.5초마다 빛 한 줄기가 글자를 비스듬히 지나간다. 색 `--ttl-alg-*`. 사막 장면 앞 언덕에 선인장 실루엣·천천히 반짝이는 수정.
- **체험 맵 목록**: [혼자 체험하기]를 누르면 아래로 맵 목록(맵 이름 로고 + 한국어 이름)이 펼쳐지고, 고르면 바로 시작(`#practice-list`, 마지막으로 한 맵 표시). 바깥·Esc = 닫기.
- **맵 무작위**: 설정 `map`에 `random`. 시작할 때 `pickRandomMap(room.mapHistory)`가 실제 맵을 골라 설정에 넣고(모두에게 `settings`), 대기실로 돌아오면 `random`으로 되돌린다. 최근에 한 맵일수록 덜 나온다(직전 0.12 · 그 전 0.4 · 그 전 0.75 — 화면 설명에는 쓰지 않음). 대기실은 무작위일 때 맵 로고·장면이 2.6초마다 차례로 바뀐다.
- 미션 목록 위 바깥 안내 줄·"· 바깥" 꼬리 삭제(시작 알림·지도 마커·지점 글자는 유지).

### 10.16 — 새 맵: 협곡 기지 파워팔레즈 (표시 10.14)
- **맵**(`server/map/canyonLayout.js`, 150×90, 방 17, `shared/themeCanyon.js` 장소 17·미션 23, id `cn_`): 보랏빛 외계 협곡 탐사 기지. 가운데를 위에서 아래로 **협곡**(타일 코드 `5` = `TILE_CODE.CHASM`: 고체지만 불투명하지 않음 — 못 건너도 건너편이 보인다)이 가르고, 협곡 한가운데 **메사**(허브 `cn_hub`, 긴급 테이블)가 떠 있다. 방·미션은 서쪽·동쪽 절벽에 고르게. 양쪽은 맨 위 바위 띠를 뚫은 **터널**(행 8 복도)로 걸어서도 오간다. 메사는 케이블 말고도 **남쪽 아랫길**(10.20, 10.21에서 다시 그림 — 일자·대칭이 아니게: 서쪽 `tunnel-low-w` → `tunnel-dip`으로 꺾여 내려가 협곡 바닥 둑길 `tunnel-floor`(행 78~80) → 동쪽 `tunnel-rise`로 올라가 `tunnel-low-e`(행 66~68)로 정제 플랜트, 메사는 `tunnel-mesa` x 71~73에서 남쪽으로 내려와 `tunnel-mesa-jog`로 옆으로 틀었다가 `tunnel-mesa-down` x 75~77로 둑길까지)로 걸어서 간다 — 지진으로 케이블이 멈춰도 관제소에 갈 수 있게.
- **케이블카**(`server/systems/cable.js`, 레이아웃 `cables: [{id, a, b}]` → 직렬화 `map.cables[{id, a:{x,y}, b:{x,y}}]` — 배열이 아니라 객체): 서쪽 승강장 ↔ 메사 ↔ 동쪽 승강장 두 줄(`cw`·`ce`). 승강 지점(오브젝트 `cable:<id>:a|b`)에서 E(`missionStart`, 미니게임 없음) → `p.transit{kind:'cable'}`로 올라타(`CABLE.BOARD_MS`) 협곡 위를 건넌다(`cableRideMs`). 타는 동안 이동·능력·신고·미션·벤트 불가, 킬 대상 아님. 남에게는 `others[].cable`로 곤돌라와 함께 보인다. validateMap은 케이블을 다리(`bridges`)로 보고 도달성·이동 시간을 잰다. 클라 `cableUi.js`(늘어진 줄·곤돌라·승강장), 방 이름 칸은 타는 동안 "케이블카", 길은 "통로".
- **위기**: 일식 정전(`cn_eclipse`, 시야형 blackout, 수리 relay — 전력실) · 협곡 지진(`cn_quake`, 제한 시간 + `stopsCables` — 새로 못 탐, 화면이 낮게 흔들림(reduced-motion·저사양 제외), 수리 crystal — 수정 동굴). 아이콘 `bulb`·`quake`.
- **미니게임 6종**(서버·클라·봇 `minigameSolve.js`): drill(시추 — 지층 띠에서 떼기) · stars(별자리 잇기) · crystal(수정 밝기 순서) · plasma(펌프로 탱크 높이 맞추기) · relay(누르면 십자로 바뀌는 중계기 전부 켜기) · specimen(하나만 다른 표본 고르기).
- **그림**(`render/mapLooksCanyon.js`, `html[data-map=canyon]` 토큰): 보라 암반 바닥·지층 벽·협곡 깊이 그라데이션과 안개·수정 소품·고유 소품, `mapFx` 수정 반짝임·협곡 안개·케이블 표시등. 미니맵·전체 지도에 케이블 선.
- **로고 POWER FALAISE**(`mapTitles.js drawFalaise`): 작은 앰버 스텐실 POWER 위, 큰 깎은 바위 글자 FALAISE가 L 뒤에서 협곡으로 갈라지고(FAL은 왼쪽, AISE는 오른쪽에서 밀려옴), 두 철탑 사이 케이블에 곤돌라가 흔들리며, 양끝 수정·협곡 안개. 정적 화면(대기실·체험 목록)은 `reveal() => 9`로 꾸밈까지 다 보인다. 색 `--ttl-pf-*`.
- **장면·연출·소리**: 대기실·시작 장면 `sceneCanyon`(고리 행성·메사 띠·층진 절벽·기지 불빛·케이블 곤돌라·안개·수정 먼지, 시작 연출에서 절벽이 열림, `--scene-cn-*`), 시작 소리 `introCanyon`(바람 휘파람·드론·케이블 울림·메아리·글자 팀파니·POWER 전원음), 대기실 `mapCanyon`, 배경 음악 `FALAISE`(G 도리안 72 BPM, 종 선율 + 메아리·케이블 딸깍·느린 북), 방 잡음 `cn_*` + `canyonWhistle`·`crystalRing`, 도움말 한 줄.
- 봇: 메사·건너편 목표는 가까운 케이블을 타고(`viaCable`), 입력이 서버보다 6개 넘게 앞서면 보내지 않으며(늦은 위치로 방향을 틀어 맴도는 것 방지), 입력을 보내는데 2.5초 제자리면 세션을 닫고 경로를 다시 찾는다.

### 10.18 — 기계공 벤트 스킬 · 미션 승리 % · 사보타주 쿨 (표시 10.16)
- **기계공 벤트**: 직업 속성 `ventCooldown`(초)·`ventMaxSec`(초) — 기계공 15·10, 나머지 0(제한 없음, 마피아 그대로). 시스템은 속성만 본다(직업 ID 분기 없음).
  - 능력 `vent`(Q, 아이콘 vent, 새 대상 종류 `nearbyVent` — `TARGET_TYPES`·클라 `HUD_TARGETS`). 서버 `useAbility`는 벤트 존재만 보고 `use`가 `ventAction(enter)`을 부른다(`cooldownHandled`). E로 들어가도 같은 규칙.
  - `vents.js`: 들어갈 때 `cooldowns.vent`가 남았으면 `cooldown` 거절. 들어간 시각 `ventEnteredAt`(벤트 사이 이동으로 초기화 안 됨). 나올 때(스스로·강제·회의 `exitAllVents`) `startVentCooldown` → `cooldowns.vent = now + ventCooldown`. 틱마다 `enforceVentLimits`: `ventMaxSec`가 지나면 연출과 함께 강제로 나옴.
  - 스냅샷 `self.ventLeft/ventTotal`(본인만). 클라는 벤트 바로 아래에 노랑 바(`--vent-timer`·`--vent-timer-track`)가 줄어든다. 쿨타임 중 E 안내는 "벤트 N초 뒤", Q 버튼은 쿨타임 게이지. 벤트 대상엔 대상 링을 그리지 않는다(`noRing`).
- **미션 승리 조건**(설정 `missionWinPercent`, 진행 탭, 50~100% 10단위, 기본 100): `missionGoal(total, settings)` = 올림(total × %), 최소 1. `winCheck`·`evaluateWin`은 `missionsReached`. 미션 진행 바는 이 목표 기준으로 찬다(가득 = 승리).
- **사보타주**: `sabotageCooldown` 기본 90 → 60. 새 설정 `sabotageInitialCooldown`(첫 사보타주 대기, 0~120초, 기본 30) — 고정값 `SABOTAGE.INITIAL_MS` 삭제.
- **양액 섞기(온실)**: 허용 오차 14(전부), 막대마다 목표 구간을 옅은 초록 띠로 표시(손잡이를 띠 안으로).
- 암흑 시야 버그("가끔 벽 빼고 맵 전체가 어둡게"): 네 맵·저사양·폰 체험 플레이로 재현되지 않아 안개 코드는 건드리지 않음. 정전 사보타주(시민 시야 약 2칸)와 구분 필요 — 재현 조건을 받으면 다시 본다.

### 10.19 — 새 맵: 고대 사원 마인즈 (표시 10.17)
- 사용자 의도: 사막 로고 MINDS → **SOULS**(꾸밈 그대로), MINDS는 새 5번째 맵 **고대 사원**(노랑 테마, 일부는 풀에 덮이고 일부는 첨단 장비). 문 닫기는 적게, 고유 사보타주는 재앙형 위기가 아니라 **돌 굴리기**.
- **맵**(`server/map/templeLayout.js`, 140×90, look `temple`, 허브 `tp_hub` 해의 제단, 방 19(10.21에서 4곳 추가), `shared/themeTemple.js` 장소 19·미션 30, id `tp_`): 문 닫기는 `doorRooms` 2곳(탑·석상실)뿐. 서쪽 방은 바닥 `mossy`(풀·이끼·덩굴 구역), 동쪽은 `techmat`(케이블·서버·투광등 구역) — 클라가 방 바닥으로 구역을 정해 주변 3칸까지 벽·복도도 바꿔 그린다.
- **돌 굴리기**(`server/systems/boulders.js`, 공용 `shared/boulder.js`): 레이아웃 `boulders: [{id, path}]`(북·서·동·남 긴 회랑 4줄, buildMap이 경로가 복도·바닥 위인지 검증 → 직렬화 `map.boulders`). 마피아팀이 지도에서 트랙 시작점 버튼 → `sabotage{kind:'boulder', trackId}` → 경고 `WARN_MS` 1.8초(땅 울림·흙먼지) → 6.5타일/s로 길을 따라 굴러가고 → 끝에서 부서짐. 공용 쿨타임 `COOLDOWN_MS` 40초(위기 쿨타임과 별개, 한 번에 하나). 반경 1.2타일 안에 있던 산 사람(유령·배 속·벤트·통과 중 제외, 진영 무관)은 즉시 사망(cause `boulder`) + 시체 대신 **가루 더미**(`sandPiles kind:'dust'`, 신고 불가). 회의가 열리면 굴러가던 돌은 취소. 스냅샷 모두 `rolling[{id, track, ms}]`, `canSabotage`만 `boulderReadyMs`(-1 = 굴러가는 중). 클라는 같은 시간 함수로 위치를 그린다.
- **net.js 사보타주 종류 버그 수정**: 스키마가 `power|oxygen|doors`만 통과시켜서 10.11부터 온실·사막·협곡 위기(gh_lights·gh_spores·ds_blackout·ds_storm·cn_eclipse·cn_quake)가 실제 클라에선 BAD_MESSAGE로 거부되고 있었다(봇·테스트는 서버 함수를 직접 불러 못 잡음). 이제 `SABOTAGE.CRISES` 키 + doors + boulder. `test/lobby.test.js`에 회귀 테스트.
- **위기**: 횃불 소등(`tp_dark`, 시야형 blackout, 아이콘 bulb).
- **미니게임 6종**(서버·클라·봇): glyphs(문양 순서) · rings(돌 고리 돌려 맞추기) · brush(흙 털어 유물 찾기) · dials(석판 다이얼) · scanner(스캐너로 유물 위치) · tiles(바닥 타일 밟기). 색 `--mg-stone*`·`--mg-gold*`·`--mg-moss`·`--mg-dirt`.
- **그림**(`render/mapLooksTemple.js`, `html[data-map=temple]`): 정글 바깥·사암 블록 벽(문양·균열, 이끼 구역 덩굴, 첨단 구역 배관)·판석 복도·돌 길 홈(`templeTracks`, 시작 문 틈·끝 잔해)·바닥 6종·소품(기둥·화로·우상·천구의·석관·금 더미·홀로 테이블·서버·스캔 침대·투광등 …)·허브 해의 제단. `boulderUi.js`가 돌(문 안에 대기 → 경고 흔들림 → 굴러가는 조각 돌 + 흙먼지 → 부서짐), 거리별 소리(`boulderGate/Roll/Crash`)·화면 흔들림, 미니맵 점선 길·돌 점. 사망 문구 "돌에 깔렸어요" + `crushed`. `mapFx` 화로 불꽃·서버 불빛·천구의·반딧불/먼지.
- **로고 MINDS**(`drawMinds`): 돌 블록 글자가 떨어져 쌓이고(흙먼지) 뒤로 해가 떠오르며, 계단 단상·글자마다 문양·이끼·덩굴, 마지막에 돌 하나가 굴러와 멈춤. 장면 `sceneTemple`(노을·계단 피라미드·횃불·갈라지는 정글·안개·반딧불, `--scene-tp-*`), 시작 소리 `introTemple`, 대기실 `mapTemple`, 음악 `TEMPLE`(A 도리안 88 BPM, 드론·나무 북·마림바·피리), 방 잡음 `tp_*`, 도움말 한 줄.
- 봇: 마피아 봇이 가끔 돌 굴리기를 쓴다.

### 10.21 — 폭탄마 · 직업 조정 · 회의 직업 목록 · 사원 방 추가 · 협곡 아랫길 (표시 10.19)
- **폭탄마**(`bomber`, 마피아팀, `countSetting 'roleBomber'` 0~3, 아이콘 `roleBomber`): 킬 대신 능력 `bomb`(Q, 킬 쿨타임·초기 쿨타임·사거리, `nearbyPlayer`·`notTeammates`, `resetWithKill` — 회의 뒤 킬처럼 쿨타임 재시작). 다른 팀이고 폭탄이 없는 사람에게만 → `game.plantBomb`.
  - `server/systems/bombs.js`, 상수 `BOMB`(shared/constants.js): 폭탄 `{id, bomberId, holderId, revealAt = 단 시각 + 5초, explodeAt = revealAt + 7~10초(randInt), passReadyAt}`. 받은 사람은 5초 뒤에야 알게 되고(`self.bomb`이 그때부터), 받은 뒤 3초(`PASS_DELAY_MS`)부터 2타일 안 가장 가까운 산 사람에게 넘길 수 있다(`bombPass{targetId}` → `game.passBomb`, 진영 무관·폭탄 없는 사람). 넘기면 받은 사람의 알림·넘기기 대기가 다시 시작되고, 퓨즈는 그대로 흐른다.
  - 회의 중엔 멈춘다: PLAYING으로 돌아올 때 `resumeBombs(game, paused, now)` — 멈춘 만큼 미루고 남은 시간이 5초보다 적으면 5초로(`AFTER_MEETING_MIN_MS`).
  - 폭발: `killPlayer(cause:'bomb')`, 시체에 `burnt`·`unreportable` — 신고 불가(`reportBody`·클라 `findNearBody` 건너뜀), 장의사 조사 대상 아님. 폭탄마 `stats.kills`·`onKill`, `checkGameEnd`. 들고 있던 사람이 다른 이유로 죽으면 폭탄은 사라진다. 통과(케이블·에어록) 중엔 끝날 때까지 기다림.
  - 스냅샷: `self.bomb{id, passMs, leftMs?}`(들고 있는 본인, 알림 뒤 · `leftMs`는 3초 이하일 때만) · `others[].bomb`(폭탄마·유령만) · `bodies[].burnt` · `booms[]`(시야/거리 연출).
  - 클라: 받으면 글자 대신 큰 폭탄 그림(`#bomb-pop`, `drawBombArt` — 몸통·반사·쇠 마개·심지·불꽃)이 아래에서 스르륵 떠올라 머물다 위로 사라짐(2.6초, reduced-motion이면 페이드만) + 소리 `bombGot`, 칩 "폭탄 · N초 뒤 넘기기 / G로 넘기기", 마지막 3초 큰 숫자 + `bombTick`, [넘기기] 버튼(G, 대상 링), 머리 위 폭탄 표시(`drawBombTag`, 이름표 위), 탄 시체(`drawBurntBody` 그을음·불씨), 폭발(`drawBoom`·`bombBoom`·가까우면 흔들림), 사망 문구 "폭탄이 터졌어요". 토큰 `--burnt(-hi)`·`--ember`·`--bomb`·`--bomb-fuse`.
- **직업 조정**: 영매사 교령 쿨타임 30 → 15초(시작도 15). 아옵 삼키기 `rangeBonus: 1`. 역병의사 킬에 능력 속성 `unlimitedWhenAlone` — 같은 팀 산 사람이 자기뿐이면 횟수 제한이 풀려 기본 킬 쿨타임으로 계속(`usesLimit`).
- **회의 직업 목록**: 회의 머리 [직업 목록](`#meeting-roles-btn`) → 오른쪽 판(`#meeting-roles`, 팀별 아이콘·이름·설명 — `help.js rolesList`를 같이 씀), 닫기·Esc.
- **사원 방 4곳**: 두루마리 서고(`tp_library`)·성수 연못(`tp_pool`, 이끼)·통신 천막(`tp_signal`, 첨단)·신탁의 방(`tp_oracle`) + 통로 9개로 기존 방들과 고리처럼 이음. 새 연계 미션 `tp_prophecy`(서고 → 신탁)·`tp_holy_water`(연못 → 연구실), 단일 5개.
- **협곡 아랫길**: 곧은 한 줄을 꺾이고 높낮이가 다른 둑길로(위 10.16).

### 10.22 — 직업 설정 간소화 · 방장 넘기기 · 자동 새 버전 · 영매사 10초 (표시 10.21)
- **직업 설정 두 단계**(사용자 의도: 맵·방마다 직업을 하나하나 정하지 않게): 직업 탭 = 기본(`mafiaCount`) · 중립(`rolePsycho`·`roleAop`) · 특수(`loversPairs`) · 세부(`roleDetail`, bool, 기본 **끔**). 끔이면 `assignRoles`가 `randomRoleCounts(settings, slots, rand)`를 쓴다(10.37에서 바뀜 — 일반 직업 없이 특수 직업만, 아래는 옛 규칙): 중립(team neutral + countSetting)은 설정 수대로 `countsAs` 자리에 먼저 넣고, 마피아·시민 자리마다 "그 팀 특수 직업(team === countsAs === 진영, countSetting 있음) + 일반 직업(null = 구성표 filler)" 중 하나를 같은 확률로 뽑는다. 특수 직업은 뽑히면 후보에서 빠져 한 판에 한 번, 일반 직업은 계속 후보. 켜면 예전처럼 `roleCountsFromSettings`(직업마다 인원). 설정 판은 `SETTINGS_GROUPS` 섹션의 `detail: true`(마피아팀·시민팀 직업)를 세부가 켜졌을 때만 보여 주고, 기본 줄에 "지금 N명 기준 · 마피아 M명 · 시민 K명 (직업은 무작위)". 직업 ID 분기 없음(속성만).
- 테스트는 정확한 구성이 필요한 곳에서 `roleDetail: true`(로비 흐름은 시작 전 setSettings). 봇 `--roles`는 세부 켬, `--random-roles`는 세부 켬/끔도 무작위.
- **방장 넘기기**: `transferHost{playerId}`(net.js 스키마, `lobby.transferHost`) — LOBBY · 방장만(NOT_HOST) · 대상이 방에 있고 자기 자신·봇·연결 끊김이 아님(ACTION_DENIED). 시스템 채팅 "A님이 B님에게 방장을 넘겼습니다." 클라는 승무원 카드 오른쪽 위 왕관 버튼(`.host-btn`, 강퇴 버튼 옆 `.player-actions`) + 확인창. 테스트 `lobby.test.js`, cheat-test 권한 항목에 포함.
- **자동 새 버전**(`main.js reloadIfStale`): `welcome.serverVersion`이 처음 값과 다르면 `staleVersion`. 방에 없을 때(첫 화면 · resume 실패 · 방 나감)만 `location.reload()` — 배포 = 서버 재시작이라 방이 사라져 다들 첫 화면으로 오는데, 새로고침 없이 옛 코드가 남아 새 기능(회의 직업 목록 등)이 일부에게만 보였다. 안내 문구는 sessionStorage로 넘겨 새로고침 뒤 보여 준다("새 버전으로 업데이트되면서 방이 닫혔어요. 다시 모여 주세요."). 게임·대기실 중엔 절대 새로고침하지 않는다(띠만).
- 회의 [직업 목록]: 신고·긴급 회의 모두, 방장(PC)·참가자(폰) 모두 보이고 열리는 것을 실제 여러 명 방에서 확인. 안 보였던 원인은 위 옛 코드 문제로 본다.
- 영매사 교령 쿨타임 15 → 10초(시작도 10). 영매사 "버그"는 체험·여러 명 방(킬 후 교령 → 유령 수 정확, 재사용 정상)에서 재현되지 않음 — 증상을 받으면 다시 본다.
- 대기실 폰(844×390): 맵 선택 줄(6개)이 설정 판을 화면 밖으로 밀던 문제 → `.room-side` 열 `minmax(0,1fr)` + 설정 `.seg` 줄바꿈. 낮은 화면 카드의 넘기기·강퇴 버튼은 세로로 쌓음.

### 10.23 — 긴급 회의 횟수 · 쿨타임 조정 (표시 10.22)
- 사용자 요청: 긴급 회의 횟수 기본 3회, 긴급 쿨타임 +10초, 사보타주 쿨타임 −10초.
- 새 설정 `emergencyPerPlayer`(회의 탭 첫 줄, int 0~9, 기본 3, 0 = "무제한"). `meeting.js callEmergency`가 쿨타임보다 먼저 `emergencyLeft(game, p) === 0`이면 `limit`으로 거부, 회의가 열리면 `p.emergencyUsed++`. 시체 신고는 무관.
- 스냅샷 `self.emergencyLeft`(제한이 있을 때만). 클라: HUD 칩에 남은 횟수, 다 쓰면 "긴급 회의 다 씀" + 긴급 판 유리 돔("이번 판 긴급 회의를 다 썼어요"), 거부 토스트.
- `emergencyCooldown` 기본 30 → 40, `sabotageCooldown` 기본 60 → 50.
- **아옵 추방 문구**: 직업 속성 `revealNameOnEject`(아옵만 true) — `revealRoleOnEject`가 켜져 있으면 `meetingResult.ejectedRoleName`을 보내고, 클라는 "마피아가 아니었습니다" 대신 "OO은 아옵이었습니다."(받침에 따라 이었/였).

### 10.24 — 직업 손질·새 직업·회의 중 지도·입퇴장 알림 (표시 10.23)
- **입퇴장 알림**: `lobby.presence(room, p, kind)` — 게임 중(대기실·GAME_OVER·체험·봇 제외) 끊김 `left`·재접속 `back`·방에서 빠짐 `gone`을 다른 사람에게 `presence{name,kind}`. 클라는 상단 가운데 아래 작은 줄(`#presence`, 최대 3줄, 3.5초 뒤 흐려짐).
- **온실 포자 폭발**: 이동 느려짐(`slow`) 삭제 — 제한 시간 위기만 남음.
- **중립 추방**: `publicResult`가 `revealNameOnEject`이거나 team neutral이면 `ejectedRoleName` → "OO은 (직업)이었습니다."
- **회의 중 지도**: 회의 머리 [지도](`#meeting-map-btn`) → 전체 지도(`#map-overlay.in-meeting`, 회의 위). 회의 중엔 미션 마커·사보타주 버튼 없이 맵과 내 위치만. Esc로 닫힘.
- **화살표 포인터**(`server/systems/pointers.js`, 클라 `render/pointerArrows.js`): 플레이어 `pointers{key: {kind:'body'|'player'|'points', …}}` → 스냅샷 `self.pointers[{k,kind,x,y}]`(살아 있을 때만). 내 주변 1.55타일 고리에 화살촉(시체 `--warn`·유령 회색·사람 `--accent`), 1.1타일 안이면 숨김. 사람 포인터 대상이 죽으면 그 시체를 가리킨다. `setWaiting`은 쿨타임 대신 "대기"(`self.waiting`, 버튼 흐림 · `useAbility` 거부 `waiting`) — 끝날 때 `onEndCooldown`만큼 쿨타임 시작.
- **장의사**: 능력 `track`(F, 아이콘 arrowFar) — 조사 안 한·신고 가능한 시체 중 가장 먼 것에 화살표, 그 시체를 조사(`autopsy` → `endPointersToBody`)하거나 시체가 사라지면 끝나고 30초 쿨타임. 시체가 없으면 "시체가 없어요"(쿨타임 없음).
- **정치인**: `voteWeight: 2`(추방 면역 그대로).
- **폭탄마**: 폭탄 능력 `cooldownScale: 2`, `BOMB.COUNTDOWN_MS` 5000(마지막 5초 숫자), 넘기면 `explodeAt = max(explodeAt, now + PASS_MIN_LEFT_MS 5초)`.
- **휘슬블로어**: 속성 `whistleToMarked`(`whistleOnReport` 대체). 능력 `whistle`(F, 2.5타일, 15초) → `player.whistleTo`(마지막 한 명). 휘슬블로어가 죽은 뒤 첫 투표 시작 때(`whistleOnVote`) 그 사람이 살아 있으면 `whistle{killerId: victim.killedBy}`. `killedBy`는 킬·폭탄·삼키기·저격에서 서버만 기록.
- **보안관**(자경단 → 이름 변경, id `vigilante` 그대로): 사격(Q, 킬 쿨타임·무제한). 쏜 대상이 시민팀이면 본인도 죽음(cause `misfire`, 시체 생김). 연인 연쇄 사망은 해당 없음(대상이 시민일 때만).
- **영매사**: 교령 때 유령 위치에 3초 화살표(`points`).
- **저격수**(`sniper`, 마피아, `roleSniper`): 기본 킬 + 능력 `snipe`(S, 투표 중만, `uses: 2`, 능력 속성 `guessRoles`) — 회의 하단 [저격 ●●] → 마피아 아닌 카드 고르기 → 이번 판 마피아 아닌 직업 목록(`meetingStart.guessRoles` = `game.guessableRoles()`)에서 고르기 → `useAbility{id, targetId, guess}`. 맞으면 대상이 시체 없이 사망(cause `snipe`), 틀리면 저격수 사망(cause `snipeFail`). 둘 다 전원에게 `snipe{ok, deadId}` → 카드에 깨진 유리 자국 + 총소리 + 채팅 줄("OO님이 저격당했습니다." / "저격수가 저격에 실패했습니다..."). 그 뒤 `checkAllVoted`.
- **탐정**(`detective`, 시민): 조사(Q, 20초, 2.5타일) → 그 라운드에 사람을 죽였는지(`roundKills`, 회의 뒤 PLAYING에서 0). 훅 `onVoteResolved`: 본인 표가 마피아팀이면 "추리에 성공했습니다" 알림.
- **스토커**(`stalker`, 시민): 추적(Q, 5초, 2.5타일) → 마지막 대상 하나에 계속 화살표(죽으면 시체로).
- **쿨타임 0 회의 능력 버그**: `useAbility` 기본 쿨타임을 `cdMs > 0`일 때만, 회의 중이면 멈춘 시각 기준으로.
- 테스트 `test/roles5.test.js`.

### 10.25 — 화살표 위치·색 · 휘슬 표시 (표시 10.24)
- **화살표 버그**: `drawPointers`가 CSS 픽셀(`worldToScreen`)로 계산해 놓고 단위 변환(`setTransform(1,…)` = 기기 픽셀) 위에 그려서, 화면 배율 2(폰)에선 절반 크기로 엉뚱한 곳에 떴다. 이제 **월드 좌표**로 `applyCamera` 상태에서 그린다(내 캐릭터 그린 직후). 크기: 몸통 중심에서 0.95타일, 길이 0.62타일, 외곽선 `--ptr-edge`. 확인은 꼭 `deviceScaleFactor: 2`로.
- **색**: 포인터 키별 토큰 `--ptr-track`(장의사 주황) · `--ptr-seance`(영매사 하늘) · `--ptr-stalk`(스토커 보라), 모르는 키는 `--accent`.
- **휘슬**: 글자 알림 삭제. 능력 `sound: 'whistlePeep'`(짧은 "삐익" — 3.1kHz·40Hz 떨림). 스냅샷 `self.whistleTo`(살아 있는 본인만) → 그 사람 발밑에 파란 원(`--whistle-mark`, 0.8Hz로 천천히 숨쉼, reduced-motion이면 고정).

### 10.26 — 스킬 연출 점검 (표시 10.25)
- 화살표 외곽선 삭제(`--ptr-edge` 토큰 삭제).
- **보안관 버그**: 사격이 칼 아이콘(`blade`)·총 연출 없음·시체 자리로 순간이동이었다 → `iconId 'gun'`, `fx: 'shot'`(총잡이와 같은 탄도선·총소리·거리별 소리), `teleport: false`.
- **본인 능력 연출**(`client/js/render/abilityFx.js`, 본인이 받은 `abilityResult`로만 — 정보 누설 없음, 대상의 지금 위치를 따라감, reduced-motion이면 움직임 없이 옅어지기만): 스토커 `lock`(보라 괄호가 조여 듦) · 탐정 `scan`(`--fx-inspect` 원 + 한 바퀴 탐색 선) · 장의사 조사 `scan`(시체, 주황) · 장의사 추적·영매사 교령 `wave`(내 둘레 파동) · 휘슬 `burst`(발밑 파란 원 두 겹).
- **소리**(능력 속성 `sound`): 스토커 `lockOn`(삑삑삐) · 탐정·장의사 조사 `scan`(훑고 띵) · 영매사 `seance`(낮게 일렁이는 두 음) · 장의사 추적 `sonar`(소나 핑 + 메아리).
- 체험 모드 직업 바꾸기 때 `whistleTo`도 지운다(파란 표시가 남던 버그).

### 10.27 — 화살표 크기·스토커 핑크·저격 회의당 한 발 (표시 10.26)
- **화살표**: 길이 0.62 → 0.36타일, 몸통 중심에서 0.95 → 0.68타일(몸통 바로 바깥), 흔들림 2px.
- **스토커 색**: `--ptr-stalk` #FF5FA8(연인 분홍 `--lover`보다 진한 핑크).
- **저격수**: 저격은 회의마다 한 발 — `canUse`가 `state.snipedAt !== game.meeting.startedAt`을 보고, 쏘면 `snipedAt`을 기록(총 2발은 그대로). 클라는 회의 객체의 `m.snipedNow`로 쏜 뒤 버튼을 끈다. 킬 능력 `cooldownScale: 2`(킬 쿨타임 2배).

### 10.28 — 폭탄 15초 고정·넘기면 남은 시간 이어받기·크리스마스 깜짝 장식 (표시 10.27)
- **폭탄**: `BOMB.FUSE_MS` 15000 — 단 순간부터 15초 뒤 폭발(`FUSE_MIN/MAX_MS`·랜덤 삭제). 넘겨도 `explodeAt`은 그대로(남은 시간 이어받기, `PASS_MIN_LEFT_MS` 삭제). 받은 사람은 바로 알게 되고(알림 시각은 이미 지남) 넘기기 대기 3초는 그대로. 회의 뒤 최소 5초(`AFTER_MEETING_MIN_MS`)는 유지. 테스트 `roles5`·`bomber`.
- **크리스마스 깜짝 장식**(`client/js/render/xmas.js`, `XMAS = Date.now() < 2027-01-19 UTC` — 사용자 요청: 날짜를 화면·패치 내역에 적지 않고 깜짝으로, 한 달 동안. 기간이 끝나면 저절로 꺼진다):
  - 첫 화면 `#xmas-fx` 캔버스(`title.js enter/leave → setXmasTitle`): 위쪽에 빨강·초록·하양 줄 전구 두 줄(0.35~0.5Hz로 천천히 숨쉼) · 내리는 눈(저사양이면 적게) · 아래 눈 더미. reduced-motion·저사양이면 정지 그림.
  - 첫 화면 음악 `carol`(`music.js` — 징글벨 후렴 C장조 116 BPM, 화음 패드·쿵짝 베이스·썰매 방울·종 선율). 오프닝이 끝난 뒤(`introDone`)에만, 방에 없을 때만(`main.js syncMusic`).
  - 인게임: 맵마다 긴급 테이블 오른쪽 위(`xmasTreeSpot` = 테이블 + (3.15, −1.35)타일)에 트리·선물상자 3개(`drawXmasSpawn`, 월드 좌표, 표시 전용 — 충돌·시야 무관, 별·작은 전구는 천천히 반짝임).
  - 토큰 `--xmas-red/-green/-white/-gold/-wire/-cap/-tree/-tree-dark/-trunk`·`--snow`. 패치 내역에는 적지 않음(깜짝).

### 10.29 — 크리스마스 장식 배치 (표시 10.28)
- 사용자 요청: 트리는 벽 근처, 선물은 군데군데, 바닥에 눈 조금. 기간이 끝나면 다 지워지게.
- `xmas.js layout(map)`(맵마다 한 번, 결정적 해시 — 모두 같은 자리): **트리** = 허브에서 위쪽이 벽인 빈 칸(양옆도 빈 칸, 테이블 정면 ±3칸 제외) 중 테이블에서 가장 가까운 곳. 위쪽 벽이 없는 허브(협곡 메사)는 가장자리 칸 중 테이블에서 √20타일 이상 떨어진 가장 가까운 곳. **선물** = 트리 발치 2개 + 허브 밖 방의 절반쯤(해시)마다 벽 쪽 빈 칸 하나(45%는 옆에 작은 상자 하나 더). **바닥 눈** = 방·복도 칸마다 4%(위쪽이 벽인 칸은 20%, 벽 밑에 쌓인 듯)에 옅은 눈 자국 2~4덩이(`drawXmasFloor`, 맵 바로 위·문/소품 아래, 화면 안 칸만). 빈 칸 = 바닥이고 소품·미션 지점·벤트·에어록/케이블 지점·문 둘레·바닥 생활 소품에 안 걸리는 칸.
- 모두 그림만(충돌·시야 무관). `xmasTreeSpot` 삭제, 디버그용 `xmasLayout` export.
- **기간 끝나면 삭제**: `XMAS` 플래그로 2027-01-19 0시(UTC)에 저절로 꺼지고, 그날 이 세션에 예약된 작업이 크리스마스 코드(xmas.js·토큰·캐럴·훅·문서)를 지우고 배포한다.

### 10.30 — 크리스마스 장식 매년 12월·1월 (표시 10.29)
- 사용자 요청: 코드를 지우지 말고 매년 12월과 1월 내내 켜지게. `XMAS = new Date().getMonth()`가 11(12월)이나 0(1월)이면 켜짐 — 보는 사람 기기의 날짜 기준, 페이지를 불러올 때 한 번 정한다. 2027-01-19 코드 삭제 예약은 취소(10.29의 "기간 끝나면 삭제" 줄은 더 이상 해당 없음). 10.28의 `Date.UTC(2027,0,19)` 기한도 이것으로 바뀜.

### 10.31 — 눈 더 · 트리 늘 보임 · 산타모자 (표시 10.30)
- 사용자 요청: 눈을 더 깔고, 트리는 구조물이 아니니 시야와 상관없이 늘 보이게, 캐릭터마다 자기 색을 닮은 산타모자 — 모두 겨울 장식(`XMAS`, 12월·1월)에만.
- **바닥 눈**: 칸마다 4% → 13%(위쪽이 벽인 칸 20% → 42%), 덩이 3~5개·조금 크게, 투명도 0.42.
- **트리 늘 보임**(`xmas.js drawXmasTreeOver`): 안개(유령은 틴트)를 그린 뒤 트리를 한 번 더 얹는다(그림자 제외). 사람은 늘 트리 앞이라, 이번 프레임에 그린 다른 사람의 몸·모자·이름표 자리를 따로 그린 캔버스에서 `destination-out`으로 지우고 얹는다. 나는 그 뒤에 그려서 늘 위. 선물은 그대로 안개 아래.
- **산타모자**(`character.js drawSantaHat`): 몸 색을 살짝 밝게→어둡게 한 그라데이션 모자 + 하얀 털 테두리·방울(`--xmas-white`, 선 `--xmas-cap`), 끝은 뒤쪽(-x)으로 처지고 좌우 반전을 따른다. 안테나는 모자 위에 한 번 더 그려 뚫고 나온 모양(`drawAntenna` — 모양 그대로). 살아 있음·유령·쓰러짐 모두, `drawCharacter`를 쓰는 곳 전부(인게임·첫 화면·대기실·회의·결과). 몸통·눈·안테나 모양은 그대로.

### 10.32 — 관전 · 쿨타임·미션 조정 · 아옵 승리 (표시 11)
- **관전**(사용자 요청 — 새 시스템을 만들지 않고 유령 시점을 빌려 씀): 첫 화면 열린 방 목록에서 게임 중인 방(대기실 아님 · 체험 아님 · 설정 `allowSpectate` 켬(진행 탭, 기본 켬) · 관전자 `LIMITS.MAX_SPECTATORS` 10명 미만 = `lobby.canSpectate`, 목록 `spectatable`)이 "관전"(눈 아이콘)으로 뜬다 → `spectate{code}` → `spectateStart`(roomState·설정·페이즈·회의·결과·스냅샷, resume과 같은 순서로 다시 태움).
  - 관전자는 **플레이어가 아니다**: `room.spectators`에만 있고 `game.players`·`room.players`·`roomOf`에 없다 → 입력·채팅·능력·신고·투표 전부 `NOT_IN_ROOM`/무시. 영매사 유령 수·유령 화면·플레이어 수·승패에 안 들어가고, 다른 사람(유령 포함) 스냅샷에도 없다 — 시점만 빌린다(사용자 요청, `test/spectate.test.js`).
  - 스냅샷: `game.spectatorView()`(직업 없는 가짜 유령 viewer — `getVisibleRoleInfo`가 null) → 매 틱 `spectatorSnapshot` 이벤트로 한 번 만들어 모든 관전자에게. 전원·모든 시체가 보이고 직업·쿨타임·미션·긴급 횟수는 없다. roomState는 `spectator:true`·`you:null`·생사 표시, 회의는 산 사람 말만(유령·배 속 채팅 안 감)·`canVote:false`·직업 없음, 결과 화면은 전원 공개(플레이어와 같음).
  - 끝: 방이 대기실로 돌아가면 `spectateEnd{reason:'lobby'}`(그 뒤 그냥 입장 가능), 방이 사라지면 `roomGone`, [나가기]·연결 끊김·다른 방 입장이면 조용히 빠짐. 재연결 때 세션이 없으면 다시 `spectate`.
  - 클라: `state.spectating` → 게임 화면 + `.is-spectating`(미션 목록·능력·채팅·직업·긴급·벤트·키 안내 HUD 숨김), 왼쪽 위 `#spectate-bar` "관전 중 · ◀ 이름 ▶ · 나가기". 시점은 자유(WASD/조이스틱 9타일/s, 벽 무시) 또는 사람 따라가기(Q/E·◀▶·사용 버튼). 나 자신은 그리지 않고 입력을 보내지 않으며, 방 잡음 없음. 결과 화면 [로비로 가기].
  - 한계: 관전자가 밖에서 본 것을 플레이어에게 말할 수 있다(직업은 안 보내지만 킬 장면은 보임) → 방장이 "관전 허용"을 끌 수 있다.
- **쿨타임**: 총잡이 킬·폭탄마 폭탄 `cooldownScale` 2 → 1.5(저격수는 2 그대로).
- **미션**: `missionsPerPlayer` 기본 2 → 3(연계 floor(3/2)=1개). 스파이 `extraMissions` 2 → 1(기본보다 하나만 더).
- **아옵 승리**: `checkWin` 입력 `activeCount`(판에 있는 산 사람 = `isActive`) — 규칙 S1이 이것으로 "혼자"를 본다. 마지막 사람을 삼키는 순간(`game.swallow` → `checkGameEnd`) 아옵 승리. 마피아·시민 집계는 여전히 배 속 사람을 산 사람으로 센다(아옵이 삼켜도 마피아가 바로 동수 승리하지 않음).

### 10.34 — 그린 글씨·버튼 되돌림 (표시 11.2)
- 사용자 요청("다 롤백, 그림이랑 이미지 롤백"): 10.33의 그린 글씨(`lettering.js`)·그린 버튼(`uiArt.js`)·`--sign-*` 토큰과 그 적용(방 이름·배너·직업·승리·맵 이름·카운트다운·버튼)을 전부 11(10.32) 모습으로 되돌림. 파일도 삭제. 패치 내역 정리(10.33)는 유지. 아래 10.33 설명은 기록용 — 지금 코드엔 없다. 다시 시도한다면 사용자가 원하는 그림체 예시를 먼저 받는다.

### 10.33 — 그린 글씨 · 그린 버튼 · 패치 내역 정리 (표시 11.1, 그림 부분은 10.34에서 되돌림)
- 사용자 요청: 크리스마스 버전들을 하나로 묶고 버전 수를 줄이기, 맵·화면의 중요한 문구는 맵 이름 로고처럼 직접 그린 글씨로, 자주 보는 인터페이스는 그림으로 — 그림체·글씨체 통일, 가독성과 "무엇인지 알아보기"가 최우선.
- **글씨**(`client/js/render/lettering.js`, 글꼴 파일 없음): 한글 자모를 획(가운데 선)으로 정의하고 초성·중성(세로·가로·섞인 모음)·종성 자리 상자에 맞춰 조합 → 11,172자 어떤 글자든 그린다. 영문 대문자·숫자·기호 일부도. 획 사이가 좁아지면(ㄹ·ㅂ·ㅌ 등) 그 자모만 획을 가늘게(`GAP`), ㅇ은 납작해지지 않게 폭 제한, 겹자음·겹받침은 두 칸. 스타일 `plate`(기본 — 굵고 둥근 만화풍(사용자 피드백 "더 굵게, 귀엽게, 간단하게"로 철판 금속에서 바꿈): 획 0.165em·둥근 끝/이음, 굵은 검은 외곽·아래 두께 한 색·위만 살짝 밝은 단색 면·획 위쪽 하얀 윤기 한 줄) / `paint`(바닥에 칠한 페인트, 시드 고정 닳은 자국). 색 `tone` = steel·amber(`--logo-*`) · red·teal·yellow·pink(`--sign-*`, 팀 색, `TEAM_TONE`). 결과는 캔버스 캐시(글자·크기·스타일, 색 객체가 바뀌면 비움). API `letteringCanvas`·`drawLettering(g, text, x, y, size, {align, baseline})`·`letteringWidth`·`setLettering(node, text, opts)`(DOM: 캔버스 + `.sr-only` 글자 + aria-label, 높이 = 요소 font-size, 부모 폭에 맞춰 줄임).
- **쓰는 곳**: 바닥 방 이름(`paint`, 0.66타일, `placeRoomLabels`가 글씨 폭으로 자리 찾기) · 회의 배너 "시체 발견"(빨강)/"긴급 회의"(앰버) · 직업 공개 직업 이름(팀 색) · 승리 제목(팀 색) · 시작 연출 한국어 맵 이름 · 대기실 맵 이름(16px) · 카운트다운 숫자(앰버). 긴 안내·토스트·툴팁·채팅·작은 칩은 글꼴 그대로.
- **그린 버튼**(`client/js/render/uiArt.js`): 같은 만화풍(굵은 검은 외곽 + 아래 두께 + 같은 색 선으로 부풀린 통통한 단색 면 + 왼쪽 위 하얀 윤기 하나)으로 100×100 SVG 경로 조각을 그린다. 조각은 2~3개로 단순하게, 손은 검지(왼쪽)로 가리킴. 신고 = 빨간 확성기 · 사용 = 집게손가락 손 · 넘기기 = 폭탄 + 화살표(아래에 그린 글씨 라벨), 능력 아이콘 blade·gun·gunGold·bomb·vent·whistle·magnifier·eyeTrack·arrowFar·ghostCount·mouth·biohazard·scope·dot. `faceCanvas({art, label, word, tone})` — 킬 버튼은 그린 **KILL**(빨강), `killIcon`은 그림 + 작은 KILL. 그림이 없는 아이콘(직업 아이콘 등)은 SVG 그대로(`hasArt`). 꺼진 버튼은 흐리고 회색(`grayscale`, blur 아님).
- 토큰 `--sign-{red,teal,yellow,pink}{-hi,,-lo,-side,-side-dark,-shine}` (palette KEYS에도). 패치 내역은 위 10.10의 버전 줄 참고.

### 10.35 — 맵 디테일: 둥근 모서리·바깥 윤곽·복도 꾸밈·지붕 구조물 (표시 11.3)
- 사용자 요청: 칸으로만 나뉜 느낌을 줄이고 매끄럽게, 비대칭 요소·구조물 추가 — 여러 번 검토하며 조금씩. 전부 그림만(충돌·시야·검증 무관, 청크 캐시).
- **바닥 모서리**(`mapRender.smoothCorners` — 10.36에서 삭제, 판정 있는 대각선·곡선으로): 벽에 둘러싸인 볼록 바닥 모서리는 아래·옆쪽 삼각형(다리 0.5칸)을 벽으로, 오목한 벽 모서리는 바닥으로 채우고 빗변에 벽 선. 벽 정면(위쪽)은 건드리지 않는다.
- **바깥 윤곽**(`smoothHull`): 벽↔바깥(void) 경계의 계단 모서리를 대각선으로 깎고 선체 선을 그린다(우주선 선체·온실 덤불·사막 언덕 등).
- **덩어리 잘림 수정**: 온실·사막 바깥 얼룩과 온실 덤불 잎이 칸 경계에서 네모로 잘리던 것 → 바탕을 먼저 깔고 디테일은 같은 종류 칸 전체로 잘라 두 번째에 그림(`drawVoidTile(..., detail)`·`drawWallTopDetail`). 온실 덤불의 계단 띠(바닥 가까운 칸만 밝던 것) 삭제.
- **복도 꾸밈**: 복도 위 벽 정면에 맵마다 드문드문 조명·배관·환기구·케이블·횃불·덩굴(`HALL_WALL`), 복도 바닥(`drawHallDressing`) — 우주선 점검 뚜껑, 사막 벽 밑 모래(칸 안으로 잘림), 협곡 수정 조각, 사원 이끼·판석 금, 온실 길가 풀.
- **지붕·선체 구조물**(`placeRoofs`·`drawRoof`, 맵마다 한 번 결정적): 바닥·바깥에서 2칸 넘게 떨어진 두꺼운 벽 덩어리 위에 — 우주선 원형 해치·방열판·별 보이는 창·배관, 사막(기지 안 지붕) 태양광·냉방기·채광창. 살짝 흐리게(0.78). 방 안 소품·미션 지점과 헷갈리는 모양(탱크·계기판)은 쓰지 않는다.

### 10.36 — 대각선·곡선 벽(판정 포함) (표시 11.4)
- 사용자 요청: 충돌도 곡선·대각선대로, 단 필요한 곳만 — 반 칸 깎기 그림(10.35)이 계단과 대각선이 겹친 이상한 모양이라 제대로.
- **`shared/shapes.js mapShapes(map)`**(타일·방만으로 결정적 — 서버 판정·클라 예측·그림·봇·검증이 모두 같은 결과): 칸 그리드는 그대로 두고 "바닥 칸 일부만 벽"인 칸에 한 줄(현)로 자른 볼록 다각형 `{x,y,a,b,n,d,poly,kind,area}`(벽 쪽 n·p > d, 현은 왼→오)을 붙인다. 그 칸은 그리드상 바닥이라 시야·길찾기·안개 레이는 그대로.
  - 대각선(`diag`): 45° 계단이 3칸(`MIN_RUN`) 이상 이어진 방 모서리만(우주선·사원·협곡·사막 깎은 방). 소품 칸도 계단의 한 칸으로 센다. 복도가 들어오는 모서리는 계단 그대로.
  - 곡선(`curve`): 둥근 방(`shape:'round'`) — 계단 안에 꼭 맞는 타원(가로·세로 배율 `roundK` 따로, 벽·바깥·낭떠러지 칸을 지나지 않게)을 따라 칸마다 현. 출입구(벽 쪽이 다른 방·복도 바닥에 닿음)는 안 막고, 3칸 미만 토막은 뺀다. 낭떠러지와 맞닿은 둥근 방(협곡 메사)은 곡선 없음.
- **판정**(`shared/physics.js`): `makeGrid`가 `shape`(칸 표시)·`cuts`(px 다각형)·`shapes`를 더 만든다(소품 칸 것은 소품이 원래 고체라 판정에서 뺌). `pushOutPoly` + `resolve` 최대 3번 반복(45° 쐐기 구석). `circleFree`는 physics로 옮김(`movement.js`는 다시 내보냄). 봇 길찾기는 `shape` 칸을 피한다.
- **검증**: ⑨ 미션 지점·벤트·스폰·문 중심이 대각선·곡선 벽에서 0.3칸 안이면 실패(우주선 지점 2·온실 1·사원 벤트 1 옮김). ④ 폭 3 검사는 벽이 칸의 절반 넘게 차지한 칸을 좁힌 것으로 본다(온실 묘목장 씨앗판 하나 줄임).
- **그림**(`mapRender.drawCuts`, 청크 캐시): 벽 조각 = 벽 윗면, 벽이 현 위쪽이면 현을 따라 기울인(shear) 벽 정면 + 그 위 칸의 곧은 벽면·벽 장식은 끔(`faceOff`), 아래쪽은 기울인 접지 그림자·방 색 띠. `smoothCorners`·`smoothHull`(10.35 반 칸 깎기) 삭제. 바깥 윤곽: 우주선·온실·사막은 레이아웃 `hull` 다각형 그대로(`drawHullPolygon` — 바닥과 먼 철판↔바깥만), 그 밖은 바깥 계단이 2칸 이상 이어지면 칸을 정확히 반씩 잘라 곧은 대각선(`drawOuterChamfer`). 방 안쪽 선은 곡선 타원·대각선과 나란히. 바닥 소품·방 이름·겨울 장식은 이 칸을 피한다. 안개(`fog.js`)는 기울인 벽면 모양 그대로 밝힌다.
- 확인: 모든 칸에 8방향으로 밀어 넣기 약 6천 번 — 갇힘 0·2px 넘게 파고듦 2번(온실 구석 조각), 무작위 걷기 600여 명 벽 속 0.

### 10.37 — 소품 모양 판정 · 직업 무작위에서 기본 직업 빼기 (표시 11.5)
- 사용자 요청: 지형지물도 생긴 대로 막기(둥근 건 둥글게, 얇은 건 얇게) — 새로 넣지 말고, 그림과 판정이 걸리적거릴 만큼 다른 것만(예: 온실 연못·옆 갈대).
- **`shared/propShapes.js PROP_SHAPES`**(종류 → 발자국 비율 타원 [cx, cy, rx, ry]): 연못·갈대·버섯·광석 더미·금화 더미·케이블 지주·드럼통·탱크·물탱크·배양 통·코일·사암 기둥·우물·긴급 원탁 14종. 소품 칸은 타일 그리드에 그대로 '4'(그림·검증·소품 자리 계산 그대로)지만, `makeGrid`가 그 칸의 `solid`를 풀고 `propSoft`·`propCols`(칸 → 24각 볼록 다각형)를 만든다 → `resolve`·`circleFree`가 `pushOutConvex`로 밀어낸다(서버 판정·클라 예측·스폰 자리 같은 코드). 표에 없는 소품(상자·콘솔·침대 등 네모 그림)은 칸 전체 그대로. 봇 길찾기는 `propSoft` 칸을 피한다.
- 그림: 이 종류의 받침판(`drawSolidBase`)은 네모 대신 같은 타원(보이는 영역 = 막히는 영역 규칙 유지). 연못·버섯 등 받침 없는 것은 그대로.
- **직업 무작위**(`randomRoleCounts`, 세부 설정 끔 = 기본): 마피아·시민 자리에 일반 마피아·시민(구성표 filler)은 안 나오고 그 팀 특수 직업만. 아직 안 나온 직업부터 뽑고(한 바퀴 돌기 전엔 중복 없음), 자리가 직업 수보다 많으면 다시 전부 후보로. 중립은 설정 수 그대로. 세부 설정을 켜면 예전처럼 직업별 인원 + 남는 자리 filler. 그 팀에 특수 직업이 하나도 없으면 filler.
- 확인: 둥근 소품마다 16방향 걷기 600여 명 — 중심이 안에 들어감 0·갇힘 0·튐 0, 봇 7명 5맵 끝까지(일반 마피아·시민 0).

### 10.38 — 사이코소시오패스 (표시 11.6)
- 사용자 요청: 켜면 사이코패스가 둘 — 처음엔 무능력(추적 버튼은 꺼진 채, 투표로 추방되면 그냥 죽음), 가짜 미션을 다 하면 다른 한 명의 정체 + 화살표가 뜨고 버튼이 킬로 바뀜. 킬은 그 사람만, 죽이면 원작 사이코패스(추방되면 단독 승리). 둘의 능력은 같다.
- **직업 `psychosocio`**(`server/roles/psychosocio.js`, 중립, `countsAs: citizen`, 가짜 미션, 아이콘 `rolePsycho`). 설정 `rolePsychoSocio`(bool — 10.39에서 삭제, 지금은 `rolePsycho` 2명) — 설정 스키마의 새 필드 `seats: 2`(켜면 두 명)·`replaces: 'rolePsycho'`(켜면 사이코패스 설정은 무시). `randomRoleCounts`·`roleCountsFromSettings`·대기실 인원 안내(`room.js roleSummary`)가 이 두 필드만 본다. 직업 등록 순서를 사이코패스·아옵보다 앞에 둬서 자리가 모자라도 한 명만 들어가지 않게.
- 능력 `kill`(Q, 킬 쿨타임·사거리, `face:'kill'`): `locked` + 새 속성 `showLocked`·`lockedIcon:'eyeTrack'`·`lockedName:'추적'` — 클라는 잠긴 동안 버튼을 숨기지 않고 추적 얼굴로 꺼진 채(`.is-spent`) 보여 준다. `onFakeMissionComplete{allDone}` → `unlockAbility(…, 3초)` + 상대에게 화살표(`pointers.rival`, 사람) + 본인에게 `abilityResult{ability:'rival', targetId, name, alive}` → 가운데 "OO님이 다른 사이코소시오패스예요". 새 `targetHint: 'pointed'` = 내 화살표가 가리키는 사람만 대상 링(스냅샷 `self.pointers[].id` — 사람 화살표에만, 본인이 이미 아는 대상). 서버 `canTarget`도 그 사람만.
- 상대를 죽이면 훅 `onKill` → `afterAction`에서 새 `game.changeRole(player, 'psycho')`(직업 상태·해금·화살표·쿨타임 새로, 미션·통계·생사 그대로, `onAssigned`) → 이벤트 `roleChanged` → lobby가 본인에게만 `roleReveal{replay:'role'}`(게임 위 직업 카드 다시) + roomState. 상대가 다른 이유로 죽으면 계속 무능력.
- 확인: `test/roles6.test.js`(배정 둘·사이코패스 대신·잠김·공개·화살표·다른 사람 킬 불가·킬 → 사이코패스), 체험 화면(임시 패치로 상대 지정) 잠긴 눈 버튼 → 공개 알림·화살표·대상 링·KILL → 사이코패스 카드, 봇 `--random-roles` 3판 끝까지.

### 10.39 — 사이코소시오패스 설정을 사이코패스 인원으로 (표시 11.7)
- 사용자 요청: 설정을 따로 두지 말고 사이코패스가 1명이면 일반, 2명이면 둘 다 사이코소시오패스.
- `rolePsycho` 최대 1 → 2(힌트에 두 경우), `rolePsychoSocio` 설정 삭제. 직업 새 속성 **`countRange: [최소, 최대]`** — 설정 값이 범위 안일 때만 그 직업으로 그 수만큼(`settingCount`): 사이코패스 `[1,1]`, 사이코소시오패스 `countSetting 'rolePsycho'`·`[2,2]`. 10.38의 설정 스키마 `seats`·`replaces`와 bool 인원 설정은 삭제. 대기실 인원 안내는 설정 값 그대로 더한다.

### 10.17 — 맵 이름 로고 바로잡기 (표시 10.15)
- 사용자 의도: "알가모토"는 온실(TIMES 자리), 사막은 MINDS 그대로. `mapTitles.js TEXT` = 온실 `ALGAMOTO` · 사막 `MINDS`(한국어 맵 이름 외계 온실·사막 기지는 그대로).
- **ALGAMOTO(온실)**: 슬래브 세리프 글자를 **온실 유리**로 — 초록 철 틀(옆면 두께, 유리 면 바로 뒤엔 칠하지 않아 배경이 비침) + 반투명 유리 면(`--ttl-alg-glass*`) + 창살(가로 2줄·세로) + 반사 줄 · O 두 개 속 수정(`gem`) · 왼쪽 흙에서 솟은 수정 기둥 · 오른쪽 선인장(꽃) · A·M·O를 타고 오르는 덩굴 잎 · 흙 화단(이끼 윗줄)과 풀 · 유리 이슬 · 떠도는 포자. 흙에서 솟아오르며 유리가 차오르고(115ms 간격), 다 서면 덩굴·선인장이 자라고 5초마다 유리에 빛이 지나감. 시작 소리 글자마다 유리 '팅'.
- **MINDS(사막)**: 사암 글자(옅은 지층 2줄) · D 속 노란 수정 · 양옆 모래에서 솟은 노란 수정 무리(`--ttl-minds-crystal*`) · 천천히 반짝이는 수정 별 · 모래 둔덕. 모래에서 솟아 살짝 내려앉고, 다 서면 4.5초마다 금빛이 지나감. 사막 장면의 선인장 실루엣은 빼고 노란 수정을 늘림.
- 공용 도우미 `crystal(…, pal)`·`gem`·`sweepLight`·`riseE`. TIMES 글자 도형·그리기는 삭제.

### 10.1 — 로고 그림 · 3/4 시점 맵
- **로고** (`client/js/render/logo.js`): 글꼴이 아니라 직접 설계한 글자 도형(모서리 깎인 블록, 단위 높이 10)을 Canvas로 — 바깥 테두리 → 아래·오른쪽으로 뽑힌 두께(앞을 향한 변만, 면 방향별 명암) → 앞면 금속 세로 명암·광택 띠·이음새·리벳·긁힘·베벨, "11"은 앰버 금속, "I" 윗머리에 빨간 표시등 하나. `<canvas data-logo>`는 `main.js`가 `mountLogo`로 붙이고(CSS 높이에 맞춰 폭·DPR, ResizeObserver), 오프닝은 `mountLogo(…,{hidden})` → `play()`(글자가 하나씩 올라오고 마지막에 표시등이 한 번 켜짐, reduced-motion이면 즉시). 색은 `--logo-*` 토큰. 첫 화면·오프닝·로딩·대기실 머리 전부 같은 그림.
- **3/4 시점 맵**(물리·충돌·시야 판정은 그대로, 그림만): 카메라가 남쪽 위에서 내려다본다.
  - 벽: 바로 아래가 바닥인 벽 타일 = **벽 정면**(위 밝게 → 아래 어둡게, 윗모서리 선·이음새·걸레받이·끝 모서리). 위 타일도 벽이면 정면이 그 타일 아래까지 올라가 1.45타일, 얇은 벽은 0.72타일(`FACE_TALL/SHORT`). 나머지 벽은 윗면(`--map-wall-top`). 벽 장식은 정면에 걸린다. 바닥에는 벽 정면 아래 접지 그림자·옆벽 쪽 옅은 그림자, 바닥 판마다 베벨.
  - 소품·스테이션: **발자국(충돌 타일) 안에서** 위쪽 = 윗면, 아래 d = 정면(`box3`), 둥근 것은 원통(`cylinder`, 탱크·드럼통·긴급 테이블). 그림이 발자국 밖으로 나가지 않는다(보이는 크기 = 막히는 영역). 발자국 아래 3px 접지 그림자만. 둥근 소품은 낮은 받침판 위. 바닥 생활 소품(의자·휴지통·고깔·산소통 …)과 닫힌 문도 정면을 갖는다.
  - 시야 안개(`fog.js`): 레이는 벽 앞에서 멈추고, **바로 앞 바닥 칸이 보이는 벽 정면은 통째로** 밝힌다(톱니 잘림 방지, 벽 너머는 여전히 가림).
  - 방 이름은 소품·미션 지점·벤트·바닥 소품과 겹치지 않는 첫 칸에 새긴다(`placeRoomLabels`).
  - 토큰 `--map-wall-top(-edge)`·`--map-wall-face(-hi/-lo)`·`--map-wall-base`·`--map-wall-seam`·`--map-prop-top`·`--map-prop-front`.

### 10.2 — 체험 모드 · 방 잡음 · 내 발소리
- **체험 모드** (혼자 바로 해 보기 — 버전마다 사람을 모으지 않고 확인용): 첫 화면 [방 만들기] 아래 작은 글씨 링크 "혼자 체험하기"(닉네임이 비어 있으면 '체험') → `createPractice` → **대기실 없이** 곧바로 카운트다운(ROLE_REVEAL) → PLAYING, 처음엔 시민(구성표 `DISTRIBUTION_TABLE.citizen.filler`).
  - 서버(`server/practice.js` + `lobby.createPractice`): 방 `practice: true`(+잠김) — `listOpenRooms`에 없고 `joinRoom`은 "방 없음". 특수 직업·연인 0. 봇(`더미 1~7`)은 `room.players`에 `bot:true` + `offlineClient`(유예 타이머 없음), Game 플레이어 `bot:true, connected:false` — **연결 끊긴 사람과 똑같이** 멈춰 있고 킬·신고 대상, 회의에선 기권, 미션 없음(`assignMissions`가 건너뜀). Game 옵션 `practice`(봇 자리 배치기)·`fixedRoles`(정해진 배정). 라운드 시작마다 `placeAtSpawns` 다음 `game.practice.place`: 나는 스폰 원 위쪽, 반대편 봇 1명은 정확히 맞은편, 나머지는 식당·의무실·엔진실·전력실·함교·화물칸 가운데 빈 칸(소품·미션 지점·벤트와 1.8타일 이상).
  - 승패는 실제와 같다(10.3): 미션 전부 완료 = 시민 승리, 마피아로 바꿔 봇을 잡으면 동수 승리, 산소 시간 초과 = 마피아 승리. 단 나와 봇이 모두 시민이면(맞설 마피아·`soloKiller`가 판에 없음) "마피아 없음 = 시민 승리"는 쓰지 않고 미션 승리만 본다(`game.evaluateWin`의 방 플래그 분기). 시체 신고·긴급 회의·투표·추방도 실제와 같다(혼자라 건너뛰기 1/1·투표 한 번이면 결과). GAME_OVER에서 [다시 체험](= `backToLobby`)은 같은 방에서 새 판(`lobby.startPracticeGame`), 설정 메뉴의 [체험 끝내기]는 방을 나간다.
  - `practiceRole{roleId}`(PLAYING, 등록된 직업만): 미션 세션 취소·배 속 해제·벤트 밖·직업 상태/횟수/해금 초기화, 능력 쿨타임 0(바로 써 보게), `onAssigned`, 미션 다시 배정(진짜/가짜는 직업 속성), **죽어 있었으면 되살려 스폰 자리로**. → 본인에게 `roleReveal{…, replay:'role'}` + roomState.
  - `practiceReset{}`(PLAYING): 봇 전부 되살림(배 속·감염·표식 해제) + 시체 정리 + 제자리, **나는 그대로**(위치·직업·생사). → `roleReveal{…, replay:'reset'}`.
  - 나가기·[체험 끝내기]·게임 중 `backToLobby`·사람이 다 나가거나 유예 만료 = 방 정리(봇만 남으면 지움). 계정 기록 없음.
  - 클라(`client/js/practice.js`): 게임 화면 왼쪽 위 미션 목록 아래 작은 줄(흐리게, 올리면 또렷) [체험] [직업] [봇 리셋] [나가기]. [직업] → 아래로 팀별 직업 목록(`/api/roles`, 아이콘 + 팀 색, 지금 직업 표시). `replay`가 오면 게임 화면은 그대로 두고 직업 공개 카드를 게임 위에 다시(`roleReveal.playOverlay`): 직업 바꿈 = 옅은 막 위로 카드가 옆에서 쓱 들어왔다 빠짐(2.6초), 봇 리셋 = 화면이 어두운 채 카드만 → 빠지면서 다시 밝아짐. 카운트다운 문구는 "체험 모드 · 더미 N명과 함께 시민으로 시작해요". 시스템 코드는 직업 ID로 분기하지 않는다(방 플래그만).
  - `.hud-tl`은 조이스틱 영역보다 위(z-index 2) — 폰에서 미션 목록·체험 버튼을 누를 수 있게.
- **방 잡음** (`client/js/ambience.js`, 표시·판정과 무관한 분위기): 내가 있는 방(`roomAt`)마다 아주 작은 바닥 소리를 교차 페이드(0.9초) — 전력실 낮은 험 + 3.5~9초마다 "지직"(불규칙한 전기 튐 4~9번 + 떨어지는 짧은 윙), 엔진실 웅웅 흔들림, 원자로 맥동, 산소 생성실 쉭, 통신실 가끔 신호음, 의무실 가끔 모니터 삐, 식당 냉장고 험, 연료·화물 낮은 울림, 그 밖·복도는 환기 바람. PLAYING이고 회의가 아닐 때만, 음소거·마스터·효과음 볼륨·탭 숨김을 따른다. 내 위치로만 정하므로 정보 누설 없음.
- **내 발소리**: 살아 있고 걸을 때만 290ms마다 — 방은 `foot`(낮은 쿵 + 신발 끌림, 걸음마다 높이·세기 조금씩 다름), 복도는 `footMetal`(+ 철망 울림). 내 예측 이동(`world.moving`)으로만 울리고 다른 사람 움직임으로는 절대 울리지 않는다. 유령은 소리 없음.

## 4. 맵 편집 / 추가
- 맵 데이터는 **타일 단위**, 물리는 px(1타일 = `WORLD.TILE` 32px). 타일 코드: `0` 우주(빈칸) `1` 벽 `2` 방 바닥 `3` 복도 `4` 소품. 이동은 2·3만 가능, 시야는 0·1만 막는다(소품 너머는 보임).
- 방 고치기: `server/map/shipLayout.js`에서 `rooms[].rect/cut/pillars/props/stations`, `corridors`를 고친다(파일 머리 주석 참고) → `npm run validate-map`.
- 검증 항목: ① 모든 방이 허브에서 도달 가능 ② 미션 지점·스폰이 통과 가능한 바닥 ③ 허브와 긴급 버튼이 맵 중앙 ④ 통로 폭 3 이상 ⑤ theme.js 장소 15곳 ⑥ 미션 단계마다 스테이션 1개(자기 방 안, 방마다 ≥1, 2.5타일 간격) ⑦ 벤트 연결 양방향·미션 지점과 2타일 이상 ⑨ 미션 지점·벤트·스폰·문이 대각선·곡선 벽에서 0.3칸 넘게 떨어짐(10.36). 하나라도 실패하면 서버가 부팅하지 않는다.
- 새 맵: 같은 형태의 레이아웃 파일을 만들고 `server/map/index.js`의 `LAYOUTS`에 한 줄 추가. 클라는 `/api/map/:id`로 받는다.
- 장소·미션 **이름**은 `shared/theme.js`, **위치**는 레이아웃 파일의 `stations`(stationId → 좌표).
- **스폰**: 게임 시작·회의 후에는 긴급 버튼을 중심으로 인원수만큼 같은 각도로 원형 배치(반경 4.5타일, 막혔으면 0.5씩 넓힘, `movement.spawnPoints`). 고체 소품은 충돌 영역(발자국) 전체를 3/4 시점 상자로 그리고, 둥근 소품은 발자국 전체 받침판(`drawSolidBase`) 위에 올려 "안 보이는 벽"이 없게 한다(10.1).
- 온실(108×70)·사막(124×78)은 10.11 참고. 방 `shape: 'round'`면 둥근 방(10.12) — 소품·미션 지점은 둥근 바닥 안에 놓아야 검증을 통과한다. 사막은 `outdoorOutsideHull: true`라 hull 밖 바닥이 허용되고 그 칸이 바깥이 된다. 검증 ⑤의 장소 수는 맵의 theme 장소 수.
- 우주선 맵은 100×64, 전체가 우주선 모양이다: `hull` 다각형(꼭짓점 32개) 안의 빈 공간은 선체 철판(벽)이 되고, 바깥은 우주다. 선체 밖에 바닥이 있으면 검증 실패. 방 15개는 크기·모서리·위치가 비대칭이고, 방마다 색 있는 소품(화분, 상자 파랑/초록/주황, 드럼통, 탱크)이 있다. 소품은 통로 폭 ④를 막지 않게 놓는다.
- 현재 허브→가장 먼 방(연료 저장고) 약 12.9초(기본 속도 3.7타일/s).
- **방 꾸밈**(표시 전용, 충돌·검증 무관): 레이아웃 `rooms[].deco = { floor, edge?, wall: [...] }`. floor = `hex|grate|tile|carpet|plate|circuit|lanes`(바닥 재질), edge = `'hazard'`(경고 줄무늬 테두리, 없으면 걸레받이), wall = 위쪽 벽에 번갈아 거는 장식(`lamp|screen|pipe|gauge|vent|sign|shelf|window|rack|cross|cable`). 방 바닥은 `tint`를 옅게(7%) 깐다. 청크 캐시 렌더(`mapRender.drawRoomDecor`)라 프레임 비용 없음. 미니맵·전체 지도는 그대로.
- 맵 색은 중성 회색 계열(`--map-*` 토큰). 방 바닥 > 복도 > 벽 순으로 밝다. 카메라는 화면 높이에 13타일(`WORLD.VIEW_HEIGHT_TILES`, 10.9에서 18 → 13), 기본 시야는 시민 5.5 · 마피아 6.5타일(0.5 단위, 최대 11).

## 5. 디자인 규칙
- 색·글자 크기·간격·반경·모션은 전부 `client/css/tokens.css`의 변수로만 쓴다. CSS든 Canvas든 색을 직접 적지 않는다. Canvas는 `render/palette.js`의 `colors()`로 CSS 변수를 읽는다. (예외: 레이아웃 파일의 방 `tint`는 맵 데이터)
- 금지: 네온 그라데이션, glow, 글래스모피즘, 이모지 아이콘(아이콘은 `icons.js`의 인라인 SVG), 가운데 카드 한 장짜리 화면, 큰 radius(반경은 6px 고정), 의미 없는 그림자, 마케팅 문구.
- **표면 마감(7.6)**: 버튼·배지·칩은 쨍한 단색으로 채우지 않는다. **같은 색 1px 선(`--*-line`) + 같은 색 반투명 채움(`--*-fill`/`--*-soft`) + 윗면 1px 광택(`--gloss`, 강조는 `--gloss-strong`) + 옅은 윤기(`--sheen`)**로 만든다. 글자는 그 색의 밝은 쪽(`--accent-hover`, `--vote-yes-text` 등). 테두리 없는 HUD 판은 `--hud-ring`(inset 1px)으로 윤곽만. 굵은 줄(3~4px 왼쪽 띠 등)은 1px 선 + 줄어든 만큼 padding을 더해 **크기·위치가 그대로**이게 한다. 그림자는 다른 요소 위에 떠 있는 것(투표 말풍선, `--float-shadow`)만. 포커스 링(`--focus`)은 파일 끝에서 다시 선언해 항상 이긴다. 블러(backdrop-filter)는 쓰지 않는다(저사양).
- 글자 크기 12/14/16/20/28/44, 8px 그리드, 모션 160~220ms ease-out. 폰트는 Pretendard(CDN) + 시스템 폰트 대체.
- 크기는 `--u` 단위(16:9 기준 화면 크기에 비례)로 잡는다. 확인 해상도: 1920×1080, 1366×768, 1024×768, 844×390, 667×375.

## 6. 가로 화면 / 강제 회전
- 모든 화면은 가로(16:9 기준) 전용이다. 세로 터치 기기에서는 안내 없이 바로 `html.rotated`로 CSS 강제 회전한다(prefs `rotate` 기본 켬, 설정 메뉴 "세로 화면에서 가로로 보기"로 끌 수 있음). 회전 안내 오버레이는 없다(10.3).
- **포인터 좌표는 반드시 `orientation.js`의 `toLocalPoint()` / `localRect()`를 거친다.** 회전 상태에서 `clientX/Y`를 그대로 쓰면 조이스틱·클릭 좌표가 뒤틀린다. 회전 여부는 `isRotated()`로만 판단하고, 화면 크기는 `localViewport()`를 쓴다.
- **확대 막기(10.6)**: `html, body { touch-action: manipulation }`(두 번 탭 확대 없음, 탭 지연 없음) + viewport `maximum-scale=1, user-scalable=no` + iOS `gesturestart/change/end`·`dblclick` preventDefault(`main.js`). `touchend`는 막지 않는다(빠른 연타가 죽음).
- 첫 터치 때 전체화면 + `screen.orientation.lock('landscape')`를 시도한다(실패해도 무시). 캔버스 DPR은 최대 2, 저사양 모드는 1(시야 광선 96→48, 비네팅 끔).

## 7. 새 직업 추가 방법

**체크리스트**
1. `server/roles/<id>.js` 파일 하나를 만든다(`_example_police.js` 복사 추천).
2. `server/roles/index.js`의 `ROLE_DEFS` 배열에 import해서 추가한다.
3. 몇 명일 때 등장할지 `server/roles/distribution.js`의 해당 진영 `special`에 넣는다.
4. 능력 로직은 직업 파일의 `abilities[].canTarget/canUse/use`에, 이벤트 반응은 `hooks`에 쓴다. 공통 검증(페이즈·생존·쿨타임·사거리·벽)은 시스템이 하므로 직업은 직업만의 조건만 쓴다.
5. `npm test`를 돌린다. 정의가 잘못되었으면 서버가 부팅 중에 에러를 낸다.
6. 시야는 `visionSetting: 'visionCrew' | 'visionMafia'`(어느 방 설정 값을 쓸지)로 정한다. 시스템은 이 속성만 본다. (1단계의 `visionCitizen` 설정은 `visionCrew`로 이름이 바뀌었다.)
7. **하지 말 것:** `game.js`, `lobby.js`, `winCheck.js`, `vision.js`, `meeting.js`, `vents.js`에 `if (roleId === '...')`를 추가하지 말 것. 시스템 코드는 직업의 속성(`team`, `countsAs`, `seesTeammates`, `hasMissions`, `canVent`, `voteWeight`, `countSetting`, `iconId`, `ejectImmune`, `revealNameOnEject`, `canSabotage`, `seesInfection`, `extraMissions`, `soloKiller`, `whistleToMarked`, 능력의 `rangeBonus`·`cooldownScale`·`teleport`·`fx`·`slot`·`locked`·`showLocked`·`gold`·`face`·`sound`·`unlimitedWhenAlone`·`resetWithKill`·`guessRoles`)과 훅만 참조한다. 중립 승리처럼 판정을 바꿔야 하면 훅에서 `game.declareWin`을 부른다.
8. 방 설정으로 인원을 정하려면 `shared/constants.js`의 `SETTINGS_SCHEMA`에 int 키를 추가하고, `SETTINGS_GROUPS`의 `roles` 탭 시민팀/마피아팀 `sections`(세부 설정 섹션, `detail: true`)에 키를 넣은 뒤 직업 정의에 `countSetting: '<키>'`. 그러면 기본 모드(세부 끔)에서도 그 팀 무작위 후보에 자동으로 들어간다. 중립 직업은 `중립` 섹션(세부와 무관하게 늘 보임).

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
  voteWeight: 1,               // 투표 가중치(기본 1, 0~10). 2면 한 표가 2표로 집계
  canVent: false,              // true면 벤트 사용 (마피아·기계공)
  ventCooldown: 0,             // 벤트에서 나온 뒤 다시 들어가기까지(초, 0 = 없음) — 쿨타임은 cooldowns.vent
  ventMaxSec: 0,               // 벤트 체류 제한(초, 0 = 없음) — 다 되면 강제로 나온다
  countSetting: 'rolePolice',  // 선택: 방 설정 int 키 — 그 수만큼 배정 (직업 탭)
  visionSetting: 'visionCrew', // 시야 반경으로 쓸 설정 키 ('visionCrew' | 'visionMafia')
  seesTeammates: false,        // true면 같은 team의 직업이 보임
  abilities: [{
    id: 'investigate', name: '조사', key: 'E', description: '...',
    cooldown: null,            // 설정 키('killCooldown') | 초(number) | null
    initialCooldown: null,     // 게임 시작 직후 쿨타임 (설정 키 | 초 | null)
    target: 'anyAlivePlayer',  // 'nearbyPlayer'(range 필수) | 'anyAlivePlayer'(거리 무관 — 회의 카드에 버튼) | 'player' | 'self' | 'none'
    range: null,               // nearbyPlayer일 때: 설정 키('killRange' → short/normal/long 프리셋) | 타일 수
    iconId: 'dot', targetHint: 'any', // 클라 버튼 아이콘(icons.js) · 대상 표시 힌트('any' | 'notTeammates')
    phases: ['meeting'],       // ['playing'](기본) | ['meeting'](토론·투표) | 둘 다 — 서버가 페이즈를 검증
    uses: 1,                   // 게임당 횟수, null = 무제한
    canTarget(ctx, target) { return true; }, // 선택: 대상 조건 (킬: target 팀 ≠ 내 팀)
    canUse(ctx) { return ctx.player.alive && !ctx.player.state.used; },
    use(ctx, targetId) { /* ctx.game, ctx.player, ctx.now, ctx.sendPrivate(msg) → {ok, reason?, cooldownHandled?} */ },
  }],
  hooks: {                     // 전부 선택. 반환값은 onKillAttempt만 의미가 있다
    // onAssigned, onKillAttempt, onDeath{killer, cause:'kill'|'eject', body?}, onKill, onMeetingStart{meeting},
    // onVoteCast{target}, onVoteResolved{outcome}, onMeetingEnded, onMissionComplete, onFakeMissionComplete{missionId,missionDone,allDone}, onRoundStart
    // 훅 안에서 페이즈를 바꾸려면 ctx.game.afterAction(fn) — 지금 동작(킬 등)이 다 끝난 뒤 실행된다
  },
};
```
**경찰형 예시 (회의 중 1회 조사)** — `_example_police.js` 참고: `target: 'anyAlivePlayer'`, `phases: ['meeting']`, `uses: 1`, `use()`에서 `ctx.sendPrivate({ t: 'abilityResult', ability, targetId, team })` → 클라 회의 카드에 [조사] 버튼이 자동으로 붙고, 결과는 본인에게만 토스트.
**투표 가중치 예시 (시장)** — 시스템 코드 수정 없이 `voteWeight: 2`만 주면 `vote.js`가 2표로 센다.
**방어형 직업 예시 (`onKillAttempt`)** — 킬 시스템 코드는 손대지 않는다.
```js
export default {
  id: 'guardian', name: '보호막', team: TEAM.CITIZEN, countsAs: TEAM.CITIZEN, /* ... */
  abilities: [],
  hooks: {
    // 피해자 직업에서 호출된다. 반환하면 킬 취소 + 킬러는 짧은 실패 쿨타임(KILL.FAIL_COOLDOWN_MS)
    onKillAttempt(ctx) {
      if (ctx.victim.state.shieldUsed) return undefined;   // 아무것도 반환하지 않으면 킬 진행
      ctx.victim.state.shieldUsed = true;                   // 한 번만 막는다
      return { cancel: true, reason: 'shield' };
    },
  },
};
```
- 테스트에서 임시 직업이 필요하면 `registerRole(def, { test: true })` / `unregisterRole(id)`를 쓴다(테스트 전용 가드, 기본 직업은 못 지운다).
```js
// distribution.js — 6명 이상이면 시민 한 자리를 경찰로
citizen: { filler: 'citizen', special: [{ roleId: 'police', minPlayers: 6 }] },
```
- 클라는 `roleReveal.role.abilities`(함수가 빠진 공개 정의)를 보고 능력 버튼을 자동으로 만든다: `nearbyPlayer` + `phases`에 playing → HUD 버튼(`client/js/abilities.js`), `anyAlivePlayer` + meeting → 회의 카드 버튼(`screens/meeting.js`).
- 새 **진영**(중립 등)을 추가하려면 `shared/constants.js`의 `TEAM`과 `server/systems/winCheck.js`의 `WIN_RULES`에 규칙 함수를 하나 추가한다.

## 8. 진행 상황

- [x] **1단계 — 틀**: 골격, 통신, 로비/방/대기실/설정/채팅, 페이즈 상태머신 + 타이머, 직업 시스템 골격(배정·정보노출·승패판정), 긴급 버튼 공용 쿨타임 로직, 우주선 테마 데이터, 테스트, 문서
- [x] **2단계 — 맵·이동·시야·화면**: 가로 고정/강제 회전, 디자인 토큰 정리, 우주선 맵(검증 도구), 20Hz 서버 이동·충돌, 시야 필터 스냅샷, 예측/보정/보간, 시야 마스크, 미니맵/전체 지도, 상호작용 안내(동작은 미구현), 저사양 모드, 봇
- [x] **3단계 — 킬·시체·유령**: 능력 시스템 경유 킬(검증·훅 파이프라인·쿨타임·초기 쿨타임), 시체, 유령(벽 통과·전체 시야·직업 공개 옵션), 승패 연결(`checkGameEnd`)·결과 화면, 능력 버튼/대상 링/포즈/사망 연출, 신고 버튼(표시만), 우주선 모양 맵(100×64, 비대칭·색 소품), aggressive 봇. 범위 밖: 신고→회의, 미션, 회의 후 킬 쿨타임 재시작(훅만), 유령 채팅·유령 미션
- [x] **4단계 — 미션**: 단계형 미션 데이터·스테이션(검증 ⑥), `fakeMissions`, 배정, 서버 세션(퍼즐/검증/최소 시간/타임아웃), 미니게임 hold/wires/code, 목록 HUD·프롬프트·지도 마커·미션 중 아이콘·진행 바(`missionBarMode`), 미션 승리, `--missions` 봇. 함께: 스폰 원형 배치, 고체 소품 표시(안 보이는 벽 수정), 킬 체액 연출·눈 감은 시체, `ghostSeesRoles` 기본 OFF, 열린 방 목록. 범위 밖: 회의 연결(`cancelAllMissionSessions`/`snapshotProgressForMeeting` 호출은 5단계)
- [x] **5단계 — 회의·투표·승패**: 신고·긴급 버튼(공용 쿨타임 HUD), 회의 상태머신(DISCUSS→VOTE→RESULT, 조기 종료·끊김 기권), 투표 집계(voteWeight·동점·건너뛰기)·익명 투표·추방 직업 공개, 회의/유령 채팅 분리, 추방 연출, 결과 화면 통계, 능력 `phases`·`uses`·`anyAlivePlayer`, 벤트(마피아·기계공), 새 직업 캐나다 거위·기계공·자경단 + 직업 인원 설정 탭, WebAudio 효과음·킬 화면 흔들림, `--meetings` 봇, `npm run soak`, `MAFIA_TIME_SCALE`, 회귀 테스트(스폰 중복·막힌 스폰)
- [x] **5.5 — 직업 확장·맵 꾸밈**: 총잡이(원격 사격·2배 쿨타임)·역병의사(1회 킬 + 시체 감염 → 신고자 감염 → 다음 회의 사망)·사이코패스(중립, 추방되면 단독 승리) + `declareWin`, 능력 속성(`rangeBonus`·`cooldownScale`·`teleport`·`fx`·`slot`·`nearbyBody`), 직업 아이콘 HUD(! → 팝업), 방별 바닥 재질·벽 장식·색, `--roles` 봇
- [x] **6단계 — 재접속·안정화·소리 정리·배포·마무리**: 세션 토큰 재접속(fullState·유예·두 번째 연결 인계), 하트비트·자동 재연결·ping 표시, 방 단위 오류 격리·제한값·`/healthz`·`/stats`·JSON 로그·틱 측정, 보안 헤더·CSP·캐시·gzip, 강퇴·잠금·초대 링크·버전 알림, 소리/연출 감사(`audio.js`·reduced-motion·저사양), 게임 방법 모달·F1, 직업 계약 테스트·cheat-test·`--flaky`/`--random-roles` soak·loadtest·ESLint·`npm run check`, Dockerfile·`.env.example`·`/diag`·배포 문서, 저사양 모드 캔버스 0.6배
- [x] **7단계 — 사보타주·새 직업·회의 손질**: 회의 중 능력 쿨타임 정지, 투표 확인(초록/빨강), 추방 결과 "마피아였습니다/아니었습니다 + 남은 마피아 수", 사보타주(전력·산소 위기 + 문 닫기, 시간 초과 = 마피아 승리), 장의사·정치인·영매사·스파이·군기반장 + 표식(marks), 벤트 뚜껑·웅크리기 연출, 폰 미션 모달 맞춤, 문구 손질, 봇 사보타주/수리·`--stay`, cheat-test 34
- [x] **7.5 — 사보타주 다듬기**: 지도 = 사보타주(지도 아이콘 "!"), 위기 공용 쿨타임 90초(마피아팀 공유), 문마다 쿨타임(열린 뒤 60초 · 시작/회의 뒤 10초)·남은 초 표시·닫힘 연출, 신고로 멈춘 위기는 회의 뒤 제한 시간 초기화하고 계속, 미션 난이도 상향(hold 1.5배·배선 5~6·코드 5~6자리), 투표 확인 말풍선
- [x] **7.6 — 표면 마감**: 모든 버튼·배지·HUD를 얇은 선 + 같은 색 반투명 채움 + 윗면 광택으로(투표/취소·사용·능력·지도 "!"·사보타주·미니게임·도움말·대기실), 요소 크기·위치 변화 0px(Playwright로 전후 박스 비교)
- [x] **7.7 — 추방 타자 연출·문 열림**: 추방 결과 문구를 쉼이 있는 타자 연출 + 글자마다 방송 타자음, 결과 칩 2.6→2초, 문 열림 애니메이션(닫힘의 반대), 이름 끝 숫자 조사 수정
- [x] **8단계 — 미니게임·정전·게임 중 채팅·새 직업**: 문 3곳(8개), code 삭제 + switches·levers·calibrate·oxygen(산소 전용) + 배선판 2개, 유형별 스테이션 그림·벽 패널, 정전(시간 제한 없음·시민 시야 축소 모션), 유령 채팅(게임 중·회의와 이어짐·안 읽은 수), 휘슬블로어·연인·아옵(배 속 채팅·소화·탈출), 표면 마감 배경 층 버그 수정
- [x] **8.2 — 승리 조건 정리**: 마피아 = 아옵 없음 + 시민 ≤ 마피아, 시민 = 마피아·아옵 모두 없음 또는 미션 완료, 아옵 = 혼자 생존(마피아와 1:1이면 계속)
- [x] **9단계 — 결과 화면·계정**: 결과 = 승리한 사람 줄 세우기(유령은 유령) + "(팀) 승리", 선택 구글 로그인(JWKS 직접 검증·계정 토큰), 통계(총 플레이·진영별 승리), 레벨·경험치, 도전과제 4개(위에서 내려오는 카드)·칭호 장착(대기실·프로필에만)
- [x] **10단계 — 시각 업그레이드**: 오프닝 연출·로딩 화면·첫 화면 메뉴(도감·설정·새 소식·서버 상태·캐릭터 미리보기·주사위 닉네임)·대기실(빈 자리·준비 막대·큰 캐릭터)·카운트다운/직업 공개 연출, 맵 방마다 벽 생활 소품·바닥 소품
- [x] **10.1 — 로고·3/4 시점 맵**: MAFIA 11 철판 글자 로고(Canvas 직접 설계·두께·리벳·표시등, 오프닝 등장 연출), 벽 정면·윗면·접지 그림자·바닥 베벨, 소품·스테이션·바닥 소품·문 3/4 입체(발자국 안), 벽면 안개 처리, 방 이름 자동 배치, clientPerf 오프닝 건너뛰기
- [x] **10.2 — 체험 모드·방 잡음·발소리**: 첫 화면 "혼자 체험하기" → 대기실 없이 카운트다운 → 시민, 가만히 있는 더미 봇(반대편 + 방 6곳, 킬·신고·회의 가능), 승패 없음, 직업 바꾸기(게임 위 직업 공개 슬라이드)·봇 리셋(어두워졌다 밝아짐), 방마다 옅은 잡음(전력실 지직 등), 내 발소리(방/복도 재질), 폰에서 왼쪽 위 HUD 터치 수정
- [x] **10.3 — 체험 승패·다듬기**: 체험 모드도 실제 승패(미션 완료 = 시민 승리 등, 상대가 없는 판은 미션 승리만) + GAME_OVER [다시 체험], 직업 공개 캐릭터 캔버스 늘어짐 수정(폭·높이 둘 다 비교 — 기본 300×150과 폭이 같으면 높이가 안 바뀌던 버그, 첫 화면 미리보기도), 세로 화면 회전 안내 제거(바로 회전), 돌아올 방이 사라졌을 때(`resumeFailed`) 연결 띠가 남던 문제와 [다시 연결]이 멈춘 연결에서 아무것도 안 하던 문제(`net.reconnect`) 수정, 자잘한 설명 문구 정리(첫 화면 소개·맵/미션 개수·메뉴 부제·색 안내·지도·유령/배 속 채팅·사망·미션 Esc 안내 등 삭제, 도움말·직업 팝업·설정 항목 설명은 유지)
- [x] **10.4 — 전선·추방 연출**: 배선 미션을 끊어진 전선 잇기로(피복·구리 가닥·처지는 선, 양쪽 간격 살짝 줄임), 추방 캐릭터가 멈추지 않고 화면 밖까지 날아감(vw → 무대 폭, linear)
- [x] **10.5 — 전선 정리·전환 효과음**: 전선 아주 살짝 굵게 + 기호 삭제(색으로만), 게임 시작 → 인게임 사이 전환마다 효과음(출발·실루엣·카운트·직업 화음·동료·에어록), 지도·시트·도움말·체험·결과 무대·대기실 입퇴장 소리, 소리 없던 버튼에 클릭음
- [x] **10.6 — 모바일 확대·소리 잠금·오프닝 소리**: 두 번 탭·핀치 확대 막기, 모바일에서 처음 몇 분 소리가 안 나던 문제(잠금 해제를 손 뗄 때·click에서도), 오프닝 "화면을 눌러 시작" 게이트 + 장면에 맞춘 효과음
- [x] **10.7 — 회의 카드 깜빡임**: 표가 들어오거나 카드를 고를 때마다 카드 격자 전체가 사라졌다 다시 나타나던 문제(등장 애니메이션 재생) 수정 — 회의당 한 번만
- [x] **10.8 — 아이디·비밀번호 로그인 · Postgres 저장**: 자체 가입/로그인(scrypt·잠금·가입 제한)·비밀번호 바꾸기·관리자 초기화, 계정 저장을 파일/Postgres 백엔드로 분리(`DATABASE_URL`, 바뀐 계정만 쓰기, DB 장애 시 계정 기능만 멈춤·자동 재시도)
- [x] **10.9 — 화면 확대·1회용 능력·효과음·패치 내역**: 카메라 18 → 13타일·시야 6/7, 1회용 능력은 다 쓰면 쿨타임 없이 비활성, 군기 호루라기(본인만)·총소리 탕, 체험 결과 [로비로 가기], 새 소식을 버전별 펼치는 패치 내역으로
- [x] **10.10 — 위기 중 긴급 잠금·산소 경보음·속도·시야**: 정전·산소 중 긴급 버튼 잠금(유리 상자·"잠김" 칩), 산소 위기 2초마다 "빰 빰" 경보, 이동 속도 4.2 → 3.7, 시야 5.5/6.5, 패치 내역 창 높이 = 설정 창·작은 버전 묶음
- [x] **10.11 — 새 맵 두 개**(표시 10.8): 외계 온실·사막 기지(바깥 = 산소통 시간 제한, 바깥 미션 최소 2개), 맵별 미니게임 12종·위기 4종(조명 차단·포자 폭발·기지 정전·모래폭풍), 맵별 그림(바깥·벽·바닥·고유 소품), 대기실·체험 맵 선택, 산소통 HUD, 맵별 방 잡음
- [x] **10.12 — 맵 아이덴티티**(표시 10.9): 온실 둥근 돔 방·굽은 길, 사막 각진 흙벽돌, 허브 맵별, 맵 이름 로고 SPACE·TIMES·MINDS, 대기실 배경·로고가 맵에 따라 바뀜, 맵별 시작 연출·소리(직업 공개 뒤 3.8초), 인게임 맵별 움직이는 요소
- [x] **10.13 — 사막 에어록·질식·맵별 음악**(표시 10.11): 산소 장비실 + 산소통 끼우기 미니게임으로 나가고 hold로 들어오는 에어록(통과 연출), 바깥 산소 100초 → 3초 질식 → 모래 더미, 맵별 배경 음악 3곡, 맵 시작 효과음 강화
- [x] **10.14 — 에어록 안내**(표시 10.12): 산소통 끼우기 단계 칩·점선 자리·누르면 끼우기, 사막 나가는 법 안내(시작 알림·미션 목록·지도 출구·지점 글자), 지도 제목 맵별
- [x] **10.15 — 긴급 판·휘슬·미션 배정·사막 확장**(표시 10.13): 긴급 회의 판(유리 덮개), 휘슬 = 신고자, 미션 기본 2개 + 연계 floor(n/2)개, 양액 완화, 사막 건물 확장·하부 산소 장비실·로고 ALGAMOTO, 체험 맵 목록, 맵 무작위
- [x] **10.16 — 협곡 기지 파워팔레즈**(표시 10.14): 협곡으로 갈린 150×90 맵·메사 허브, 케이블카·북쪽 터널, 미니게임 6종, 일식 정전·협곡 지진, 로고 POWER FALAISE·장면·시작 연출·음악·잡음
- [x] **10.17 — 로고 바로잡기**(표시 10.15): 온실 = 유리·수정·식물 ALGAMOTO, 사막 = 노란 수정 MINDS
- [x] **10.18 — 기계공 벤트 스킬 · 미션 승리 % · 사보타주 쿨**(표시 10.16): 벤트 15초 쿨·10초 체류(노랑 바), `missionWinPercent`, 사보타주 쿨 60 + `sabotageInitialCooldown`, 양액 목표 띠
- [x] **10.19 — 고대 사원 마인즈**(표시 10.17): 5번째 맵(노랑 사원·이끼 구역·첨단 구역), 돌 굴리기 사보타주(길 따라 굴러옴·치이면 가루), 횃불 소등, 미니게임 6종, 로고 MINDS·장면·음악, 사막 로고 SOULS, 다른 맵 위기가 거부되던 net.js 버그 수정
- [x] **10.20 — 협곡 아랫길**(표시 10.18): 메사 관제소까지 걸어서 가는 남쪽 바위 둑길(지진 중에도 회의 테이블에 갈 수 있게)
- [x] **10.21 — 폭탄마·직업 조정·회의 직업 목록·사원 방 추가·협곡 아랫길 다시**(표시 10.19): 폭탄마(달기 → 5초 뒤 알림 → 7~10초 폭발, 넘기기, 회의 중 정지·최소 5초, 탄 시체 신고 불가), 영매사 15초·아옵 사거리 +1·역병의사 혼자 남으면 킬 계속, 회의 중 [직업 목록], 사원 방 4곳, 협곡 아랫길 굽은 둑길로
- [x] **10.22 — 직업 설정 간소화·방장 넘기기·자동 새 버전**(표시 10.21): 기본은 마피아 수·중립·연인만 정하고 팀 직업은 같은 확률 무작위(세부 설정을 켜면 직업별 인원), 방장 넘기기, 배포 뒤 첫 화면이면 자동 새로고침, 영매사 10초, 폰 대기실 설정 판 넘침 수정
- [x] **10.23 — 긴급 회의 횟수·쿨타임**(표시 10.22): 사람당 긴급 회의 기본 3회(0 = 무제한), 긴급 쿨타임 40초, 사보타주 쿨타임 50초
- [x] **10.24 — 직업 손질·새 직업·회의 중 지도·입퇴장 알림**(표시 10.23): 저격수·탐정·스토커, 보안관(자경단), 장의사 추적·영매사 유령 화살표·휘슬 걸기·정치인 2표·폭탄마 조정, 중립 추방 직업 공개, 회의 중 지도, 입퇴장 알림, 포자 느려짐 삭제
- [x] **10.25 — 화살표 위치·색·휘슬 표시**(표시 10.24): 폰에서 화살표가 엉뚱한 곳에 작게 뜨던 문제(DPR) 수정·캐릭터 옆에 크게·직업별 색, 휘슬 발밑 파란 표시·삐익 소리
- [x] **10.26 — 스킬 연출 점검**(표시 10.25): 화살표 테두리 삭제, 보안관 총 연출·순간이동 버그, 스토커·탐정·장의사·영매사·휘슬 연출·소리, 체험 휘슬 표시 버그
- [x] **10.27 — 화살표 크기·스토커 핑크·저격 회의당 한 발**(표시 10.26): 화살표 작게·캐릭터 가까이, 스토커 진한 핑크, 저격 회의마다 한 발, 저격수 킬 쿨타임 2배
- [x] **10.28 — 폭탄 15초 고정·크리스마스 깜짝 장식**(표시 10.27): 폭탄 단 순간부터 15초·넘기면 남은 시간 그대로, 한 달 한정 첫 화면 전구·눈·캐럴 + 맵마다 허브 트리·선물
- [x] **10.29 — 크리스마스 장식 배치**(표시 10.28): 트리는 허브 벽 옆, 선물은 방 곳곳, 바닥에 드문드문 눈, 기간 끝나면 코드 삭제 예약
- [x] **10.30 — 크리스마스 장식 매년 12월·1월**(표시 10.29): 기한 대신 달로 켜고 끔, 코드 삭제 예약 취소
- [x] **10.31 — 눈 더·트리 늘 보임·산타모자**(표시 10.30): 바닥 눈 세 배쯤, 트리는 안개 위에도 보임, 캐릭터마다 자기 색 산타모자(12월·1월)
- [x] **10.32 — 관전·쿨타임·미션·아옵 승리**(표시 11): 게임 중인 방 관전(유령 시점 빌림·직업 없음·플레이어 아님·방장이 끌 수 있음), 총잡이·폭탄마 1.5배, 기본 미션 3개, 스파이 +1, 아옵은 마지막 사람을 삼키면 바로 승리
- [x] **10.34 — 그린 글씨·버튼 되돌림**(표시 11.2): 10.33 그림·글씨를 11 모습으로, 패치 내역 정리는 유지
- [x] **10.33 — 그린 글씨·그린 버튼·패치 내역 정리**(표시 11.1): 직접 설계한 굵고 둥근 한글·영문 글씨(방 이름·회의 배너·직업·승리·맵 이름·카운트다운), 신고·사용·넘기기·능력 버튼을 같은 그림체로, 크리스마스 버전 한 줄로 묶고 패치 내역 버전 줄임
- [x] **10.35 — 맵 디테일**(표시 11.3): 바닥·바깥 모서리 둥글게(대각선), 바깥 얼룩·덤불 칸 잘림 수정, 복도 벽·바닥 꾸밈, 두꺼운 벽 위 지붕·선체 구조물
- [x] **10.36 — 대각선·곡선 벽**(표시 11.4): 방 45° 모서리·둥근 방 벽을 판정까지 대각선·곡선으로(필요한 곳만, `shared/shapes.js`), 반 칸 깎기 삭제, 바깥 윤곽 = 선체 다각형·곧은 대각선, 안개도 같은 모양
- [x] **10.37 — 소품 모양 판정·직업 무작위**(표시 11.5): 연못·탱크·기둥 등 둥근 소품은 타원으로, 갈대는 가늘게 막음(받침판도 타원), 기본 직업 설정에서 일반 마피아·시민 없이 특수 직업만(안 나온 직업 먼저)
- [x] **10.38 — 사이코소시오패스**(표시 11.6): 켜면 중립 둘 — 가짜 미션을 다 하면 상대 공개·화살표·상대만 킬, 죽이면 사이코패스(그 전엔 무능력)
- [x] **10.39 — 사이코패스 2명 = 사이코소시오패스**(표시 11.7): 따로 켜는 설정 없이 사이코패스 인원 2명이면 둘 다 사이코소시오패스
- [x] **8.1 — 아옵 판정·능력 버튼**: 배 속 사람을 소화 전까지 산 사람으로 집계(마피아는 소화시키거나 아옵을 잡고 나온 사람까지), 능력 버튼 = KILL 글자 / 권총·금색 권총 + 작은 KILL / 아이콘, 횟수 xN, 스파이 킬 이름 골드건, 휘슬 화살 다시 그림·팝업 문구 줄임

### 문서
| 문서 | 내용 |
|---|---|
| `README.md` | 소개·실행·배포 요약·명령 표 |
| `docs/DEPLOY.md` | 무료 호스팅(Render)·Docker·Cloudflare 터널·LAN·학교 네트워크 점검 (불확실한 호스팅 정보는 "확인 필요") |
| `docs/PERF.md` | loadtest 표(자동 갱신)·클라 프레임 측정·저사양 호스팅 근거 |
| `docs/SECURITY_CHECK.md` | cheat-test 결과 표(자동 생성) + 막는 곳 요약 |
| `docs/AUDIO_AUDIT.md` | 소리·연출 목록, 정보 누설 규칙, 의도된 예외(총소리 거리) |
| `docs/QA.md` | 기기 × 항목 수동 확인 표 |
| `docs/KNOWN_ISSUES.md` | 알려진 문제·한계 |

### 디버그 (개발 모드 전용)
게임 화면 우상단 설정(톱니) 메뉴 안에 있다. 누르면 메뉴가 닫힌다. 버튼: 긴급 버튼(쿨타임 검사, 거리 무시), 시체 신고(모의, 시체·거리 무시), 다음 페이즈(현재 페이즈 타이머 즉시 만료), 마피아/시민 승리.
