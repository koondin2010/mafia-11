// 역병 감염 — 시체 표식과 플레이어 상태만 본다(직업 ID로 분기하지 않는다).
//   ① 시체 감염: 능력(target 'nearbyBody')이 infectBody(body, by) → body.infection = { team }
//      표식은 감염시킨 팀에게만 보인다(infectionVisibleTo — 스냅샷 bodies[].infected)
//   ② 전파: 감염된 시체를 "다른 팀" 플레이어가 신고하면 그 신고자가 잠복 감염(stage 'incubating')
//   ③ 발병: 그 회의가 끝나 PLAYING으로 돌아오면 stage 'sick' → 모두에게 초록 연출(스냅샷 infected)
//   ④ 사망: 다음 회의가 열리는 순간(신고·긴급 무관) 발병자는 쓰러진다(시체 없음, cause 'plague')
//      → 회의 화면에 "역병으로 쓰러졌어요" 안내. 그 사망으로 승패가 나면 회의 대신 GAME_OVER
import { callRoleHook } from '../roles/index.js';
import { killPlayer } from './kill.js';

export function infectBody(game, body, by) {
  if (!body || body.infection) return { ok: false, reason: 'invalidTarget' };
  body.infection = { team: game.getRoleOf(by)?.team ?? null, by: by.id };
  return { ok: true };
}

/** 이 시체의 감염 표식을 viewer가 볼 수 있나 — 감염시킨 팀 + 직업 속성 seesInfection(장의사) */
export function infectionVisibleTo(game, viewer, body) {
  if (!body.infection) return false;
  const role = game.getRoleOf(viewer);
  return role?.team === body.infection.team || !!role?.seesInfection;
}

/** ④ 회의가 열리기 직전: 발병자 사망. 반환 = 죽은 플레이어 목록 */
export function plagueDeaths(game) {
  const dead = [];
  for (const p of game.players.values()) {
    if (!p.alive || p.infection?.stage !== 'sick') continue;
    killPlayer(game, p, { createBody: false, cause: 'plague' });
    dead.push(p);
  }
  for (const p of dead) callRoleHook(p.roleId, 'onDeath', game.ctxFor(p, { killer: null, cause: 'plague' }));
  return dead;
}

/** ② 회의 시작: 감염된 시체를 다른 팀이 신고했으면 신고자 잠복 감염 */
export function spreadOnReport(game, callerId, bodyId) {
  const body = bodyId ? game.bodies.find((b) => b.id === bodyId) : null;
  const caller = game.getPlayer(callerId);
  if (!body?.infection || !caller?.alive || caller.infection) return false;
  if (game.getRoleOf(caller)?.team === body.infection.team) return false;
  caller.infection = { stage: 'incubating' };
  return true;
}

/** ③ 회의가 끝나 PLAYING 복귀: 잠복 → 발병 */
export function advanceInfections(game) {
  for (const p of game.players.values()) {
    if (p.alive && p.infection?.stage === 'incubating') p.infection.stage = 'sick';
  }
}

export const isSick = (p) => p.alive && p.infection?.stage === 'sick';
