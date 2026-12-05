// 7단계 직업: 장의사(시체 조사·감염 표식) · 정치인(추방 면제) · 영매사(유령 수) · 스파이(추가 미션·황금 칼 해금) · 군기반장(표식·음소거)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C } from '../shared/constants.js';
import { getMission } from '../shared/theme.js';
import { Game } from '../server/game.js';
import { getMissionType } from '../server/missions/index.js';
import { serializeRole, getRole, assignRoles } from '../server/roles/index.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, ...settings }, clock, rand: seededRand(5), log: quietLog(),
  });
  const inbox = new Map();
  const events = [];
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(msg); });
  game.on('meetingResult', (d) => events.push(d));
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = roles[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  const last = (id, pred) => [...(inbox.get(id) ?? [])].reverse().find(pred);
  return { game, clock, list, inbox, last, events };
}
const readyKill = (clock, game) => clock.advance(game.settings.killInitialCooldown * 1000 + 1);
const toResult = (game, clock) => {
  if (game.phase === PHASE.MEETING_DISCUSS) clock.advance(game.settings.discussTime * 1000);
  if (game.phase === PHASE.MEETING_VOTE) clock.advance(TIMING.VOTE_EARLY_END_MS);
};

test('배정: 스파이·군기반장은 마피아 자리, 장의사·정치인·영매사는 시민 자리', () => {
  const players = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}` }));
  const a = assignRoles(players, { ...DEFAULT_SETTINGS, mafiaCount: 2, roleSpy: 1, roleDisciplinarian: 1, roleUndertaker: 1, rolePolitician: 1, roleMedium: 1 }, { rand: seededRand(1) });
  assert.deepEqual([...a.values()].sort(), ['citizen', 'citizen', 'disciplinarian', 'medium', 'politician', 'spy', 'undertaker'].concat(['citizen', 'citizen']).sort());
});

test('정치인: 최다 득표여도 추방되지 않음 → immune + 남은 마피아 수', () => {
  const { game, clock, list, events } = playing({ settings: { emergencyInitialCooldown: 0 }, roles: ['mafia', 'politician', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const e = game.map.emergency;
  put(list[2], e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(list[2].id).ok, true);
  clock.advance(game.settings.discussTime * 1000);
  for (const p of list) game.vote(p.id, list[1].id);
  toResult(game, clock);
  const r = events.at(-1).result;
  assert.equal(r.ejectedId, null);
  assert.equal(r.reason, 'immune');
  assert.deepEqual(r.immune, { id: list[1].id, roleName: '정치인' });
  assert.equal(r.mafiaLeft, 1);
  assert.equal(list[1].alive, true);
});

test('장의사: 시체 조사 → 본인에게만 직업 + 감염 여부, 감염 표식이 스냅샷에 보인다, 같은 시체는 다시 못 함', () => {
  const { game, clock, list: [pl, u, v, c], last } = playing({ roles: ['plague', 'undertaker', 'mafia', 'citizen', 'citizen', 'citizen'] });
  readyKill(clock, game);
  put(pl, 44.5, 28.5); put(c, 45.5, 28.5); put(u, 47.5, 28.5); put(v, 5.5, 5.5);
  assert.equal(game.useAbility(pl.id, { id: 'kill', targetId: c.id }).ok, true);
  const body = game.bodies[0];
  clock.advance(1100);
  assert.equal(game.useAbility(pl.id, { id: 'infect', targetId: body.id }).ok, true);
  const snap = game.buildSnapshot(u);
  assert.equal(snap.bodies.find((b) => b.id === body.id)?.infected, true, '장의사는 감염 표식을 본다');
  clock.advance(10000);
  put(u, body.x / TS + 1, body.y / TS);
  assert.equal(game.useAbility(u.id, { id: 'autopsy', targetId: body.id }).ok, true);
  const res = last(u.id, (m) => m.t === S2C.ABILITY_RESULT && m.ability === 'autopsy');
  assert.equal(res.roleName, '시민');
  assert.equal(res.infected, true);
  clock.advance(16000);
  assert.equal(game.useAbility(u.id, { id: 'autopsy', targetId: body.id }).reason, 'invalidTarget');
});

test('영매사: 시작 30초 쿨타임 · 유령 수를 본인에게만', () => {
  const { game, clock, list: [m, md, c], last } = playing({ roles: ['mafia', 'medium', 'citizen', 'citizen', 'citizen', 'citizen'] });
  assert.equal(game.useAbility(md.id, { id: 'seance' }).reason, 'cooldown');
  readyKill(clock, game);
  put(m, 44.5, 28.5); put(c, 45.5, 28.5); put(md, 5.5, 5.5);
  assert.equal(game.useAbility(m.id, { id: 'kill', targetId: c.id }).ok, true);
  clock.advance(30000);
  assert.equal(game.useAbility(md.id, { id: 'seance' }).ok, true);
  assert.equal(last(md.id, (x) => x.ability === 'seance').ghosts, 1);
  assert.equal(game.useAbility(md.id, { id: 'seance' }).reason, 'cooldown');
  assert.equal(md.cooldowns.seance - game.now(), 30000);
});

test('스파이: 가짜 미션 +2 · 처음엔 킬 잠김 · 가짜 미션을 다 끝내면 쿨타임 절반 황금 칼', () => {
  const { game, clock, list: [s, c], last } = playing({ settings: { missionsPerPlayer: 4 }, roles: ['spy', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
  assert.equal(s.missions.length, 6);
  assert.ok(s.missions.every((e) => e.fake));
  assert.equal(serializeRole(getRole('spy')).abilities[0].locked, true);
  readyKill(clock, game);
  put(s, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(s.id, { id: 'kill', targetId: c.id }).reason, 'locked');
  for (const e of s.missions) {
    while (e.stepIndex < getMission(e.missionId).steps.length) {
      const st = game.map.objects.find((o) => o.stationId === `${e.missionId}:${e.stepIndex}`);
      s.x = st.x * TS; s.y = st.y * TS;
      assert.equal(game.startMission(s.id, { missionId: e.missionId }).ok, true);
      const pz = last(s.id, (m) => m.t === S2C.MISSION_PUZZLE);
      const step = getMission(e.missionId).steps[e.stepIndex];
      clock.advance(getMissionType(step.type).minMs(step.params) + 1);
      const ans = pz.type === 'hold' ? { held: true } : pz.type === 'code' ? { code: pz.puzzle.code } : { pairs: Array.from({ length: pz.puzzle.count }, (_, i) => [i, pz.puzzle.right.indexOf(i)]) };
      assert.equal(game.submitMission(s.id, { answer: ans }).ok, true);
    }
  }
  assert.ok(last(s.id, (m) => m.ability === 'unlock'));
  assert.deepEqual(game.buildSnapshot(s).self.unlocked, ['kill']);
  clock.advance(5001);
  put(s, 44.5, 28.5); put(c, 45.5, 28.5);
  assert.equal(game.useAbility(s.id, { id: 'kill', targetId: c.id }).ok, true);
  assert.equal(s.cooldowns.kill - game.now(), game.settings.killCooldown * 500);
});

test('군기반장: 표식은 본인·유령만 봄 · 최신 대상으로 옮겨감 · 이미 표식 대상 불가 · 회의 중 음소거 · 회의 끝나면 해제', () => {
  const { game, clock, list: [d, a, b, c] } = playing({ settings: { emergencyInitialCooldown: 0 }, roles: ['disciplinarian', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'] });
  clock.advance(15001);
  put(d, 44.5, 28.5); put(a, 45.5, 28.5); put(b, 46, 28.5); put(c, 45, 29.5);
  assert.equal(game.useAbility(d.id, { id: 'discipline', targetId: a.id }).ok, true);
  assert.equal(game.buildSnapshot(d).others.find((o) => o.id === a.id).mark, 'discipline');
  assert.equal(game.buildSnapshot(b).others.find((o) => o.id === a.id).mark, undefined, '다른 승무원은 못 본다');
  clock.advance(25001);
  assert.equal(game.useAbility(d.id, { id: 'discipline', targetId: a.id }).reason, 'invalidTarget');
  assert.equal(game.useAbility(d.id, { id: 'discipline', targetId: b.id }).ok, true);
  assert.equal(game.marks.has(a.id), false, '이전 대상 표식은 사라진다');
  assert.equal(game.marks.has(b.id), true);
  const e = game.map.emergency;
  put(c, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c.id).ok, true);
  assert.equal(game.isMuted(b.id), true);
  assert.equal(game.isMuted(a.id), false);
  clock.advance(game.settings.discussTime * 1000 + game.settings.voteTime * 1000 + TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.equal(game.isMuted(b.id), false);
  assert.equal(game.marks.size, 0);
});
