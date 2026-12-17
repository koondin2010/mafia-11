// 3단계: 킬 검증 · 파이프라인 · 훅 · 시체/유령 스냅샷 · 정보 노출 · 승패
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, KILL, PHASE, MAFIA_WIN_MODE, TEAM } from '../shared/constants.js';
import { Game } from '../server/game.js';
import { Lobby } from '../server/lobby.js';
import { getRole, registerRole, unregisterRole, getVisibleRoleInfo } from '../server/roles/index.js';
import { stepMovement, applyInput } from '../server/systems/movement.js';
import { checkWin } from '../server/systems/winCheck.js';
import { fakeClock, quietLog, seededRand, setupRoom } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

/** n명 게임을 PLAYING까지 진행. 결정적 배정 대신 직업을 직접 지정한다 */
function playing({ n = 6, settings = {}, roles } = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, ...settings }, clock, rand: seededRand(3), log: quietLog(),
  });
  const snaps = new Map();
  game.on('snapshot', ({ playerId, msg }) => snaps.set(playerId, msg));
  game.start();
  const list = game.playerList();
  // 기본: p0 = 마피아, 나머지 시민 (테스트가 직업을 확실히 알도록)
  const want = roles ?? ['mafia', ...Array(n - 1).fill('citizen')];
  list.forEach((p, i) => { p.roleId = want[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  return { game, clock, snaps, list };
}
const tick = (clock) => clock.advance(1000 / WORLD.TICK_HZ);
const ready = (clock, game) => clock.advance(game.settings.killInitialCooldown * 1000 + 1);
const kill = (game, killer, victim) => game.useAbility(killer.id, { id: 'kill', targetId: victim.id });

/* ───────── 검증 ───────── */

test('킬 거부: 게임 시작 직후 초기 쿨타임', () => {
  const { game, list: [m, c] } = playing();
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  assert.deepEqual(kill(game, m, c), { ok: false, reason: 'cooldown' });
});

test('킬 거부: 사거리 밖 / 벽 너머 / 같은 팀 / 죽은 대상 / 자기 자신 / 회의 중 / 유령 킬러', () => {
  const { game, clock, list } = playing({ settings: { mafiaCount: 2 }, roles: ['mafia', 'mafia', 'citizen', 'citizen', 'citizen', 'citizen'] });
  const [m, m2, c, c2] = list;
  ready(clock, game);
  // 사거리 밖 (보통 2.2타일, 3타일 떨어짐)
  put(m, 46.5, 28.5); put(c, 49.5, 28.5);
  assert.equal(kill(game, m, c).reason, 'range');
  // 벽 너머: 허브 기둥(44,27) 양옆 2타일
  put(m, 43.5, 27.5); put(c, 45.5, 27.5);
  assert.equal(kill(game, m, c).reason, 'blocked');
  // 같은 팀
  put(m, 46.5, 28.5); put(m2, 47.5, 28.5);
  assert.equal(kill(game, m, m2).reason, 'invalidTarget');
  // 자기 자신
  assert.equal(kill(game, m, m).reason, 'self');
  // 죽은 대상
  c2.alive = false; put(c2, 47.5, 29.5);
  assert.equal(kill(game, m, c2).reason, 'noTarget');
  // 유령 킬러
  m2.alive = false; put(c, 47.5, 28.5); put(m2, 46.5, 28.5);
  assert.equal(kill(game, m2, c).reason, 'dead');
  // 시민은 킬 능력이 없다
  assert.equal(game.useAbility(c.id, { id: 'kill', targetId: m.id }).reason, 'noAbility');
  // 회의 중
  game.callMeeting('report', m.id);
  assert.equal(kill(game, m, c).reason, 'phase');
  assert.equal(c.alive, true);
});

/* ───────── 성공 ───────── */

test('킬 성공: 시체 생성 · 킬러가 시체 위치로 · 쿨타임 시작 · 피해자 유령', () => {
  const { game, clock, list: [m, c] } = playing();
  ready(clock, game);
  put(m, 46.5, 28.5); put(c, 48.2, 28.5);
  const at = { x: c.x, y: c.y };
  assert.deepEqual(kill(game, m, c), { ok: true });
  assert.equal(c.alive, false);
  assert.equal(c.ghost, true);
  assert.equal(game.bodies.length, 1);
  assert.deepEqual({ x: game.bodies[0].x, y: game.bodies[0].y }, at);
  assert.equal(game.bodies[0].color, c.color);
  if (KILL.TELEPORT) assert.deepEqual({ x: m.x, y: m.y }, at);
  assert.equal(m.cooldowns.kill, clock.now() + game.settings.killCooldown * 1000);
  assert.equal(kill(game, m, game.playerList()[2]).reason, 'cooldown');
});

/* ───────── 훅 파이프라인 ───────── */

const guardian = {
  id: 'testGuardian', name: '수호자', team: TEAM.CITIZEN, countsAs: TEAM.CITIZEN, description: 't', color: '#3355aa',
  hasMissions: true, seesTeammates: false, visionSetting: 'visionCrew', abilities: [],
  hooks: { onKillAttempt: () => ({ cancel: true, reason: 'shield' }) },
};
const calls = [];
const watcher = {
  id: 'testWatcher', name: '관찰자', team: TEAM.CITIZEN, countsAs: TEAM.CITIZEN, description: 't', color: '#33aa55',
  hasMissions: true, seesTeammates: false, visionSetting: 'visionCrew', abilities: [],
  hooks: { onDeath: (ctx) => calls.push(['onDeath', ctx.player.id, ctx.killer.id]) },
};
const killerRole = {
  ...getRole('mafia'), id: 'testKiller', name: '테스트 킬러',
  abilities: getRole('mafia').abilities.map((a) => ({ ...a })),
  hooks: { onKill: (ctx) => calls.push(['onKill', ctx.player.id, ctx.victim.id]) },
};
registerRole(guardian, { test: true });
registerRole(watcher, { test: true });
registerRole(killerRole, { test: true });
after(() => { unregisterRole('testGuardian'); unregisterRole('testWatcher'); unregisterRole('testKiller'); });

test('훅: onKillAttempt가 cancel하면 킬 취소(사망·시체 없음) + 짧은 쿨타임', () => {
  const { game, clock, list: [m, g] } = playing({ roles: ['mafia', 'testGuardian', 'citizen', 'citizen', 'citizen', 'citizen'] });
  ready(clock, game);
  put(m, 46.5, 28.5); put(g, 47.5, 28.5);
  assert.deepEqual(kill(game, m, g), { ok: false, reason: 'cancelled' });
  assert.equal(g.alive, true);
  assert.equal(game.bodies.length, 0);
  assert.equal(m.cooldowns.kill, clock.now() + KILL.FAIL_COOLDOWN_MS);
});

test('훅: onDeath(피해자) · onKill(킬러) 호출', () => {
  calls.length = 0;
  const { game, clock, list: [k, w] } = playing({ roles: ['testKiller', 'testWatcher', 'citizen', 'citizen', 'citizen', 'citizen'] });
  ready(clock, game);
  put(k, 46.5, 28.5); put(w, 47.5, 28.5);
  assert.equal(kill(game, k, w).ok, true);
  assert.deepEqual(calls, [['onDeath', w.id, k.id], ['onKill', k.id, w.id]]);
});

test('테스트 전용 가드: 기본 직업은 unregisterRole로 지울 수 없다', () => {
  assert.throws(() => unregisterRole('mafia'));
});

/* ───────── 스냅샷 / 시야 ───────── */

test('스냅샷: 살아있는 사람에겐 유령이 없고, 유령은 전원·모든 시체를 본다', () => {
  const { game, clock, snaps, list: [m, c, c2, c3] } = playing();
  ready(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5); put(c2, 46.5, 30.5); put(c3, 15.5, 50.5); // c3: 멀리 연료 저장고
  kill(game, m, c);
  tick(clock);
  const live = snaps.get(c2.id);
  assert.ok(!live.others.some((o) => o.id === c.id), '살아있는 c2 화면에 유령 c가 있으면 안 됨');
  assert.ok(!JSON.stringify(live).includes('"ghost"'));
  assert.equal(live.self.alive, true);
  const ghost = snaps.get(c.id);
  assert.equal(ghost.self.alive, false);
  for (const p of [m, c2, c3]) assert.ok(ghost.others.some((o) => o.id === p.id), `유령은 ${p.id}를 봐야 함`);
  // 멀리 있는 c3에게는 시체가 안 보이고, 유령에게는 보인다
  assert.equal(snaps.get(c3.id).bodies.length, 0);
  assert.equal(ghost.bodies.length, 1);
  assert.equal(live.bodies.length, 1, '가까운 c2에게는 시체가 보임');
  assert.deepEqual(Object.keys(live.bodies[0]).filter((k) => k !== 'fresh').sort(), ['color', 'id', 'x', 'y'], '시체에는 색·좌표(+방금 생김 표시)만');
  assert.equal(live.bodies[0].fresh, true, '킬 직후에는 fresh');
  clock.advance(1000); tick(clock);
  assert.equal(snaps.get(c2.id).bodies[0].fresh, undefined, '시간이 지나면 fresh 없음');
});

test('스냅샷: 시체는 벽 뒤면 안 보인다', () => {
  const { game, clock, snaps, list: [m, c, c2] } = playing();
  ready(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  kill(game, m, c);
  put(c2, 41.5, 21.5); // 허브 위쪽 벽 너머 (시체와 사이에 벽)
  tick(clock);
  assert.equal(snaps.get(c2.id).bodies.length, 0);
});

test('스냅샷: 킬러에게 자기 쿨타임은 남은 ms만, 시민 스냅샷에 직업 문자열 없음', () => {
  const { game, clock, snaps, list: [m, c, c2] } = playing();
  ready(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5); put(c2, 46.5, 30.5);
  kill(game, m, c);
  tick(clock);
  const ms = snaps.get(m.id).self.cooldowns.kill;
  assert.ok(ms > 0 && ms <= game.settings.killCooldown * 1000);
  assert.deepEqual(snaps.get(c2.id).self.cooldowns, {});
  const json = JSON.stringify(snaps.get(c2.id));
  for (const bad of ['mafia', 'citizen', 'roleId', 'team', 'name']) assert.equal(json.includes(bad), false, bad);
});

/* ───────── 유령 이동 ───────── */

test('유령 이동: 벽을 통과하고 맵 경계 밖으로는 못 나간다', () => {
  const { game, clock, list: [m, c] } = playing();
  ready(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5);
  kill(game, m, c);
  // 위로 쭉: 허브 위 벽/선체를 지나 맵 위 끝까지
  let seq = 10_000;
  const push = (p, n) => { for (let i = 0; i < n; i++) applyInput(p, { seq: ++seq, dx: 0, dy: -1 }); };
  for (let i = 0; i < 80; i++) { push(c, 8); stepMovement(game, 0.25, clock.now()); }
  assert.ok(c.y <= WORLD.PLAYER_RADIUS + 0.01, `맵 위 끝에 붙어야 함: ${c.y}`);
  assert.ok(c.y >= WORLD.PLAYER_RADIUS - 0.01);
  // 살아있는 사람은 같은 입력으로 벽을 못 지난다
  const c2 = game.playerList()[2];
  put(c2, 46.5, 26.5);
  for (let i = 0; i < 40; i++) { push(c2, 8); stepMovement(game, 0.25, clock.now()); }
  assert.ok(c2.y > 24 * TS - 1, `허브 안에 머물러야 함: ${c2.y / TS}`);
});

/* ───────── 정보 노출 ───────── */

test('ghostSeesRoles 기본값은 OFF', () => {
  assert.equal(DEFAULT_SETTINGS.ghostSeesRoles, false);
});

test('getVisibleRoleInfo: 유령 + ghostSeesRoles면 전원 공개, OFF면 기존 규칙', () => {
  const ghost = { id: 'g', roleId: 'citizen', alive: false };
  const mafia = { id: 'm', roleId: 'mafia', alive: true };
  assert.equal(getVisibleRoleInfo(ghost, mafia, { settings: { ghostSeesRoles: true } })?.id, 'mafia');
  assert.equal(getVisibleRoleInfo(ghost, mafia, { settings: { ghostSeesRoles: false } }), null);
  assert.equal(getVisibleRoleInfo({ ...ghost, alive: true }, mafia, { settings: { ghostSeesRoles: true } }), null);
});

test('로비: youDied는 피해자에게만, 직업이 담긴 갱신은 유령에게만, 살아있는 시민 JSON엔 남의 직업 없음', () => {
  const clock = fakeClock();
  const { lobby, clients, host, room } = setupRoom(Lobby, 6, { clock, rand: seededRand(5) });
  lobby.handle(host, { t: 'setSettings', settings: { ghostSeesRoles: true } });
  for (const c of clients.slice(1)) lobby.handle(c, { t: 'setReady', ready: true });
  lobby.handle(host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(START);
  const game = room.game;
  const ps = game.playerList();
  const m = ps.find((p) => p.roleId === 'mafia');
  const victims = ps.filter((p) => p.roleId === 'citizen');
  const [c, live] = victims;
  ready(clock, game);
  put(m, 46.5, 28.5); put(c, 47.5, 28.5); put(live, 15.5, 50.5);
  clients.forEach((x) => x.clear());
  const mc = clients.find((x) => x.id === m.id);
  lobby.handle(mc, { t: 'useAbility', id: 'kill', targetId: c.id });
  const cc = clients.find((x) => x.id === c.id), lc = clients.find((x) => x.id === live.id);
  assert.equal(cc.all('youDied').length, 1);
  assert.equal(lc.all('youDied').length, 0);
  assert.equal(lc.all('roomState').length, 0, '살아있는 사람에게 킬 시점 갱신을 보내면 안 됨');
  const ghostState = cc.last('roomState');
  assert.equal(ghostState.players.find((p) => p.id === m.id).role?.id, 'mafia', '유령은 직업을 본다(ghostSeesRoles ON)');
  clock.advance(1000);
  const json = JSON.stringify(lc.msgs);
  assert.equal(json.includes('"mafia"'), false);
  // 거부 응답은 요청자에게만
  lobby.handle(lc, { t: 'useAbility', id: 'kill', targetId: m.id });
  assert.equal(lc.last('abilityDenied').reason, 'noAbility');
});

/* ───────── 승패 ───────── */

test('승패: 킬로 마피아 ≥ 시민이 되면 GAME_OVER + 마피아 승 + 전원 공개 메시지', () => {
  const clock = fakeClock();
  const { lobby, clients, host, room } = setupRoom(Lobby, 4, { clock, rand: seededRand(9) });
  lobby.handle(host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(START);
  const game = room.game;
  const m = game.playerList().find((p) => p.roleId === 'mafia');
  const cs = game.playerList().filter((p) => p.roleId !== 'mafia');
  ready(clock, game);
  put(m, 46.5, 28.5); put(cs[0], 47.5, 28.5);
  assert.equal(kill(game, m, cs[0]).ok, true);
  assert.equal(game.phase, PHASE.PLAYING); // 1 대 2
  clock.advance(game.settings.killCooldown * 1000 + 1);
  put(cs[1], m.x / TS + 1, m.y / TS);
  assert.equal(kill(game, m, cs[1]).ok, true);
  assert.equal(game.phase, PHASE.GAME_OVER); // 1 대 1
  assert.equal(game.result.winner, 'mafia');
  const go = clients[0].last('gameOver');
  assert.equal(go.winner, 'mafia');
  assert.equal(go.players.length, 4);
  assert.ok(go.players.every((p) => p.role && typeof p.alive === 'boolean'));
  // GAME_OVER 이후 입력·능력 무시
  assert.equal(game.handleInput(m.id, { seq: 999, dx: 1, dy: 0 }), false);
  assert.equal(kill(game, m, cs[2]).reason, 'phase');
});

test('승패: 마피아가 전원 퇴장하면 시민 승', () => {
  const clock = fakeClock();
  const { lobby, clients, host, room } = setupRoom(Lobby, 5, { clock, rand: seededRand(2) });
  lobby.handle(host, { t: 'setSettings', settings: { roleDetail: true } });
  lobby.handle(host, { t: 'startGame' });
  clock.advance(START);
  const m = room.game.playerList().find((p) => p.roleId === 'mafia');
  lobby.handle(clients.find((x) => x.id === m.id), { t: 'leaveRoom' });
  assert.equal(room.game.phase, PHASE.GAME_OVER);
  assert.equal(room.game.result.winner, 'citizen');
});

test('승패: 미션 총합 0이면 미션 승리가 아니다 · 시민 전멸 모드', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 3 }, missionProgress: { done: 0, total: 0 } }).winner, null);
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 3 }, missionProgress: { done: 5, total: 5 } }).winner, 'citizen');
  const wipe = { mafiaWinMode: MAFIA_WIN_MODE.WIPEOUT };
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 1 }, settings: wipe }).winner, null);
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 0 }, settings: wipe }).winner, 'mafia');

  const { game, clock, list } = playing({ n: 4, settings: { mafiaWinMode: MAFIA_WIN_MODE.WIPEOUT } });
  const [m, ...cs] = list;
  ready(clock, game);
  for (const [i, c] of cs.entries()) {
    clock.advance(game.settings.killCooldown * 1000 + 1);
    put(c, m.x / TS + 1, m.y / TS);
    if (i === 0) put(m, 46.5, 28.5), put(c, 47.5, 28.5);
    assert.equal(kill(game, m, c).ok, true);
    assert.equal(game.phase, i < cs.length - 1 ? PHASE.PLAYING : PHASE.GAME_OVER, `${i + 1}번째 킬 후`);
  }
  assert.equal(game.result.reason, 'citizensWipedOut');
});
