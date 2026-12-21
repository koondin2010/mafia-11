// 추가 직업: 총잡이(원격 킬·사거리+·쿨타임×2·총격 연출) · 역병의사(킬 1번·시체 감염·전파·발병·사망) · 사이코패스(추방 시 단독 승리)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, RANGE_PRESETS } from '../shared/constants.js';
import { hasLineOfSight } from '../shared/physics.js';
import { Game } from '../server/game.js';
import { assignRoles, getRole, serializeRole } from '../server/roles/index.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(3), log: quietLog(),
  });
  const deaths = [];
  game.on('death', (d) => deaths.push(d));
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = roles[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  return { game, clock, list, deaths };
}
const readyKill = (clock, game) => clock.advance(game.settings.killInitialCooldown * 1000 + 1);
const finishMeeting = (game, clock) => {
  if (game.phase === PHASE.MEETING_DISCUSS) clock.advance(game.settings.discussTime * 1000);
  if (game.phase === PHASE.MEETING_VOTE) clock.advance(game.settings.voteTime * 1000);
  clock.advance(TIMING.MEETING_RESULT_MS);
};

test('배정: 총잡이·역병의사는 마피아팀 자리, 사이코패스는 시민팀 자리에서', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}` }));
  const a = assignRoles(players, { ...DEFAULT_SETTINGS, roleDetail: true, mafiaCount: 2, roleGunner: 1, rolePlague: 1, rolePsycho: 1 }, { rand: seededRand(1) });
  const ids = [...a.values()].sort();
  assert.deepEqual(ids, ['citizen', 'citizen', 'citizen', 'citizen', 'citizen', 'gunner', 'plague', 'psycho']);
  // 마피아 자리가 모자라면 앞에서부터
  const b = assignRoles(players, { ...DEFAULT_SETTINGS, roleDetail: true, mafiaCount: 1, roleGunner: 1, rolePlague: 1 }, { rand: seededRand(1) });
  assert.deepEqual([...b.values()].filter((r) => getRole(r).team === 'mafia'), ['gunner']);
});

test('총잡이: 사거리 +1.5 · 제자리 원격 킬 · 쿨타임 1.5배 · 총격 연출(보이는/들리는 사람)', () => {
  const { game, clock, list: [g, c, c2, far] } = playing({ roles: ['gunner', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  const dist = RANGE_PRESETS.normal + 1.2; // 마피아라면 닿지 않는 거리
  put(g, 44.5, 28.5); put(c, 44.5 + dist, 28.5);
  assert.ok(hasLineOfSight(game.grid, g.x, g.y, c.x, c.y));
  put(c2, 40.5, 28.5); put(far, 5.5, 5.5);
  const gx = g.x;
  assert.equal(game.useAbility(g.id, { id: 'kill', targetId: c.id }).ok, true);
  assert.equal(c.alive, false);
  assert.equal(g.x, gx, '총잡이는 시체 위치로 가지 않는다');
  assert.equal(game.bodies[0].x, c.x);
  const left = g.cooldowns.kill - clock.now();
  assert.equal(left, game.settings.killCooldown * 1500);
  // 스냅샷: 가까운 사람은 좌표 + 거리, 아주 먼 사람은 없음
  const near = game.buildSnapshot(c2).shots;
  assert.equal(near.length, 1); assert.ok(near[0].x1 !== undefined && near[0].d > 0);
  assert.equal(game.buildSnapshot(far).shots, undefined);
  clock.advance(1000); game.tick();
  assert.equal(game.buildSnapshot(c2).shots, undefined, '연출은 잠깐만');
  // 공개 정의: 클라 대상 표시용 rangeBonus·cooldownScale
  const pub = serializeRole(getRole('gunner')).abilities[0];
  assert.equal(pub.rangeBonus, 1.5); assert.equal(pub.cooldownScale, 1.5);
});

test('역병의사: 킬은 한 번 · 시체 감염(표식은 마피아만) · 신고자 감염 → 회의 후 발병 → 다음 회의 때 사망', () => {
  const { game, clock, list: [pd, c, rep, c3, m2], deaths } = playing({ roles: ['plague', 'citizen', 'citizen', 'citizen', 'mafia', 'citizen', 'citizen', 'citizen'], n: 8 });
  readyKill(clock, game);
  put(pd, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(pd.id, { id: 'kill', targetId: c.id }).ok, true);
  const body = game.bodies[0];
  // 감염 (사거리 안 시체)
  clock.advance(1000);
  assert.equal(game.useAbility(pd.id, { id: 'infect', targetId: 'nope' }).reason, 'noTarget');
  assert.equal(game.useAbility(pd.id, { id: 'infect', targetId: body.id }).ok, true);
  clock.advance(1100);
  assert.equal(game.useAbility(pd.id, { id: 'infect', targetId: body.id }).reason, 'invalidTarget', '이미 감염');
  // 두 번째 킬은 불가
  put(c3, 44.5, 29.5);
  clock.advance(game.settings.killCooldown * 1000);
  assert.equal(game.useAbility(pd.id, { id: 'kill', targetId: c3.id }).reason, 'noUses');
  // 표식: 마피아(본인·동료)에게만
  put(rep, body.x / TS + 1, body.y / TS); put(m2, 43.5, 28.5);
  assert.equal(game.buildSnapshot(pd).bodies[0].infected, true);
  assert.equal(game.buildSnapshot(m2).bodies[0].infected, true);
  assert.equal(game.buildSnapshot(rep).bodies[0].infected, undefined);
  // 시민이 신고 → 감염(잠복). 회의 중에는 아직 안 보인다
  assert.equal(game.report(rep.id).ok, true);
  assert.equal(rep.infection.stage, 'incubating');
  finishMeeting(game, clock);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(rep.infection.stage, 'sick');
  assert.equal(game.buildSnapshot(c3).others.find((o) => o.id === rep.id)?.infected ?? 'not-visible', game.buildSnapshot(c3).others.some((o) => o.id === rep.id) ? true : 'not-visible');
  assert.equal(game.buildSnapshot(rep).self.infected, true);
  // 다음 회의(긴급)가 열리는 순간 사망, 회의 정보에 남는다
  clock.advance(game.settings.emergencyCooldown * 1000);
  const r = game.callMeeting('emergency', c3.id);
  assert.equal(r.ok, true);
  assert.equal(rep.alive, false);
  assert.ok(deaths.some((d) => d.playerId === rep.id && d.cause === 'plague'));
  assert.deepEqual(game.meeting.plagueDeathIds, [rep.id]);
});

test('역병의사: 마피아 중 혼자 남으면 킬 제한이 풀려 기본 쿨타임으로 계속', () => {
  const { game, clock, list: [pd, c1, c2, c3] } = playing({ roles: ['plague', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'], n: 7 });
  readyKill(clock, game);
  put(pd, 44.5, 28.5); put(c1, 45.5, 28.5);
  assert.equal(game.useAbility(pd.id, { id: 'kill', targetId: c1.id }).ok, true);
  assert.equal(game.buildSnapshot(pd).self.uses?.kill, undefined, '혼자면 무제한');
  put(c2, pd.x / TS + 1, pd.y / TS);
  assert.equal(game.useAbility(pd.id, { id: 'kill', targetId: c2.id }).reason, 'cooldown');
  clock.advance(game.settings.killCooldown * 1000);
  assert.equal(game.useAbility(pd.id, { id: 'kill', targetId: c2.id }).ok, true);
  assert.ok(c3.alive);
});

test('아옵: 삼키기 사거리 +1타일', () => {
  const pub = serializeRole(getRole('aop')).abilities.find((a) => a.id === 'eat');
  assert.equal(pub.rangeBonus, 1);
});

test('역병: 마피아가 감염 시체를 신고하면 감염되지 않는다 · 역병 사망으로 승패가 나면 회의 대신 GAME_OVER', () => {
  const { game, clock, list: [pd, c, c2, c3] } = playing({ n: 4, roles: ['plague', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(pd, 44.5, 28.5); put(c, 45.5, 28.5);
  game.useAbility(pd.id, { id: 'kill', targetId: c.id });
  clock.advance(1100);
  game.useAbility(pd.id, { id: 'infect', targetId: game.bodies[0].id });
  // 마피아 본인 신고 → 감염 없음
  assert.equal(game.report(pd.id).ok, true);
  assert.equal(pd.infection, null);
  finishMeeting(game, clock);
  // 남은 시민 c2를 직접 감염시켜 발병 상태로(1 마피아 vs 2 시민) → 회의가 열리며 c2 사망 → 동수 → 마피아 승리
  c2.infection = { stage: 'sick' };
  clock.advance(game.settings.emergencyCooldown * 1000);
  const r = game.callMeeting('emergency', c3.id);
  assert.equal(r.gameOver, true);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'mafia');
});

test('사이코패스: 투표로 추방되면 결과 화면 뒤 단독 승리 · 마피아 집계에선 시민', () => {
  const { game, clock, list } = playing({ roles: ['mafia', 'psycho', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const [, psy] = list;
  game.callMeeting('emergency', list[2].id); // 디버그처럼 쿨타임 무시하려면 시간을 보낸다
  if (game.phase !== PHASE.MEETING_DISCUSS) { clock.advance(game.settings.emergencyInitialCooldown * 1000); game.callMeeting('emergency', list[2].id); }
  clock.advance(game.settings.discussTime * 1000);
  for (const p of list) game.vote(p.id, p.id === psy.id ? 'skip' : psy.id);
  clock.advance(TIMING.VOTE_EARLY_END_MS);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  assert.equal(psy.alive, false);
  clock.advance(TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.deepEqual({ ...game.result }, { winner: 'neutral', reason: 'psychoEjected', winnerIds: [psy.id], winnerName: '사이코패스' });
});

test('사이코패스: 킬로 죽으면 승리 아님 · 마피아를 다 잡으면 시민 승리(사이코 패배)', () => {
  const { game, clock, list: [m, psy, c] } = playing({ n: 4, roles: ['mafia', 'psycho', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(psy, 45.5, 28.5);
  game.useAbility(m.id, { id: 'kill', targetId: psy.id });
  assert.equal(game.declaredWin, null);
  assert.equal(game.phase, PHASE.PLAYING); // 1 마피아 vs 2 시민
  // 마피아 추방 → 시민 승리
  game.callMeeting('report', c.id, { bodyId: game.bodies[0].id });
  clock.advance(game.settings.discussTime * 1000);
  for (const p of game.playerList()) if (p.alive) game.vote(p.id, m.id);
  clock.advance(TIMING.VOTE_EARLY_END_MS + TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.GAME_OVER);
  assert.equal(game.result.winner, 'citizen');
  assert.equal(getRole('psycho').team, 'neutral');
});
