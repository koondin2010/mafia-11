// 팀(진영) 단위 승패 판정 — 순수 함수.
// 직업 이름은 절대 입력으로 받지 않는다. 진영별 생존자 수와 미션 진행도만 본다.
// 새 진영(예: 중립)의 승리 조건은 WIN_RULES에 규칙 함수를 하나 추가하면 된다.
import { MAFIA_WIN_MODE, missionsReached } from '../../shared/constants.js';

/**
 * 승리 규칙 목록. 위에서부터 순서대로 검사하고 처음으로 결과를 낸 규칙이 이긴다.
 * 각 규칙: (input) => { winner, reason } | null
 */
export const WIN_RULES = [
  // S1) 판에 혼자 남은 사람이 단독 승리형(soloKiller — 아옵 등) → 그 사람 승리.
  //     "혼자"는 판에 있는 사람(activeCount — 배 속 사람 제외, 11)으로 센다: 마지막 남은 사람을 삼키면 회의 없이 바로 승리
  ({ aliveCount, activeCount, soloAlive }) =>
    (activeCount ?? aliveCount) === 1 && soloAlive?.length === 1 ? { winner: 'neutral', reason: 'soloSurvivor', winnerIds: [soloAlive[0].id], winnerName: soloAlive[0].name } : null,

  // L) 연인 둘 다 살아서 마지막 3명 안 → 연인 승리
  ({ aliveCount, loverIds }) =>
    loverIds?.length === 2 && aliveCount <= 3 ? { winner: 'lovers', reason: 'loversFinal', winnerIds: [...loverIds], winnerName: '연인' } : null,

  // 0) 마피아 팀이 전원 나감(퇴장) → 시민 승리 (사유만 다르다). 단독 승리형이 살아 있으면 아직 아니다
  ({ aliveByCamp, totalByCamp, soloAlive }) =>
    totalByCamp && !soloAlive?.length && (totalByCamp.mafia ?? 0) === 0 && (aliveByCamp.mafia ?? 0) === 0 ? { winner: 'citizen', reason: 'mafiaLeft' } : null,

  // 1) 마피아 전원 제거 → 시민 승리 (단독 승리형이 살아 있으면 그것까지 잡아야 한다)
  ({ aliveByCamp, soloAlive }) =>
    (aliveByCamp.mafia ?? 0) === 0 && !soloAlive?.length ? { winner: 'citizen', reason: 'allMafiaEliminated' } : null,

  // 2) 시민 미션이 승리 목표(설정 missionWinPercent, 기본 100%)에 닿음 → 시민 승리
  ({ missionProgress, settings }) =>
    missionsReached(missionProgress, settings)
      ? { winner: 'citizen', reason: 'missionsComplete' }
      : null,

  // 3) 마피아 승리 (설정에 따라 동수 이상 / 시민 전멸) — 단독 승리형(아옵)이 살아 있으면 아직 아니다(마피아와 1:1이어도 계속)
  ({ aliveByCamp, settings, soloAlive }) => {
    if (soloAlive?.length) return null;
    const mafia = aliveByCamp.mafia ?? 0;
    const citizen = aliveByCamp.citizen ?? 0;
    if (settings?.mafiaWinMode === MAFIA_WIN_MODE.WIPEOUT) {
      return citizen === 0 ? { winner: 'mafia', reason: 'citizensWipedOut' } : null;
    }
    return mafia >= citizen ? { winner: 'mafia', reason: 'parity' } : null;
  },

  // 중립(사이코패스)의 단독 승리는 직업 훅이 game.declareWin으로 선언한다 — 판정 때 이 규칙들보다 먼저 적용
];

export const WIN_REASON_LABEL = Object.freeze({
  allMafiaEliminated: '마피아를 모두 찾아냈어요',
  missionsComplete: '모든 미션을 완료했어요',
  citizensWipedOut: '시민이 전멸했어요',
  parity: '마피아가 시민과 같은 수가 됐어요',
  mafiaLeft: '마피아 전원이 나갔어요',
  debug: '디버그로 강제 종료됐어요',
  psychoEjected: '사이코패스가 투표로 추방되어 혼자 승리했어요',
  sabotage: '사보타주를 제때 막지 못했어요',
  soloSurvivor: '혼자 살아남아 단독 승리했어요',
  loversFinal: '연인이 함께 마지막까지 살아남았어요',
});

/**
 * @param {{ aliveByCamp: Record<string, number>, aliveCount?: number, activeCount?: number, soloAlive?: {id,name}[], loverIds?: string[]|null, missionProgress?: {done:number,total:number}, settings?: object }} input
 * @returns {{ winner: null | 'mafia' | 'citizen' | string, reason: string | null }}
 */
export function checkWin(input) {
  for (const rule of WIN_RULES) {
    const r = rule(input);
    if (r) return r;
  }
  return { winner: null, reason: null };
}

/** 플레이어 목록 → 진영별 전체 인원(생사 무관, 퇴장자는 목록에 없음) */
export function countTotalByCamp(players, getRole) {
  const out = { mafia: 0, citizen: 0 };
  for (const p of players) {
    if (!p.roleId) continue;
    const camp = getRole(p.roleId).countsAs;
    out[camp] = (out[camp] ?? 0) + 1;
  }
  return out;
}

/**
 * 플레이어 목록 → 진영별 생존자 수. 직업의 countsAs 속성만 본다.
 * @param {Array<{alive:boolean, roleId:string}>} players
 * @param {(roleId:string)=>{countsAs:string}} getRole
 */
export function countAliveByCamp(players, getRole) {
  const out = { mafia: 0, citizen: 0 };
  for (const p of players) {
    if (!p.alive || !p.roleId) continue;
    const camp = getRole(p.roleId).countsAs;
    out[camp] = (out[camp] ?? 0) + 1;
  }
  return out;
}
