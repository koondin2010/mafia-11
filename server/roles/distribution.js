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
 *  counts: 방 설정으로 정한 진영별 특수 직업 인원 { citizen: [{ roleId, count }] } — 먼저 채운다(자리가 모자라면 앞에서부터).
 *  그다음 구성표의 special(minPlayers), 남은 자리는 filler.
 * @param {{ playerCount:number, slots: Record<string, number>, counts?: Record<string, {roleId:string,count:number}[]> }} p
 */
export function buildRoleList({ playerCount, slots, counts = {} }, table = DISTRIBUTION_TABLE) {
  const list = [];
  for (const [camp, count] of Object.entries(slots)) {
    const conf = table[camp];
    if (!conf) throw new Error(`구성표에 없는 진영: ${camp}`);
    const camps = [];
    for (const { roleId, count: c } of counts[camp] ?? []) {
      for (let i = 0; i < c && camps.length < count; i++) camps.push(roleId);
    }
    for (const s of conf.special) {
      if (camps.length >= count) break;
      if (playerCount >= (s.minPlayers ?? 0)) camps.push(s.roleId);
    }
    while (camps.length < count) camps.push(conf.filler);
    list.push(...camps);
  }
  return list;
}
