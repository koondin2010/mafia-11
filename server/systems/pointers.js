// 화살표(pointer) — 능력이 본인에게만 띄우는 방향 화살표. 직업 ID로 분기하지 않는다: 능력 use가 setPointer를 부른다.
//   p.pointers = { key: { kind:'body', bodyId } | { kind:'player', playerId } | { kind:'points', points:[{x,y}], until } }
//   - body: 그 시체 위치(시체가 사라지면 화살표도 끝 → onEnd)
//   - player: 그 사람 위치(죽으면 그 사람의 시체, 시체도 없으면 숨김 — 끝나지는 않는다)
//   - points: 고정 위치 몇 개, until까지(영매사 유령 위치)
//   스냅샷 self.pointers = [{ k: key, x, y, kind:'body'|'player'|'ghost' }] — 본인에게만.
//   능력 대기(waiting): 화살표가 끝날 때까지 그 능력의 쿨타임이 돌지 않는다(장의사 추적 — 조사하면 다시 돈다).

/** @param {object} ptr { kind, bodyId?|playerId?|points?, until?, onEndCooldown?: { abilityId, ms } } */
export function setPointer(player, key, ptr) {
  (player.pointers ??= {})[key] = ptr;
}

export function clearPointer(player, key) {
  if (player.pointers) delete player.pointers[key];
}

/** 능력을 "대기"로: 쿨타임 대신 화살표가 끝나기를 기다린다 */
export function setWaiting(player, abilityId, on) {
  player.waiting ??= {};
  if (on) { player.waiting[abilityId] = true; delete player.cooldowns[abilityId]; }
  else delete player.waiting[abilityId];
}

/** 화살표가 끝나면(시체 조사·시체 사라짐): 대기 중이던 능력의 쿨타임을 시작한다 */
export function endPointer(game, player, key, now = game.now()) {
  const ptr = player.pointers?.[key];
  if (!ptr) return;
  clearPointer(player, key);
  const cd = ptr.onEndCooldown;
  if (cd) {
    setWaiting(player, cd.abilityId, false);
    player.cooldowns[cd.abilityId] = (game.cooldownPausedAt ?? now) + cd.ms / game.timeScale;
  }
}

/** 틱(PLAYING) · 회의 뒤: 대상이 사라진 화살표를 끝낸다 */
export function tickPointers(game, now) {
  for (const p of game.players.values()) {
    if (!p.pointers) continue;
    for (const [key, ptr] of Object.entries(p.pointers)) {
      if (ptr.kind === 'body' && !game.bodies.some((b) => b.id === ptr.bodyId)) endPointer(game, p, key, now);
      else if (ptr.kind === 'points' && now >= ptr.until) endPointer(game, p, key, now);
      else if (ptr.kind === 'player' && !game.getPlayer(ptr.playerId)) endPointer(game, p, key, now);
    }
  }
}

/** 시체를 조사했을 때(장의사 조사): 그 시체를 가리키던 화살표를 끝낸다 */
export function endPointersToBody(game, player, bodyId, now = game.now()) {
  for (const [key, ptr] of Object.entries(player.pointers ?? {})) if (ptr.kind === 'body' && ptr.bodyId === bodyId) endPointer(game, player, key, now);
}

/** 스냅샷용 — 본인 화면의 화살표 목표(px). 죽었거나 배 속이면 없음 */
export function pointersFor(game, viewer, now) {
  if (!viewer.pointers || !viewer.alive || viewer.eatenBy) return null;
  const out = [];
  const r = (v) => Math.round(v);
  for (const [k, ptr] of Object.entries(viewer.pointers)) {
    if (ptr.kind === 'body') {
      const b = game.bodies.find((x) => x.id === ptr.bodyId);
      if (b) out.push({ k, kind: 'body', x: r(b.x), y: r(b.y) });
    } else if (ptr.kind === 'player') {
      const t = game.getPlayer(ptr.playerId);
      if (!t) continue;
      if (t.alive && !t.eatenBy) out.push({ k, kind: 'player', id: t.id, x: r(t.x), y: r(t.y) }); // id: 내가 찍은 사람(본인이 이미 앎) — 대상 표시 targetHint 'pointed'
      else if (!t.alive) {
        const b = game.bodies.find((x) => x.playerId === t.id);
        if (b) out.push({ k, kind: 'body', x: r(b.x), y: r(b.y) });
      }
    } else if (ptr.kind === 'points' && now < ptr.until) {
      for (const pt of ptr.points) out.push({ k, kind: 'ghost', x: r(pt.x), y: r(pt.y) });
    }
  }
  return out.length ? out : null;
}
