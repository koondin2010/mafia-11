import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignRoles, getRole, listRoles, validateRoleDef, registerRole, getVisibleRoleInfo, serializeRole, hasRole,
} from '../server/roles/index.js';
import { buildRoleList } from '../server/roles/distribution.js';
import { resolveMafiaCount } from '../server/settings.js';
import { DEFAULT_SETTINGS } from '../shared/constants.js';
import examplePolice from '../server/roles/_example_police.js';
import { Lobby } from '../server/lobby.js';
import { setupRoom, seededRand } from './_helpers.js';

const players = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }));
const count = (map, roleId) => [...map.values()].filter((r) => r === roleId).length;

/* ───── 레지스트리 ───── */

test('레지스트리: 기본 직업 19개 등록, 샘플 경찰은 미등록', () => {
  assert.deepEqual(listRoles().map((r) => r.id).sort(), ['aop', 'bomber', 'citizen', 'detective', 'disciplinarian', 'goose', 'gunner', 'mafia', 'mechanic', 'medium', 'plague', 'politician', 'psycho', 'psychosocio', 'sniper', 'spy', 'stalker', 'undertaker', 'vigilante', 'whistleblower']);
  assert.equal(hasRole('police'), false);
  assert.equal(getRole('mafia').team, 'mafia');
  assert.throws(() => getRole('nope'));
});

test('스키마 검증: 필수 필드 누락/잘못된 값은 에러', () => {
  const ok = { ...examplePolice, id: 'tmpok' };
  assert.doesNotThrow(() => validateRoleDef(ok));
  for (const broken of [
    { ...ok, name: undefined },
    { ...ok, team: 'pirates' },
    { ...ok, countsAs: undefined },
    { ...ok, color: 'red' },
    { ...ok, hasMissions: 'yes' },
    { ...ok, abilities: [{ ...ok.abilities[0], canUse: undefined }] },
    { ...ok, abilities: [{ ...ok.abilities[0], key: 'QQ' }] },
    { ...ok, hooks: { onSomethingWeird() {} } },
  ]) {
    assert.throws(() => validateRoleDef(broken), /\[roles\]/);
  }
});

test('샘플 경찰 정의는 유효하다 (등록만 하면 바로 쓸 수 있음)', () => {
  assert.doesNotThrow(() => validateRoleDef(examplePolice));
});

test('중복 등록 거부', () => {
  assert.throws(() => registerRole(getRole('mafia')), /중복/);
});

test('serializeRole: 함수가 빠진 공개 정의', () => {
  const s = serializeRole(getRole('mafia'));
  assert.equal(s.abilities[0].id, 'kill');
  assert.equal(s.abilities[0].key, 'Q');
  assert.equal(JSON.stringify(s).includes('canUse'), false);
  assert.equal(typeof s.abilities[0].use, 'undefined');
});

/* ───── 배정 ───── */

test('마피아 수: 자동 표 + 항상 절반 미만', () => {
  for (let n = 4; n <= 15; n++) {
    const auto = resolveMafiaCount(n, 0);
    assert.ok(auto >= 1 && auto * 2 < n, `n=${n} auto=${auto}`);
    for (let manual = 1; manual <= 7; manual++) {
      const m = resolveMafiaCount(n, manual);
      assert.ok(m >= 1 && m * 2 < n, `n=${n} manual=${manual} → ${m}`);
    }
  }
  assert.equal(resolveMafiaCount(4, 0), 1);
  assert.equal(resolveMafiaCount(8, 0), 2);
  assert.equal(resolveMafiaCount(15, 0), 3);
  assert.equal(resolveMafiaCount(4, 3), 1); // 4명에 3마피아 요청 → 1로 보정
});

test('인원별 구성: 모두에게 직업, 마피아 N + 나머지 시민', () => {
  for (let n = 4; n <= 15; n++) {
    const map = assignRoles(players(n), { ...DEFAULT_SETTINGS, roleDetail: true });
    assert.equal(map.size, n);
    const m = resolveMafiaCount(n, 0);
    assert.equal(count(map, 'mafia'), m);
    assert.equal(count(map, 'citizen'), n - m);
  }
});

test('수동 마피아 수 반영', () => {
  const map = assignRoles(players(10), { ...DEFAULT_SETTINGS, roleDetail: true, mafiaCount: 4 });
  assert.equal(count(map, 'mafia'), 4);
});

test('랜덤성: 여러 번 돌리면 모든 자리가 한 번 이상 마피아가 된다', () => {
  const seen = new Set();
  for (let i = 0; i < 300; i++) {
    for (const [pid, r] of assignRoles(players(6), { ...DEFAULT_SETTINGS, roleDetail: true })) if (r === 'mafia') seen.add(pid);
  }
  assert.equal(seen.size, 6);
});

test('구성표(데이터)만 바꿔서 특수 직업을 끼워 넣을 수 있다', () => {
  const table = {
    mafia: { filler: 'mafia', special: [] },
    citizen: { filler: 'citizen', special: [{ roleId: 'police', minPlayers: 6 }] },
  };
  assert.deepEqual(buildRoleList({ playerCount: 5, slots: { mafia: 1, citizen: 4 } }, table).filter((r) => r === 'police'), []);
  assert.deepEqual(buildRoleList({ playerCount: 6, slots: { mafia: 1, citizen: 5 } }, table).filter((r) => r === 'police'), ['police']);
  // 등록되지 않은 직업이 구성표에 있으면 배정 단계에서 막힌다
  assert.throws(() => assignRoles(players(6), { ...DEFAULT_SETTINGS, roleDetail: true }, { table }), /등록되지 않은/);
});

/* ───── 정보 노출 ───── */

test('getVisibleRoleInfo 규칙표', () => {
  const m1 = { id: 'm1', roleId: 'mafia' };
  const m2 = { id: 'm2', roleId: 'mafia' };
  const c1 = { id: 'c1', roleId: 'citizen' };
  const c2 = { id: 'c2', roleId: 'citizen' };
  assert.equal(getVisibleRoleInfo(c1, c1).id, 'citizen'); // 본인
  assert.equal(getVisibleRoleInfo(c1, c2), null); // 시민끼리 안 보임
  assert.equal(getVisibleRoleInfo(c1, m1), null); // 시민은 마피아 못 봄
  assert.equal(getVisibleRoleInfo(m1, m2).id, 'mafia'); // 마피아 동료
  assert.equal(getVisibleRoleInfo(m1, c1), null); // 마피아도 시민 직업은 못 봄
  assert.equal(getVisibleRoleInfo(c1, m1, { revealAll: true }).id, 'mafia'); // 게임 종료
  assert.equal(getVisibleRoleInfo(null, m1), null);
});

/** 메시지 트리 안의 모든 직업 정보 객체(team 필드 보유)를 찾는다 */
function findRoleObjects(node, out = [], parent = null) {
  if (Array.isArray(node)) node.forEach((x) => findRoleObjects(x, out, parent));
  else if (node && typeof node === 'object') {
    if (typeof node.team === 'string') out.push({ role: node, owner: parent });
    for (const [k, v] of Object.entries(node)) findRoleObjects(v, out, k === 'role' ? node : parent);
  }
  return out;
}

test('누수 없음: 실제 로비 흐름에서 시민은 자기 직업만, 마피아는 동료까지만 받는다', () => {
  const { lobby, clients, host, clock } = setupRoom(Lobby, 8, { rand: seededRand(7) });
  clients.forEach((c) => c.clear());
  lobby.handle(host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(12_000); // ROLE_REVEAL → PLAYING
  const game = lobby.roomOf(host).game;
  const mafiaIds = game.playerList().filter((p) => p.roleId === 'mafia').map((p) => p.id);
  assert.equal(mafiaIds.length, 2);

  for (const c of clients) {
    const myRole = game.getPlayer(c.id).roleId;
    const stream = JSON.stringify(c.msgs);
    const reveal = c.last('roleReveal');
    assert.equal(reveal.role.id, myRole);

    if (myRole === 'citizen') {
      assert.equal(stream.includes('"mafia"'), false, '시민이 받은 데이터에 마피아 정보가 있으면 안 됨');
      assert.deepEqual(reveal.teammates, []);
    } else {
      assert.deepEqual(reveal.teammates.map((t) => t.id).sort(), mafiaIds.filter((id) => id !== c.id).sort());
    }
    // roomState 안의 직업 정보: 시민은 본인 것만, 마피아는 마피아 것만
    for (const rs of c.all('roomState')) {
      for (const p of rs.players) {
        if (!p.role) continue;
        if (myRole === 'citizen') assert.equal(p.id, c.id);
        else assert.equal(p.role.team, 'mafia');
      }
    }
    // 메시지 전체를 훑어도 보이면 안 되는 팀 정보가 없다
    for (const { role } of findRoleObjects(c.msgs)) {
      if (myRole === 'citizen') assert.equal(role.team, 'citizen');
    }
  }

  // 게임 종료 시에는 전원 공개
  lobby.handle(host, { t: 'debug', action: 'winCitizen' });
  for (const c of clients) {
    const rs = c.last('roomState');
    assert.equal(rs.phase, 'GAME_OVER');
    assert.ok(rs.players.every((p) => p.role), '게임 종료 후 전원 공개');
  }
});

test('기본 모드(세부 설정 끔): 일반 마피아·시민 없이 팀 특수 직업만 · 안 나온 직업 먼저 · 넘치면 다시 · 중립은 설정 수대로', async () => {
  const { randomRoleCounts, assignRoles: assign } = await import('../server/roles/index.js');
  const settings = { ...DEFAULT_SETTINGS, roleDetail: false, rolePsycho: 1, roleAop: 0, roleGunner: 3, roleGoose: 3 };
  const seen = new Map();
  const rand = seededRand(9);
  const specials = (camp) => listRoles().filter((r) => r.countSetting && r.team === camp && r.countsAs === camp).map((r) => r.id);
  const citizenSpecials = specials('citizen');
  for (let i = 0; i < 3000; i++) {
    const counts = randomRoleCounts(settings, { mafia: 2, citizen: 8 }, rand);
    const ids = Object.values(counts).flat();
    for (const { roleId, count } of ids) seen.set(roleId, (seen.get(roleId) ?? 0) + count);
    assert.ok(!ids.some((x) => x.roleId === 'mafia' || x.roleId === 'citizen'), '일반 직업 없음');
    assert.equal(ids.filter((x) => x.roleId === 'psycho').length, 1, '중립은 설정 수대로');
    assert.equal(ids.filter((x) => x.roleId === 'aop').length, 0);
    const mafiaN = (counts.mafia ?? []).reduce((a, x) => a + x.count, 0);
    assert.equal(mafiaN, 2, '마피아 자리 전부 특수 직업');
    const citizen = (counts.citizen ?? []).filter((x) => x.roleId !== 'psycho');
    const citizenN = citizen.reduce((a, x) => a + x.count, 0);
    assert.equal(citizenN, 7, '시민 자리(중립 1 빼고) 전부 특수 직업');
    // 한 바퀴(직업 수) 안에서는 중복 없음
    if (citizenN <= citizenSpecials.length) assert.ok(citizen.every((x) => x.count === 1));
  }
  // 자리가 직업 수보다 많으면 다시 돈다: 모든 직업이 한 번씩 나온 뒤에만 두 번째
  const big = randomRoleCounts({ ...settings, rolePsycho: 0 }, { mafia: 0, citizen: citizenSpecials.length + 2 }, rand).citizen;
  assert.equal(big.length, citizenSpecials.length, '모든 시민 직업이 한 번 이상');
  assert.equal(big.reduce((a, x) => a + x.count, 0), citizenSpecials.length + 2);
  assert.ok(big.every((x) => x.count <= 2));
  // 마피아팀 특수 직업끼리는 비슷하게 나온다(같은 확률)
  const mafiaSpecials = ['gunner', 'plague', 'spy', 'disciplinarian', 'bomber'].map((id) => seen.get(id) ?? 0);
  assert.ok(Math.min(...mafiaSpecials) > 0);
  assert.ok(Math.max(...mafiaSpecials) / Math.min(...mafiaSpecials) < 1.4, `편차 ${mafiaSpecials}`);
  // 실제 배정: 인원·진영 수는 그대로
  const map = assign(players(10), settings, { rand });
  assert.equal(map.size, 10);
  const mafiaTeam = [...map.values()].filter((r) => getRole(r).team === 'mafia').length;
  assert.equal(mafiaTeam, 2);
});
