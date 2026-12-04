// 투표 집계 — 순수 함수. 직업 ID를 모른다: 가중치(직업 voteWeight 속성)는 부르는 쪽이 넘긴다.
// 규칙
//  - 산 사람의 표만 센다. 대상도 산 사람이거나 'skip'이어야 한다. 미투표/기권은 집계에서 빠진다(스킵으로 세지 않음).
//  - 후보별 가중 득표 합. 스킵은 별도 버킷.
//  - 최다 득표 후보가 "유일"하고 그 득표가 스킵 버킷보다 "엄격히" 많을 때만 추방.
//    동률 → 'tie', 스킵 ≥ 최다 → 'skip', 표가 하나도 없으면 → 'none'

/**
 * @param {{ votes: Map<string,string>|Record<string,string>, weights?: Record<string,number>, aliveIds: Iterable<string> }} input
 * @returns {{ ejectedId: string|null, reason: 'majority'|'tie'|'skip'|'none', tally: Record<string,number>, skip: number, voteMap: Record<string,string> }}
 */
export function tallyVotes({ votes, weights = {}, aliveIds }) {
  const alive = new Set(aliveIds);
  const entries = votes instanceof Map ? [...votes.entries()] : Object.entries(votes ?? {});
  const tally = {};
  const voteMap = {};
  let skip = 0;
  let any = false;
  for (const [voter, target] of entries) {
    if (!alive.has(voter)) continue;
    const w = weights[voter] ?? 1;
    if (target === 'skip') { skip += w; voteMap[voter] = 'skip'; any = true; continue; }
    if (!alive.has(target)) continue;
    tally[target] = (tally[target] ?? 0) + w;
    voteMap[voter] = target;
    any = true;
  }
  if (!any) return { ejectedId: null, reason: 'none', tally, skip, voteMap };
  let max = -Infinity;
  let top = [];
  for (const [id, n] of Object.entries(tally)) {
    if (n > max) { max = n; top = [id]; } else if (n === max) top.push(id);
  }
  if (!top.length || max <= skip) return { ejectedId: null, reason: 'skip', tally, skip, voteMap };
  if (top.length > 1) return { ejectedId: null, reason: 'tie', tally, skip, voteMap };
  return { ejectedId: top[0], reason: 'majority', tally, skip, voteMap };
}
