// 직업 구성표 — 인원수별로 어떤 직업이 몇 개 들어갈지 "데이터"로 정의한다.
// 진영마다:
//   filler  : 특수 직업을 채우고 남은 자리를 채울 기본 직업
//   special : 조건(minPlayers)을 만족하면 filler 한 자리를 대체할 특수 직업들 (위에서부터)
// 예) citizen.special = [{ roleId: 'police', minPlayers: 6 }]
//     → 6명 이상이면 시민 중 한 명이 경찰이 된다.
export const DISTRIBUTION_TABLE = Object.freeze({
  mafia: { filler: 'mafia', special: [] },
  citizen: { filler: 'citizen', special: [] },
});

/**
 * 진영별 자리 수 → 직업 ID 목록
 * @param {{ playerCount:number, slots: Record<string, number> }} p
 */
export function buildRoleList({ playerCount, slots }, table = DISTRIBUTION_TABLE) {
  const list = [];
  for (const [camp, count] of Object.entries(slots)) {
    const conf = table[camp];
    if (!conf) throw new Error(`구성표에 없는 진영: ${camp}`);
    const camps = [];
    for (const s of conf.special) {
      if (camps.length >= count) break;
      if (playerCount >= (s.minPlayers ?? 0)) camps.push(s.roleId);
    }
    while (camps.length < count) camps.push(conf.filler);
    list.push(...camps);
  }
  return list;
}
