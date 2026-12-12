// 게임 종료 판정의 단일 진입점. 킬 · 퇴장 (· 5단계 추방 · 4단계 미션)에서 이 함수 하나만 부른다.
// 판정 자체는 winCheck.js(순수 함수)가 한다.
import { PHASE } from '../../shared/constants.js';

const IN_PROGRESS = new Set([PHASE.PLAYING, PHASE.MEETING_DISCUSS, PHASE.MEETING_VOTE, PHASE.MEETING_RESULT]);

/** @returns {{winner, reason} | null} 게임이 끝났으면 결과 */
export function checkGameEnd(game) {
  if (game.disposed || !IN_PROGRESS.has(game.phase)) return null;
  if (game.practice) return null; // 체험 모드: 승패 없음
  const win = game.evaluateWin();
  if (!win.winner) return null;
  game.transition(PHASE.GAME_OVER, win);
  return win;
}
