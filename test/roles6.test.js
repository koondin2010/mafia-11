// 사이코소시오패스(중립 둘): 처음엔 무능력(추적 버튼 잠김) → 가짜 미션 다 하면 상대 공개·화살표·킬 → 상대만 죽일 수 있음 → 죽이면 사이코패스
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, S2C } from '../shared/constants.js';
import { getMission } from '../shared/theme.js';
import { Game } from '../server/game.js';
import { getMissionType } from '../server/missions/index.js';
import { serializeRole, getRole, assignRoles, randomRoleCounts } from '../server/roles/index.js';
import { fakeClock, quietLog, seededRand, answerFor, answerWaitMs } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing(roles, settings = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: roles.map((_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(5), log: quietLog(),
  });
  const inbox = new Map();
  const changed = [];
  game.on('private', ({ playerId, msg }) => { if (!inbox.has(playerId)) inbox.set(playerId, []); inbox.get(playerId).push(msg); });
  game.on('roleChanged', (e) => changed.push(e.playerId));
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = roles[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  const last = (id, pred) => [...(inbox.get(id) ?? [])].reverse().find(pred);
  return { game, clock, list, last, changed };
}

function finishFake(game, clock, p, last) {
  for (const e of p.missions) {
    while (e.stepIndex < getMission(e.missionId).steps.length) {
      const st = game.map.objects.find((o) => o.stationId === `${e.missionId}:${e.stepIndex}`);
      p.x = st.x * TS; p.y = st.y * TS;
      assert.equal(game.startMission(p.id, { missionId: e.missionId }).ok, true);
      const pz = last(p.id, (m) => m.t === S2C.MISSION_PUZZLE);
      const step = getMission(e.missionId).steps[e.stepIndex];
      const ans = answerFor(pz.type, pz.puzzle);
      clock.advance(answerWaitMs(ans, getMissionType(step.type).minMs(step.params)));
      assert.equal(game.submitMission(p.id, { answer: ans }).ok, true);
    }
  }
}

test('배정: 켜면 시민 자리에 둘 · 사이코패스 설정은 무시 · 기본 모드도 둘', () => {
  const players = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}` }));
  for (const roleDetail of [true, false]) {
    const a = assignRoles(players, { ...DEFAULT_SETTINGS, roleDetail, mafiaCount: 2, rolePsycho: 1, rolePsychoSocio: true }, { rand: seededRand(3) });
    const ids = [...a.values()];
    assert.equal(ids.filter((r) => r === 'psychosocio').length, 2);
    assert.equal(ids.filter((r) => r === 'psycho').length, 0);
  }
  const off = randomRoleCounts({ ...DEFAULT_SETTINGS, rolePsycho: 1, rolePsychoSocio: false }, { mafia: 1, citizen: 5 }, seededRand(1));
  assert.ok(off.citizen.some((e) => e.roleId === 'psycho'));
  assert.ok(!off.citizen.some((e) => e.roleId === 'psychosocio'));
  const ab = serializeRole(getRole('psychosocio')).abilities[0];
  assert.equal(ab.locked, true); assert.equal(ab.showLocked, true); assert.equal(ab.lockedName, '추적'); assert.equal(ab.targetHint, 'pointed');
});

test('가짜 미션 전 = 잠김 · 다 하면 상대 공개 + 화살표 · 상대만 킬 · 죽이면 사이코패스', () => {
  const { game, clock, list: [a, b, c], last, changed } = playing(['psychosocio', 'psychosocio', 'citizen', 'citizen', 'mafia']);
  clock.advance(game.settings.killInitialCooldown * 1000 + 1);
  put(a, 44.5, 28.5); put(b, 45.5, 28.5);
  assert.equal(game.useAbility(a.id, { id: 'kill', targetId: b.id }).reason, 'locked');
  finishFake(game, clock, a, last);
  const r = last(a.id, (m) => m.ability === 'rival');
  assert.equal(r.targetId, b.id); assert.equal(r.name, 'p1');
  assert.deepEqual(game.buildSnapshot(a).self.unlocked, ['kill']);
  clock.advance(3001);
  put(a, 44.5, 28.5); put(b, 45.5, 28.5); put(c, 44.5, 29.5);
  const ptr = game.buildSnapshot(a).self.pointers;
  assert.equal(ptr[0].id, b.id, '화살표가 상대를 가리킨다');
  assert.equal(game.useAbility(a.id, { id: 'kill', targetId: c.id }).ok, false, '다른 사람은 못 죽임');
  assert.equal(game.useAbility(a.id, { id: 'kill', targetId: b.id }).ok, true);
  assert.equal(b.alive, false);
  assert.equal(a.roleId, 'psycho');
  assert.deepEqual(changed, [a.id]);
  assert.equal(a.pointers, undefined);
  assert.equal(game.phase, PHASE.PLAYING, '게임은 계속');
});

test('상대를 죽이기 전 추방되면 그냥 죽음(승리 훅 없음) · 사이코패스가 된 뒤엔 추방 승리 훅', () => {
  assert.equal(getRole('psychosocio').hooks.onDeath, undefined);
  assert.equal(typeof getRole('psycho').hooks.onDeath, 'function');
  assert.equal(getRole('psychosocio').countsAs, 'citizen');
});
