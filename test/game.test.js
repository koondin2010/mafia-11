import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { PhaseTimer } from '../server/phaseTimer.js';
import { DEFAULT_SETTINGS, PHASE, PHASE_TRANSITIONS, TIMING } from '../shared/constants.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

function makeGame(clock = fakeClock(0), log = quietLog()) {
  const game = new Game({
    players: ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, color: 'sky' })),
    settings: DEFAULT_SETTINGS, clock, rand: seededRand(3), log,
  });
  return { game, clock, log };
}

test('전환표: 모든 페이즈가 정의되어 있음', () => {
  for (const p of Object.values(PHASE)) assert.ok(Array.isArray(PHASE_TRANSITIONS[p]), p);
});

test('허용되지 않은 전환은 거부 + 로그', () => {
  const { game, log } = makeGame();
  assert.equal(game.transition(PHASE.MEETING_VOTE), false);
  assert.equal(game.phase, PHASE.LOBBY);
  assert.equal(log.warns.length, 1);
  game.start();
  assert.equal(game.transition(PHASE.GAME_OVER), false); // ROLE_REVEAL → GAME_OVER 불가
});

test('전체 흐름: LOBBY → ROLE_REVEAL → PLAYING → 회의 3단계 → PLAYING → GAME_OVER → LOBBY', () => {
  const { game, clock } = makeGame();
  const seen = [];
  game.on('phase', (e) => seen.push(e.phase));
  let ended = false;
  game.on('ended', () => { ended = true; });
  game.start();
  clock.advance(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS);
  game.callMeeting('report', 'a');
  clock.advance(DEFAULT_SETTINGS.discussTime * 1000 + DEFAULT_SETTINGS.voteTime * 1000 + TIMING.MEETING_RESULT_MS);
  game.endGame('citizen', 'debug');
  game.transition(PHASE.LOBBY);
  assert.deepEqual(seen, ['ROLE_REVEAL', 'PLAYING', 'MEETING_DISCUSS', 'MEETING_VOTE', 'MEETING_RESULT', 'PLAYING', 'GAME_OVER', 'LOBBY']);
  assert.equal(ended, true);
  assert.equal(game.disposed, true);
  assert.equal(clock.pending(), 0);
});

test('직업 배정 후 모든 플레이어에게 직업, 페이즈 이벤트에 직업 정보 없음', () => {
  const { game } = makeGame();
  const events = [];
  game.on('phase', (e) => events.push(e));
  game.start();
  assert.ok(game.playerList().every((p) => p.roleId));
  assert.equal(JSON.stringify(events).includes('mafia'), false);
});

test('dispose 후에는 전환 불가, 타이머 정리', () => {
  const { game, clock } = makeGame();
  game.start();
  game.dispose();
  assert.equal(clock.pending(), 0);
  assert.equal(game.transition(PHASE.PLAYING), false);
});

test('PhaseTimer: 시작/연장/즉시만료/취소', () => {
  const clock = fakeClock(0);
  const t = new PhaseTimer(clock);
  let fired = 0;
  t.start(1000, () => fired++);
  assert.equal(t.remainingMs(), 1000);
  t.extend(500);
  clock.advance(1200);
  assert.equal(fired, 0);
  assert.equal(t.remainingMs(), 300);
  clock.advance(300);
  assert.equal(fired, 1);
  assert.equal(t.isActive(), false);
  t.start(1000, () => fired++);
  t.fireNow();
  assert.equal(fired, 2);
  t.start(1000, () => fired++);
  t.cancel();
  clock.advance(5000);
  assert.equal(fired, 2);
  assert.equal(clock.pending(), 0);
});
