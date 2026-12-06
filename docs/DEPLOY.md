# 배포 가이드

MAFIA 11은 **서버 프로세스 하나**(Node.js)가 웹 페이지와 실시간 연결(WebSocket)을 함께 맡는다. DB가 없어서 서버만 띄우면 끝이다.
세 가지 방법 중 상황에 맞는 것을 고르면 된다.

| 방법 | 언제 | 장점 | 단점 |
|---|---|---|---|
| A. 무료 호스팅(Render 등) | 친구들이 각자 집에서 접속 | 링크 하나로 어디서나 | 무료 플랜은 잠들었다 깨는 데 최대 1분 |
| B. 내 컴퓨터 + Cloudflare 터널 | 호스팅 없이 잠깐 공개 | 가입·결제 없이 바로 | 내 컴퓨터가 켜져 있어야 함 |
| C. 같은 와이파이(LAN) | 교실·집에서 같은 공유기 | 지연이 가장 짧음 | 같은 네트워크에서만 |

> 어떤 방법이든 배포한 뒤 **`/diag`**(예: `https://내주소/diag`)를 열면 웹 접속·실시간 연결·지연·버전을 한 번에 확인할 수 있다. 연결이 안 될 때 게임 화면의 안내에도 이 링크가 나온다.

---

## 0. 공통 준비
1. Node.js **20 이상**(LTS 권장, 22 확인됨)을 설치한다. `node -v`로 확인.
2. 프로젝트 폴더에서:
   ```bash
   npm install
   npm run check      # 린트 + 테스트 + 맵 검증 + 부정행위 검사 — 전부 통과해야 배포
   ```
3. 환경변수는 `.env.example`에 설명이 있다. 배포할 때 꼭 넣을 것은 **`NODE_ENV=production`** 하나다(디버그 기능이 꺼진다).

---

## A. 무료 호스팅 — Render (현재 쓰는 방식)
이 저장소는 GitHub `main` 브랜치에 push하면 Render가 자동으로 다시 배포하도록 연결돼 있다. 처음부터 새로 만든다면:

1. https://render.com 에 GitHub 계정으로 가입한다.
2. **New → Web Service** → 이 저장소를 고른다.
3. 설정:
   - Runtime: **Node**
   - Build Command: `npm ci --omit=dev`
   - Start Command: `npm start`
   - Instance Type: **Free**
4. **Environment**에 추가:
   - `NODE_ENV` = `production`
   - (선택) `STATS_TOKEN` = 길고 무작위한 값 → `https://주소/stats?token=값`으로 방·인원·메모리를 볼 수 있다.
5. **Health Check Path**: `/healthz` (설정 화면 위치는 확인 필요)
6. **Create Web Service** → 몇 분 뒤 `https://<이름>.onrender.com`이 열리면 성공.

알아 둘 점
- **무료 플랜은 일정 시간(약 15분) 접속이 없으면 서버가 잠든다**(확인 필요 — 플랜 정책은 바뀔 수 있다). 다음 첫 접속 때 깨어나는 데 30초~1분 걸리고, 그동안 화면에 "서버를 깨우는 중이에요 (최대 1분)"이 뜬다. 수업 직전에 한 번 열어 두면 된다.
- **재배포·재시작하면 진행 중인 방이 사라진다**(메모리에만 저장). 게임 중에는 push하지 말 것. 접속해 있던 사람은 "방이 사라졌어요" 안내와 함께 첫 화면으로 돌아간다.
- WebSocket은 Render 웹 서비스에서 별도 설정 없이 된다. 같은 주소의 `wss://`를 쓴다.
- **구글 로그인(선택)**: Environment에 `GOOGLE_CLIENT_ID`를 넣으면 첫 화면에 작은 로그인 버튼이 생긴다. 만드는 법: Google Cloud Console → (프로젝트 만들기) → API 및 서비스 → OAuth 동의 화면(외부, 앱 이름·지원 이메일) → 사용자 인증 정보 → 사용자 인증 정보 만들기 → OAuth 클라이언트 ID → 유형 "웹 애플리케이션" → **승인된 JavaScript 원본**에 `https://<이름>.onrender.com` → 만들어진 "클라이언트 ID"(…apps.googleusercontent.com)만 복사. 클라이언트 보안 비밀은 쓰지 않는다. (콘솔 화면 이름은 바뀔 수 있음 — 확인 필요)
- **계정 기록은 파일(`DATA_DIR/accounts.json`)에 저장된다. Render 무료 웹 서비스의 디스크는 재배포·재시작 때 지워지므로 전적이 초기화된다**(확인 필요 — 플랜 정책은 바뀔 수 있다). 남기려면 유료 플랜의 Persistent Disk를 붙이고 `DATA_DIR`을 그 마운트 경로로 하거나, 외부 DB로 옮겨야 한다.
- 새 버전이 배포되면 이미 열린 화면에는 "새 버전이 있어요 · 새로고침" 띠가 뜬다(강제 새로고침은 하지 않는다).

### 다른 호스팅
- **Docker를 지원하는 곳**(Fly.io, Railway, Koyeb, 학교 서버 등): 저장소의 `Dockerfile`을 그대로 쓴다. Node 22 alpine, 운영 의존성만, root가 아닌 `node` 사용자, `/healthz` 헬스체크가 들어 있다.
  ```bash
  docker build -t mafia11 .
  docker run -p 3000:3000 -e NODE_ENV=production mafia11
  ```
  각 서비스의 무료 플랜 유무·한도는 자주 바뀐다(확인 필요). 필요한 것은 "WebSocket 지원 + 상시 실행 프로세스 1개 + 메모리 256MB 이상"이다.
- **안 되는 곳**: 정적 사이트 전용(GitHub Pages, Netlify 정적 배포)과 요청마다 잠깐 실행되는 서버리스(Vercel Functions 등)는 WebSocket 서버를 계속 띄울 수 없어서 안 된다.

### 다른 주소(커스텀 도메인)에서 페이지를 열 때
기본값은 "페이지를 연 주소와 같은 서버"에서만 실시간 연결을 받는다(다른 사이트가 몰래 접속하는 것 방지). 커스텀 도메인을 붙였는데 연결이 거부되면 `ALLOWED_ORIGINS=https://내도메인,https://<이름>.onrender.com`을 넣는다.

---

## B. 내 컴퓨터 + Cloudflare 터널 (호스팅 없이 공개)
내 컴퓨터에서 서버를 띄우고, Cloudflare가 임시 `https://….trycloudflare.com` 주소를 만들어 준다. 계정 없이 된다.

1. 서버 실행:
   ```bash
   NODE_ENV=production npm start          # Windows PowerShell: $env:NODE_ENV="production"; npm start
   ```
2. `cloudflared` 설치 — https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/ (Windows는 설치 파일, macOS는 `brew install cloudflared`)
3. 다른 터미널에서:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
4. 출력에 나온 `https://무작위-이름.trycloudflare.com`을 친구에게 보낸다. WebSocket도 그대로 지나간다.

알아 둘 점
- 터미널을 닫거나 컴퓨터가 잠들면 끊긴다. 주소는 실행할 때마다 바뀐다.
- 임시 터널(계정 없는 Quick Tunnel)은 테스트용이라 동시 접속·속도 제한이 있을 수 있다(확인 필요). 오래 쓸 거면 Cloudflare 계정으로 이름 있는 터널을 만든다.
- 학교망이 `trycloudflare.com`을 막을 수 있다 → 아래 "학교 네트워크" 참고.

---

## C. 같은 와이파이(LAN)
1. `npm start`를 실행하면 콘솔에 이렇게 나온다:
   ```
   [MAFIA 11] http://localhost:3000  (운영 모드) v0.6.0+...
   [MAFIA 11] 같은 와이파이의 친구는 이 주소로: http://192.168.0.12:3000
   ```
2. 친구들은 두 번째 주소를 브라우저에 입력한다.
3. 안 열리면:
   - Windows 방화벽 창이 뜨면 **개인 네트워크 허용**을 누른다. 놓쳤으면 "Windows Defender 방화벽 → 앱 허용"에서 Node.js를 허용.
   - 학교·카페 와이파이는 기기끼리 통신을 막는 경우가 많다(AP 격리). 그러면 LAN 방식은 안 되고 A나 B를 쓴다.
   - 주소가 `http://`라서 일부 브라우저 기능(전체화면 고정 등)이 제한될 수 있지만 게임은 된다.

---

## 학교 네트워크에서 안 될 때
1. 학생 기기에서 `/diag`를 연다.
   - **웹 접속(HTTP)부터 실패**: 사이트 자체가 차단됨 → 다른 주소(호스팅) 시도 또는 관리자에게 허용 요청.
   - **HTTP는 되는데 WebSocket만 실패**: 방화벽/프록시가 실시간 연결을 막음. 가장 흔한 경우다. 관리자에게 "이 주소의 WebSocket(wss, 443 포트) 허용"을 요청하거나, 폰 핫스팟으로 확인.
   - **지연이 250ms 이상**: 연결은 되지만 끊겨 보일 수 있다. 와이파이 신호·동시 동영상 시청을 확인.
2. 학교는 반 전체가 공인 IP 하나를 쓴다. 서버의 IP당 연결 상한(기본 80)과 방 코드 오입력 제한(IP당 분당 20번)은 이것을 감안한 값이다. 한 반이 동시에 틀린 코드를 많이 치면 1분 동안 입장이 막힐 수 있다 → 방 목록에서 눌러 들어가면 코드를 안 쳐도 된다.

---

## 배포 후 점검표
- [ ] `https://주소/healthz` → `{"ok":true,"version":"0.6.0+…"}`
- [ ] `https://주소/diag` → 4개 항목 모두 정상
- [ ] 폰 1대 + 노트북 1대로 방 만들기 → 초대 링크(`/?room=ABCD`) 입장 → 게임 시작
- [ ] 게임 중 한 명이 새로고침 → 같은 자리로 돌아오는지(재접속)
- [ ] (선택) `STATS_TOKEN`을 넣었다면 `/stats?token=…`
