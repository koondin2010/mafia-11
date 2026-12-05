# 보안 점검 (cheat-test)

`npm run cheat-test`가 실제 서버를 띄우고 조작된 클라이언트처럼 메시지를 보내 만든 표다. 다시 돌리면 이 파일이 새로 쓰인다.
각 항목은 기대한 거부/무시가 일어났는지, 게임 상태가 바뀌지 않았는지, 그 뒤에도 서버가 `/healthz`에 응답하는지를 함께 본다.

- 마지막 실행: 2026-12-05 10:40 UTC · 결과 **34/34 통과**
- 서버: 개발 모드 + 시간 배속 ×10 (회의를 여는 데만 개발용 debug 메시지 사용 — 운영 모드에서 debug가 거부되는 것은 `test/http.test.js`)
- 별도로 단위 테스트가 보는 것: Origin 검사·4KB·운영 모드 debug 거부(`test/http.test.js`), 같은 토큰 두 번째 연결 인계·강퇴·잠금·방 코드 문자·MAX_ROOMS(`test/reconnect.test.js`), 직업 정보 누수(`test/roleContract.test.js`)

| 분류 | 공격 | 기대 | 결과 | 비고 |
|---|---|---|---|---|
| 형식 | 깨진 JSON `{"t":` | BAD_MESSAGE 오류 · 연결 유지 | 통과 | 거부됨 |
| 형식 | JSON이 아닌 값(`null`, `[]`, `123`, `"x"`) | 각각 BAD_MESSAGE | 통과 | 4/4 거부 |
| 형식 | 타입 위반 `chat{text:123}` · `setReady{ready:"yes"}` · `input{seq:1.5}` | BAD_MESSAGE | 통과 | 3/3 거부 |
| 형식 | 필수 필드 누락 `joinRoom{name}` · `vote{}` | BAD_MESSAGE | 통과 | 2/2 거부 |
| 형식 | 없는 타입 · 프로토타입 키(`__proto__`, `constructor`, `toString`) | BAD_MESSAGE (핸들러 조회 안 됨) | 통과 | 6/6 거부 |
| 형식 | 256자 넘는 문자열 필드(닉네임 300자) | BAD_MESSAGE | 통과 | 거부됨 |
| 형식 | 바이너리 프레임 | BAD_MESSAGE | 통과 | 거부됨 |
| 형식 | 4KB 넘는 메시지(5,000바이트) | 연결 종료(1009) · 서버 정상 | 통과 | 종료 코드 1009 |
| 형식 | 메시지 폭주(일반 메시지 400개 한꺼번에) | 레이트리밋 경고 후 연결 종료(1008) | 통과 | 종료 코드 1008 |
| 권한 | 방장이 아닌 사람의 방장 전용 동작(kick · setLock · setSettings · startGame) | 전부 NOT_HOST · 상태 그대로 | 통과 | 4/4 거부 · 인원 5 |
| 권한 | 없는 사람·자기 자신 강퇴(방장) | ACTION_DENIED | 통과 | 2/2 거부 |
| 재접속 | 가짜 세션 토큰으로 resume | resumeFailed(expired) · 방 정보 없음 | 통과 | resumeFailed expired |
| 재접속 | 64자 넘는 토큰 | BAD_MESSAGE | 통과 | 거부됨 |
| 재접속 | 스스로 나간 뒤 옛 토큰으로 resume(만료 토큰) | resumeFailed(expired) | 통과 | resumeFailed expired |
| 채팅 | 스크립트 태그 `<script>…</script><img onerror>` 전송 | 글자 그대로 전달(서버는 해석 안 함, 클라는 textContent) | 통과 | 문자열로 전달 |
| 채팅 | 제어·방향 바꿈 문자(`\u0000`, `\u202E`) | 제거된 뒤 전달 | 통과 | 받은 값 "abcd" |
| 채팅 | 채팅 도배(1초에 8개) | 1개만 전달, 나머지 CHAT_TOO_FAST | 통과 | 전달 1 · 거부 7 |
| 페이즈 | 대기실에서 게임 동작(vote · report · useAbility · missionStart · vent · input) | 무시 또는 거부 · 게임 메시지 없음 · 대기실 그대로 | 통과 | 게임 메시지 0 · 오류 응답 0개(나머지는 조용히 무시) |
| 입장 | 게임 중인 방에 새로 입장 | GAME_IN_PROGRESS("게임이 진행 중이에요…") | 통과 | 게임이 진행 중이에요. 끝나면 들어올 수 있어요. |
| 이동 | 큰 dx/dy(`dx:100`) · 음수/거대 seq | BAD_MESSAGE · 위치 그대로 | 통과 | 3/3 거부 · 이동 0.0px |
| 이동 | 입력 폭주(300개를 한꺼번에, 1.4배 대각선 벡터) | 속도 그대로 · 최대 1.5초 분량만 이동(대기열 상한) | 통과 | 이동 193px ≤ 212px · 연결 유지 |
| 능력 | 조작된 targetId(없는 id · 자기 자신 · 먼 사람)로 킬 | abilityDenied · 아무도 안 죽음 | 통과 | 3/3 거부 |
| 능력 | 시민이 마피아 능력(kill) · 없는 능력 id 사용 | abilityDenied | 통과 | 2/2 거부 |
| 미션 | 배정 안 된 미션·먼 스테이션 시작, 세션 없이 제출 | missionResult ok:false | 통과 | 거부 2개 |
| 사보타주 | 시민이 전력·산소·문 사보타주 요청 · 위기 없이 수리 시작 | sabotageDenied(role) · missionResult ok:false | 통과 | 거부 role,role · 수리 done |
| 회의 | 시체 없이 신고 · 버튼에서 먼 곳의 긴급 회의 | reportDenied · emergencyDenied(range) | 통과 | range · range |
| 투표 | 두 번 투표(다른 대상으로 바꾸기) | 두 번째는 denied · 첫 표 유지 | 통과 | 거부(already) |
| 투표 | 없는 사람에게 투표 | denied | 통과 | 거부(badTarget) |
| 유령 | 죽은 사람의 킬·신고·긴급 버튼 | 전부 거부 | 통과 | 3/3 거부 |
| 유령 | 죽은 사람의 회의 투표 | denied · 투표자 목록에 없음 | 통과 | 거부(dead) |
| 유령 | 죽은 사람의 회의 채팅 | 유령에게만 전달(산 사람은 못 받음) | 통과 | 유령 채널만 |
| 권한 | 방장이 아닌 사람의 게임 중 대기실 복귀(backToLobby) | NOT_HOST · 게임 계속 | 통과 | NOT_HOST |
| 입장 | 방 코드 무작위 대입(틀린 코드 25번) | 20번 이후 일정 시간 차단 | 통과 | 차단됨 |
| 서버 | 위 전체를 보내는 동안 서버 로그 | 처리되지 않은 예외 없음 | 통과 | 깨끗함 |

## 막는 곳 요약
- **모양**: `server/net.js parseMessage` — 스키마에 있는 타입·필드만, 문자열 256자, 토큰 64자, input은 정수 seq·|dx|,|dy| ≤ 1.5, ws `maxPayload` 4KB.
- **빈도**: 일반 메시지 초당 20개(초과 누적 10번이면 종료), 이동 입력은 토큰 버킷(초당 40, 순간 60, 초과분은 조용히 버림), 채팅 1초 1개, 방 코드 틀림 IP당 분당 20번.
- **값·권한·페이즈**: `server/lobby.js`·`server/systems/*` — 방장 전용 동작, 페이즈별 허용, 생존 여부, 대상 존재·사거리·벽, 쿨타임, 투표 1회.
- **이동 속도**: 입력 1개 = 1/30초 분량, 벡터는 길이 1로 정규화, 서버 대기열 45개(1.5초) — 많이 보내도 빨라지지 않는다.
- **정보**: 직업은 `getVisibleRoleInfo` 경유, 스냅샷은 받는 사람 시야 기준, 유령 채팅은 유령에게만.
- **채팅 표시**: 서버는 제어·서식 문자(`\p{C}`)만 지우고 글자는 그대로 보낸다. 클라는 사용자 텍스트를 항상 `textContent`로 넣어 HTML로 해석되지 않는다. CSP `script-src 'self'`가 한 겹 더 막는다.
