// 긴급 회의 버튼의 "공용" 쿨타임.
// - 플레이어별 횟수 제한은 없다.
// - 회의가 끝나고 PLAYING으로 복귀하는 순간(원인이 신고든 긴급 버튼이든) 쿨타임 시작.
// - 게임 시작 직후 초기 쿨타임.
// - 시체 신고는 쿨타임과 무관.
// 모든 함수는 now(ms)를 주입받는다 → 테스트에서 시간을 마음대로 조절 가능.
import { PHASE } from '../shared/constants.js';

const SEC = 1000;

/** 게임이 PLAYING에 처음 들어갈 때 */
export function initEmergency(game, now) {
  game.emergency = { readyAt: now + (game.settings.emergencyInitialCooldown * SEC) / (game.timeScale ?? 1) };
  return game.emergency;
}

/** 회의가 끝나고 PLAYING으로 복귀할 때 (원인 무관) */
export function onMeetingEnded(game, now) {
  game.emergency = { readyAt: now + (game.settings.emergencyCooldown * SEC) / (game.timeScale ?? 1) };
  return game.emergency;
}

export function emergencyRemainingMs(game, now) {
  if (!game.emergency) return Infinity;
  return Math.max(0, game.emergency.readyAt - now);
}

export function canCallEmergency(game, now) {
  return game.phase === PHASE.PLAYING && !!game.emergency && now >= game.emergency.readyAt;
}

export function canReportBody(game) {
  return game.phase === PHASE.PLAYING;
}
