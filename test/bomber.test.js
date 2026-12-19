// 폭탄마: 심기 → 5초 뒤 알아챔 → 7~10초 뒤 폭발(탄 시체·신고 불가) · 넘기기(3초 뒤) · 회의 정지(5초 미만이면 5초)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WORLD, TIMING, DEFAULT_SETTINGS, PHASE, BOMB } from '../shared/constants.js';
import { Game } from '../server/game.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

const TS = WORLD.TILE;
const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const put = (p, tx, ty) => { p.x = tx * TS; p.y = ty * TS; };

function playing(roles, settings = {}) {
  const clock = fakeClock(0);
  const game = new Game({
    players: roles.map((_, i) => ({ id: `p${i}`, name: `p${i}`, color: 'sky' })),
    settings: { ...DEFAULT_SETTINGS, roleDetail: true, emergencyInitialCooldown: 0, ...settings }, clock, rand: seededRand(5), log: quietLog(),
  });
  game.start();
  const list = game.playerList();
  list.forEach((p, i) => { p.roleId = roles[i]; });
  clock.advance(START);
  assert.equal(game.phase, PHASE.PLAYING);
  clock.advance(game.settings.killInitialCooldown * 1000 + 1);
  return { game, clock, list };
}
const step = (game, clock, ms) => { for (let t = 0; t < ms; t += 50) { clock.advance(50); if (game.phase === PHASE.PLAYING) game.tick(); } };

test('폭탄마: 심은 사람은 바로 모르고, 5초 뒤 알아챔 · 3초 뒤 넘기기 · 터지면 탄 시체(신고 불가)', () => {
  const { game, clock, list: [b, c1, c2, c3] } = playing(['bomber', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen']);
  put(b, 44.5, 28.5); put(c1, 45.5, 28.5); put(c2, 46.5, 28.5); put(c3, 10.5, 10.5);
  // 동료는 대상이 아니고, 폭탄은 킬이 아니다 — 대상은 그대로 산다
  assert.equal(game.useAbility(b.id, { id: 'bomb', targetId: c1.id }).ok, true);
  assert.ok(c1.alive);
  assert.equal(game.buildSnapshot(c1).self.bomb, undefined, '5초 전엔 모른다');
  assert.equal(game.buildSnapshot(b).others.find((o) => o.id === c1.id).bomb, true, '심은 사람은 누가 들었는지 안다');
  assert.equal(game.buildSnapshot(c2).others.find((o) => o.id === c1.id).bomb, undefined);
  assert.equal(game.passBomb(c1.id, c2.id).reason, 'noBomb');
  step(game, clock, BOMB.REVEAL_MS);
  const s1 = game.buildSnapshot(c1).self.bomb;
  assert.ok(s1 && s1.passMs > 0 && s1.leftMs === undefined, '알아챘지만 아직 넘길 수 없고 카운트다운 전');
  assert.equal(game.passBomb(c1.id, c2.id).reason, 'cooldown');
  step(game, clock, BOMB.PASS_DELAY_MS);
  assert.equal(game.passBomb(c1.id, c3.id).reason, 'range');
  assert.equal(game.passBomb(c1.id, c2.id).ok, true);
  assert.equal(game.buildSnapshot(c1).self.bomb, undefined);
  assert.ok(game.buildSnapshot(c2).self.bomb, '받자마자 보인다');
  assert.equal(game.passBomb(c2.id, c1.id).reason, 'cooldown', '받은 사람도 3초 뒤부터');
  // 넘겨도 터지는 시각은 그대로 → 심은 뒤 15초에 c2가 터진다
  step(game, clock, BOMB.FUSE_MS - BOMB.REVEAL_MS - BOMB.PASS_DELAY_MS + 100);
  assert.equal(c2.alive, false);
  assert.ok(c1.alive);
  const body = game.bodies.find((x) => x.playerId === c2.id);
  assert.ok(body?.burnt);
  assert.equal(game.buildSnapshot(c1).bodies.find((x) => x.id === body.id)?.burnt, true);
  put(c1, body.x / TS + 1, body.y / TS);
  assert.equal(game.report(c1.id).ok, false, '탄 시체는 신고할 수 없다');
  assert.equal(b.stats.kills, 1);
});

test('폭탄마: 카운트다운은 3초부터 · 회의 중엔 멈추고 5초 미만이면 5초로', () => {
  const { game, clock, list: [b, c1, c2] } = playing(['bomber', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen']);
  put(b, 44.5, 28.5); put(c1, 45.5, 28.5);
  assert.equal(game.useAbility(b.id, { id: 'bomb', targetId: c1.id }).ok, true);
  const bomb = game.bombs[0];
  // 남은 시간이 2초가 될 때까지
  step(game, clock, bomb.explodeAt - game.now() - 2000);
  const cd = game.buildSnapshot(c1).self.bomb.leftMs;
  assert.ok(cd > 0 && cd <= BOMB.COUNTDOWN_MS, `카운트다운 ${cd}`);
  // 긴급 회의 → 오래 멈춰 있어도 터지지 않는다
  const e = game.map.emergency;
  put(c2, e.x - 2.5, e.y);
  assert.equal(game.emergencyButton(c2.id).ok, true);
  clock.advance(3000); // 회의 중: 남은 2초가 지나도 터지지 않는다
  assert.ok(c1.alive);
  if (game.phase === PHASE.MEETING_DISCUSS) clock.advance(game.settings.discussTime * 1000);
  if (game.phase === PHASE.MEETING_VOTE) clock.advance(game.settings.voteTime * 1000);
  clock.advance(TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  assert.ok(c1.alive);
  // 회의가 끝난 순간부터 5초(시계가 결과 화면 끝을 조금 넘겨 흘렀을 수 있어 그만큼 뺀다)
  const left = bomb.explodeAt - game.now();
  assert.ok(left > 0 && left <= BOMB.AFTER_MEETING_MIN_MS, `남은 ${left}`);
  assert.ok(left > 1000, '2초가 아니라 5초 기준으로 늘었다');
  step(game, clock, left + 100);
  assert.equal(c1.alive, false);
});

test('폭탄마: 이미 폭탄을 든 사람에겐 못 단다 · 든 사람이 다른 이유로 죽으면 폭탄도 끝', () => {
  const { game, list: [b, c1] } = playing(['bomber', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen', 'citizen'], { killCooldown: 10 });
  put(b, 44.5, 28.5); put(c1, 45.5, 28.5);
  assert.equal(game.useAbility(b.id, { id: 'bomb', targetId: c1.id }).ok, true);
  b.cooldowns.bomb = 0; // 쿨타임은 건너뛴다(기다리면 폭탄이 먼저 터진다)
  assert.equal(game.useAbility(b.id, { id: 'bomb', targetId: c1.id }).reason, 'invalidTarget');
  c1.alive = false; c1.ghost = true;
  game.tick();
  assert.equal(game.bombs.length, 0);
});
