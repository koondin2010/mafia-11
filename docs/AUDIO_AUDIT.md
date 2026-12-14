# 소리 · 이펙트 감사 (6단계)

목적: 소리와 연출이 **그 클라이언트가 이미 받아도 되는 정보**로만 울리는지 확인한다.
허용: 내 행동 · 내 시야 안의 일 · 전원에게 공개되는 사건(회의 소집, 추방 결과, 게임 종료).
모든 효과음은 WebAudio로 직접 합성한다(`client/js/sound.js`, `client/js/music.js`). **소리 파일·외부 음원은 없다** — 저작권 문제 없음.

## 중앙 관리 (`client/js/audio.js`, 이번 단계 추가)
| 기능 | 내용 |
|---|---|
| 잠금 해제 | 첫 `pointerdown`/`keydown`/`touchstart`에서 `AudioContext.resume()` (iOS·크롬 자동재생 정책). 기존 `sound.js` unlock 그대로 |
| 볼륨 | 설정 메뉴 슬라이더: 전체 · 효과음 · 배경 음악 (0~100%, localStorage `mafia11.prefs`). 상단 스피커 버튼 = 음소거 |
| 탭 숨김 | `visibilitychange` → `AudioContext.suspend()` / 돌아오면 `resume()`. 배경 음악은 원래부터 숨김 시 소리 없음 |
| 중첩 방지 | 같은 소리 60ms 이내 무시 + 동시 재생 8개 상한(450ms 창) — `canPlay()` |
| 연출 강도 | `effects()` — 저사양: 흔들림·파티클 끔 / `prefers-reduced-motion`: 흔들림·큰 섬광 끔 |

## 효과음
| 소리 | 트리거 | 파일 / 함수 | 재생 조건 | 정보 노출 |
|---|---|---|---|---|
| click | 버튼 클릭(전역) | main.js document click | 내 클릭, `data-quiet` 제외 | 없음 (내 행동) |
| reveal | 직업 공개 | main.js ROLE_REVEAL | 본인 직업 수신 | 없음 |
| deny | 능력/신고/긴급/미션 거부 | main.js · game.js | 내 요청이 거부됨 | 없음 |
| win / lose | 게임 종료 | main.js GAME_OVER | 전원 공개 사건 | 없음 |
| ready, send | 준비, 채팅 전송 | room.js · meeting.js | 내 행동 | 없음 |
| chat | 회의 채팅 수신 | meeting.js onChat | 내게 온 메시지만(유령 말은 서버가 유령에게만 보냄). 재접속 복구 땐 무음 | 없음 |
| report / alarm | 회의 시작 배너 | meeting.js onStart | 전원 공개 사건. 재접속 복구 땐 무음 | 없음 |
| plague | 회의 시작 시 역병 사망 / 내가 발병 | meeting.js · game.js | `meetingStart.plagueDeaths`(전원 공개) / 내 스냅샷 `self.infected` | 없음 |
| voteStart, tick | 투표 시작, 마지막 5초 | meeting.js sync/tickTimer | 공개 페이즈·타이머 | 없음 |
| select, unselect, vote | 투표 선택/확정 | meeting.js | 내 행동 | 없음 |
| voteIn | 누군가 투표함 | meeting.js onVoteStatus | `voteStatus.votedIds`(누가 했는지는 전원 공개, 대상은 비공개) | 없음 |
| skipReq, skipCancel, skipIn | 토론 건너뛰기 | meeting.js | 내 행동 / `discussSkip.ids`(전원 공개) | 없음 |
| eject / noEject | 추방 결과 | meeting.js showEject | 전원 공개 결과 | 없음 |
| type | 추방 문구 타자 한 글자(뜨드득, 62ms 간격) | meeting.js typeLines | 전원 공개 결과 문구 | 없음 |
| ability | 능력 사용 | game.js useAbility · meeting.js | 내 행동 | 없음 |
| infect | 감염 능력 | game.js useAbility | 내 행동 (역병의사 본인) | 없음 |
| kill | 킬 튀김 연출 | game.js frame (splat) | **내 시야에 갓 생긴 시체**(`bodies[].fresh` — 서버가 시야 필터 적용)일 때만 | 없음 (시야 안) |
| death | 본인 사망 | game.js onDied | 본인에게만 오는 `youDied` | 없음 |
| gunshot | 총잡이 사격 | game.js frame (shots) | 서버가 `shots`를 보낸 경우: 섬광·탄도는 **양 끝 중 하나가 시야 안**일 때만, 소리는 22타일(`SHOT.HEAR_TILES`) 안에서 거리에 비례해 작게 | **의도된 예외(사용자 설계)** — 아래 참고 |
| vent | 남의 벤트 출입 | game.js frame (ventFx) | 서버가 시야 안 출입만 `ventFx`로 보냄 | 없음 (시야 안) |
| ventIn / ventMove / ventOut | 내 벤트 동작 | game.js | 내 행동 | 없음 |
| prompt | 상호작용 가능(미션 지점·버튼·감염 가능 시체) | game.js | 내 위치 기준, 내가 볼 수 있는 대상 | 없음 |
| foot · footMetal | 내 발소리(방 바닥 / 복도 철망) | game.js | 내 이동 | 없음 (남의 발소리는 없음) |
| (배경) 방 잡음 | 방마다 아주 옅은 바닥 소리 · 전력실 지직 · 통신실 신호음 · 의무실 삐 | ambience.js | 내가 있는 방 | 없음 (내 위치만) |
| press | 긴급 버튼/신고 버튼 | game.js | 내 행동 | 없음 |
| modalOpen / modalClose | 미션 창 | missionModal.js | 내 행동 | 없음 |
| gulp | 아옵 삼키기 | screens/game.js | 삼킨 아옵·삼켜진 사람 | 없음 |
| whistle | 휘슬블로어 범인 알림 | screens/meeting.js | 고른 한 명 | 없음 |
| holdTick, wireGrab/Ok/Bad, switchOn/Off, filterPull | 미니게임 | minigames/*.js | 내 미니게임 | 없음 |
| launch, lineup, count, enterGame | 게임 시작 전환(카운트다운 → 게임 화면) | screens/roleReveal.js, main.js route | 모두 같은 공개 페이즈·인원 수 | 없음 |
| reveal, stingCrew/Mafia/Neutral, mate | 내 직업 카드·동료 카드 | screens/roleReveal.js | 본인 직업·동료(이미 받은 roleReveal) | 없음 — 본인 화면에서만 |
| dock, join, leave | 대기실 입장·인원 변화 | main.js route, screens/room.js | roomState(공개) | 없음 |
| slideIn/Out, powerDown/Up | 지도·시트·도움말·체험 다시 보기 | game.js, title.js, help.js, roleReveal.js | 내 조작 | 없음 |
| stand | 결과 무대에 한 명씩 | screens/victory.js | gameOver(공개) | 없음 |
| 오프닝 악보(울림·선체·확대·지직·전원 꺼짐·붉은 윤곽·글자 쿵·표시등) | 오프닝 게이트를 누른 뒤 장면 시간표대로 | intro.js → sound.js `playIntroScore` | 첫 실행(탭당 한 번), reduced-motion이면 없음, 건너뛰면 0.15초에 꺼짐 | 없음(고정 연출) |
| step / mission | 미션 단계/완료 | game.js onMissionResult | **내** 미션 결과만(서버가 본인에게만 보냄) | 없음 (남의 미션 완료 소리 없음) |
| rolePop | 직업 아이콘 팝업 | hud.js | 내 행동 | 없음 |
| 배경 음악 | 페이즈 | music.js / main.js syncMusic | 공개 페이즈(PLAYING·토론·결과에만, 투표 중 정지) | 없음 |

### 의도된 예외: 총소리 (총잡이)
- 5.5단계에서 사용자가 직접 설계한 기능: "근처에서는 크게 들리게 총소리도 나고". 총소리는 게임 안에서 **누구나 들을 수 있는 소리**라는 설정이다.
- 누출을 최소화한 방식: 시야 밖이면 서버는 **좌표를 보내지 않고 거리(d)만** 보낸다 → 클라는 방향·위치를 그릴 수 없고 "가깝다/멀다"만 안다. 22타일 밖이면 아예 보내지 않는다. 쏜 사람의 정체·직업은 보내지 않는다.
- 가까운(10타일 이내) 총소리의 화면 흔들림도 같은 정보(거리)만 쓴다. 저사양·움직임 줄이기에선 흔들림 없음.

## 화면 연출
| 연출 | 위치 | 조건 | 저사양 | reduced-motion | 비고 |
|---|---|---|---|---|---|
| 킬 화면 흔들림 | game.js `shake` | 시야 안 갓 생긴 시체 | **끔** | **끔(수정함)** | 이전엔 저사양만 껐음 |
| 총소리 흔들림 | game.js `shake` | 10타일 이내 총격 | 끔 | **끔(수정함)** | |
| 킬 튀김 방울(파티클 14개) | playerRender.drawSplat | 시야 안 | **가운데 단일 페이드만(수정함)** | 그대로(움직임 작음) | 0.65초 단일 페이드, 점멸 없음 |
| 총구 섬광·파편 | playerRender.drawShot | 시야 안 | 그대로 | **섬광·파편 끔, 탄도선만(수정함)** | 섬광 90ms 1회 — 점멸 아님 |
| 감염 오라 방울 | playerRender.drawInfectAura | 발병자(전원 공개) | **방울 끔, 바닥 원만(수정함)** | 그대로 | 숨쉬기 주기 약 2초(0.5회/초) |
| 감염 시체 표식 | drawBodyInfectMark | 감염시킨 팀에게만(서버 필터) | 그대로 | 그대로 | 점선 회전, 점멸 없음 |
| 벤트 뚜껑·웅크리기 | render/ventAnim.js | 시야 안 출입(ventFx) | 그대로 | 그대로 | 0.48초 1회, 모양은 그대로 두고 변환(눌림·가라앉음)만 |
| 사보타주 경보 테두리 | CSS `.alarm-edge` | 위기 중(전원 공개 정보) | 그대로 | **고정된 빨간 테두리** | 1초 주기(1회/초) 밝기 변화 |
| 사보타주 수리 지점 깜빡임 | sabotageUi.drawFixPoint | 위기 중 | 그대로 | 그대로 | 1회/초 |
| 화면 가운데 알림 | CSS `.center-msg` | 내 능력 결과(영매사·장의사·해금) | 그대로 | 그대로 | 3.2초 페이드 |
| 사망 문구 | CSS `.death-fx` | 본인 사망 | 그대로 | 단계식 표시(기존) | 한 번 나타났다 사라짐 |
| 회의 배너 · 추방 회전 | CSS `banner`, `eject-fly` | 공개 사건 | 그대로 | **페이드로 대체(수정함)** | |
| 직업 아이콘 "!" | CSS `role-alert` | 내 직업 | 그대로 | **정지(수정함)** | 크기만 바뀜(밝기 점멸 아님), 1.2초 주기 |
| 코드 입력 흔들림 | CSS `.is-shake` | 내 오답 | 그대로 | 끔(기존) | |
- **초당 3회를 넘는 점멸·스트로브는 없다.** 가장 빠른 반복은 직업 "!" 크기 변화(약 0.8회/초)와 투표 마지막 5초 표시(1회/초).

- 사보타주 소리: 위기 시작 경보(`alarm`)와 마지막 10초 틱(`tick`)은 **모두에게 공개된 위기 정보**(스냅샷 `sabotage`)로만 울린다. 문 닫힘은 소리 없이 맵 표시만.

## 수정 기록
1. `audio.js` 추가 — 볼륨 3종·탭 숨김 정지·동시 재생 상한. `sound.js`의 60ms 스로틀은 여기로 옮김.
2. 흔들림: reduced-motion에서도 끔 (기존: 저사양만).
3. 파티클: 저사양에서 킬 방울·감염 방울 끔.
4. 큰 섬광: reduced-motion에서 총구 섬광·파편 끔.
5. 재접속 복구 때 회의 배너·소리·채팅 소리를 다시 울리지 않음(같은 사건을 두 번 알리지 않게).
6. 정보 누출 위반 항목: **없음**(총소리는 위 "의도된 예외").

## 10.13 추가 (사막 에어록·질식)
| 소리·연출 | 누가 | 근거 |
|---|---|---|
| `airlock`·통과 그늘·안내 | 통과하는 본인 | 본인 상태(`self.transit`) |
| `hatch` + 해치 열림 | 시야 안의 사람 | `hatchFx`는 시야 필터를 거친다 |
| `tankTurn/Jam/Seat`·`valve` | 미니게임 중인 본인 | 본인 모달 |
| `suffocate`·붉은 비네팅·흔들림(reduced-motion이면 흔들림 없음, 맥동 1.4Hz) | 질식 중인 본인 | `self.suffocate` |
| `sandPour` + 모래 더미 | 시야 안의 사람 | `sandPiles`는 시야 필터(유령은 전부) |
- 정보 누출 위반 항목: **없음**.
