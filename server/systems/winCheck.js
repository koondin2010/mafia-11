// 팀(진영) 단위 승패 판정 — 순수 함수.
// 직업 이름은 절대 입력으로 받지 않는다. 진영별 생존자 수와 미션 진행도만 본다.
// 새 진영(예: 중립)의 승리 조건은 WIN_RULES에 규칙 함수를 하나 추가하면 된다.
import { MAFIA_WIN_MODE } from '../../shared/constants.js';

/**
 * 승리 규칙 목록. 위에서부터 순서대로 검사하고 처음으로 결과를 낸 규칙이 이긴다.
 * 각 규칙: (input) => { winner, reason } | null
 */
export const WIN_RULES = [
  // 1) 마피아 전원 제거 → 시민 승리
  ({ aliveByCamp }) =>
    (aliveByCamp.mafia ?? 0) === 0 ? { winner: 'citizen', reason: 'allMafiaEliminated' } : null,

  // 2) 시민 미션 전부 완료 → 시민 승리
  ({ missionProgress }) =>
    missionProgress && missionProgress.total > 0 && missionProgress.done >= missionProgress.total
      ? { winner: 'citizen', reason: 'missionsComplete' }
      : null,

  // 3) 마피아 승리 (설정에 따라 동수 이상 / 시민 전멸)
  ({ aliveByCamp, settings }) => {
    const mafia = aliveByCamp.mafia ?? 0;
    const citizen = aliveByCamp.citizen ?? 0;
    if (settings?.mafiaWinMode === MAFIA_WIN_MODE.WIPEOUT) {
      return citizen === 0 ? { winner: 'mafia', reason: 'citizensWipedOut' } : null;
    }
    return mafia >= citizen ? { winner: 'mafia', reason: 'parity' } : null;
  },

  // (미래) 중립 진영 규칙은 여기에 추가
];

export const WIN_REASON_LABEL = Object.freeze({
  allMafiaEliminated: '마피아가 모두 제거되었습니다.',
  missionsComplete: '시민이 모든 미션을 완료했습니다.',
  citizensWipedOut: '시민이 모두 제거되었습니다.',
  parity: '마피아 수가 시민 수와 같아졌습니다.',
  debug: '디버그로 강제 종료되었습니다.',
});

/**
 * @param {{ aliveByCamp: Record<string, number>, missionProgress?: {done:number,total:number}, settings?: object }} input
 * @returns {{ winner: null | 'mafia' | 'citizen' | string, reason: string | null }}
 */
export function checkWin(input) {
  for (const rule of WIN_RULES) {
    const r = rule(input);
    if (r) return r;
  }
  return { winner: null, reason: null };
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
