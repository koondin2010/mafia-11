// 계정 진행도(장식): 경험치·레벨·도전과제·통계 항목 — 서버(기록)와 클라(표시)가 같은 데이터를 쓴다.
// 게임 규칙에는 아무 영향이 없다.

/** 한 판 끝날 때 받는 경험치 */
export const XP = Object.freeze({
  PLAY: 20, // 참가
  WIN: 50, // 팀 승리(마피아·시민) 추가분
  SOLO_WIN: 100, // 중립·연인 승리 추가분 (팀 승리 대신)
});

/** 통계에 보여 줄 승리 항목. key = 승리 기록 키(팀 승리는 팀, 중립 단독 승리는 그 직업 id, 연인은 lovers) */
export const WIN_STATS = Object.freeze([
  { key: 'mafia', label: '마피아 승리', tone: 'mafia' },
  { key: 'citizen', label: '시민 승리', tone: 'citizen' },
  { key: 'psycho', label: '사이코패스 승리', tone: 'neutral' },
  { key: 'aop', label: '아옵 승리', tone: 'neutral' },
  { key: 'lovers', label: '연인 승리', tone: 'lover' },
]);

/** 도전과제 — 총 승리 수 기준. 달성하면 별명처럼 장착할 수 있다 */
export const ACHIEVEMENTS = Object.freeze([
  { id: 'win1', name: '최초 승리', desc: '처음으로 이기기', wins: 1 },
  { id: 'win10', name: '좀 치는 놈', desc: '10번 이기기', wins: 10 },
  { id: 'win50', name: '더 마피아', desc: '50번 이기기', wins: 50 },
  { id: 'win100', name: '티-원', desc: '100번 이기기', wins: 100 },
]);

export const achievementById = (id) => ACHIEVEMENTS.find((a) => a.id === id) ?? null;

/** 레벨 n → n+1에 필요한 경험치 */
export const xpForLevel = (level) => 60 + level * 40;

/** 누적 경험치 → { level, into(이번 레벨에서 모은 양), need(다음 레벨까지 필요한 양) } */
export function levelInfo(totalXp) {
  let level = 1;
  let rest = Math.max(0, Math.floor(totalXp) || 0);
  while (rest >= xpForLevel(level) && level < 999) { rest -= xpForLevel(level); level += 1; }
  return { level, into: rest, need: xpForLevel(level) };
}

/** 이번 판 경험치. winKind: null(패배) | 'team' | 'solo' */
export function xpForGame(winKind) {
  return XP.PLAY + (winKind === 'solo' ? XP.SOLO_WIN : winKind === 'team' ? XP.WIN : 0);
}
