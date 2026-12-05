// 표식(mark) — 직업 능력이 다른 플레이어에게 붙이는 숨은 표시. 직업 ID로 분기하지 않는다.
//   game.marks: Map<targetId, { kind, by, mutes, setAt }>
//   · 표식은 붙인 사람(by)과 유령에게만 보인다(marksVisibleTo — 스냅샷 others[].mark · self.mark 없음 · meetingStart.marks)
//   · 한 사람(by)은 같은 종류의 표식을 하나만 유지한다: 새로 붙이면 이전 대상의 표식은 사라진다
//   · mutes: true면 회의 동안 그 사람의 채팅이 막힌다(isMuted) — 본인에게는 meetingStart.muted로만 알린다
//   · 회의가 끝나 PLAYING으로 돌아오면 전부 지운다(clearMarks — "다음 회의까지 유지")

export function setMark(game, by, target, { kind, mutes = false }) {
  for (const [tid, mk] of game.marks) if (mk.by === by.id && mk.kind === kind) game.marks.delete(tid);
  game.marks.set(target.id, { kind, by: by.id, mutes, setAt: game.now() });
  return { ok: true };
}

export function hasMark(game, targetId, kind = null) {
  const mk = game.marks.get(targetId);
  return !!mk && (!kind || mk.kind === kind);
}

/** viewer가 target의 표식을 볼 수 있으면 표식 종류, 아니면 null */
export function markVisibleTo(game, viewer, targetId) {
  const mk = game.marks.get(targetId);
  if (!mk) return null;
  if (!viewer.alive || mk.by === viewer.id) return mk.kind;
  return null;
}

/** 회의 중 채팅 금지인가 (산 사람만 해당) */
export function isMuted(game, playerId) {
  const p = game.getPlayer(playerId);
  return !!p?.alive && !!game.marks.get(playerId)?.mutes;
}

export function clearMarks(game) {
  game.marks.clear();
}

/** 사망하면 그 사람의 표식은 의미가 없다 */
export function dropMark(game, playerId) {
  game.marks.delete(playerId);
}
