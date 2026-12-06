# MAFIA 11

우주선에 숨어든 침입자를 찾아내는 **브라우저 실시간 멀티플레이 마피아 게임**.
설치 없이 링크 하나로 들어오고, 저사양 학교 노트북과 폰(가로 화면)에서도 돌아가도록 만들었다.

- 4명부터(최대 인원은 방 설정), 방 코드 4자리 또는 초대 링크 `/?room=ABCD`로 모인다.
- 시민팀은 우주선 곳곳의 미션을 끝내거나 회의 투표로 마피아를 모두 찾아내면 승리, 마피아팀은 들키지 않고 인원을 줄이면 승리.
- 직업: 마피아 · 총잡이 · 역병의사 · 스파이 · 군기반장 / 시민 · 캐나다 거위 · 기계공 · 자경단 · 장의사 · 정치인 · 영매사 · 휘슬블로어 / 사이코패스 · 아옵(중립) / 연인(특수 관계). 처음 접속하면 "게임 방법"이 한 번 뜬다(언제든 [?] 버튼, 게임 중엔 F1).

- (선택) 구글 로그인: 로그인하면 전적·레벨·도전과제가 기록되고, 딴 도전과제를 칭호로 달 수 있다. 로그인 없이도 똑같이 논다(`GOOGLE_CLIENT_ID` 설정 시에만 버튼이 보임).

## 바로 해 보기
```bash
npm install
npm start                 # http://localhost:3000
```
- 같은 와이파이 친구는 콘솔에 찍힌 `http://192.168.x.x:3000` 주소로 들어온다.
- 혼자 확인하려면 봇을 붙인다: 방을 만든 뒤 `node tools/botClient.js --room ABCD --count 5`
- 연결이 안 되면 `/diag`(연결 진단 페이지)를 연다.

## 배포
**[docs/DEPLOY.md](docs/DEPLOY.md)** — 무료 호스팅(Render), Docker, Cloudflare 터널(호스팅 없이 공개), 같은 와이파이(LAN), 학교 네트워크 점검을 단계별로 정리했다.
요약: Node 20 이상, `NODE_ENV=production npm start` 하나면 된다. 환경변수는 [.env.example](.env.example).

## 개발
| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 파일이 바뀌면 서버 자동 재시작 |
| `npm test` | 단위·통합 테스트(node:test) |
| `npm run check` | 린트 + 테스트 + 맵 검증 + 부정행위 검사 — **배포 전에 이것 하나** |
| `npm run cheat-test` | 조작된 클라이언트 공격 33가지 → [docs/SECURITY_CHECK.md](docs/SECURITY_CHECK.md) |
| `npm run soak` | 봇 7명 × 20판이 전부 끝까지 가는지 (`-- --flaky`: 무작위 끊김·재접속, `-- --random-roles`) |
| `npm run loadtest` | 방 10개 × 봇 10명 부하 → [docs/PERF.md](docs/PERF.md) |
| `npm run validate-map` | 맵 검증 + 이동 시간 |
| `MAFIA_TIME_SCALE=5 npm start` | 개발 전용 시간 배속 |

- 기술: Node.js + Express + `ws`, 순수 HTML/CSS/JS(ES modules) + Canvas. 빌드 단계·프레임워크·에셋 파일 없음(소리도 WebAudio 합성).
- 서버가 모든 판정을 한다. 직업 정보는 볼 자격이 있는 사람에게만, 다른 사람 위치는 시야 안만 보낸다.
- 새 직업·미니게임·맵을 추가하는 방법과 전체 설계는 **[CLAUDE.md](CLAUDE.md)**.

## 문서
| 문서 | 내용 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 설계·규칙·폴더 구조·확장 방법(개발자용 전체 문서) |
| [docs/DEPLOY.md](docs/DEPLOY.md) | 배포 단계별 안내 |
| [docs/PERF.md](docs/PERF.md) | 서버 부하·클라 프레임 측정, 저사양 호스팅 근거 |
| [docs/SECURITY_CHECK.md](docs/SECURITY_CHECK.md) | 부정행위·악성 입력 검사 결과 |
| [docs/AUDIO_AUDIT.md](docs/AUDIO_AUDIT.md) | 소리·연출 목록과 정보 누설 점검 |
| [docs/QA.md](docs/QA.md) | 기기별 수동 확인 표 |
| [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) | 알려진 문제·한계 |

## 느릴 때
설정(톱니) → **저사양 모드**를 켠다. 캔버스를 낮은 해상도로 그리고 효과를 줄여서, CPU를 4배 느리게 한 측정에서도 45fps가 나온다.
