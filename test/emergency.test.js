import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  initEmergency, onMeetingEnded, canCallEmergency, canReportBody, emergencyRemainingMs,
} from '../server/emergency.js';
import { Game } from '../server/game.js';
import { DEFAULT_SETTINGS, PHASE, MEETING_CAUSE, TIMING } from '../shared/constants.js';
import { fakeClock, quietLog, seededRand } from './_helpers.js';

const S = 1000;
const settings = { ...DEFAULT_SETTINGS, roleDetail: true, emergencyInitialCooldown: 15, emergencyCooldown: 30 };

/* ───── 순수 함수 단위 테스트 ───── */

function fakeGame(phase = PHASE.PLAYING) {
  return { phase, settings, emergency: null };
}

test('시작 직후에는 초기 쿨타임 때문에 긴급 버튼 차단', () => {
  const g = fakeGame();
  initEmergency(g, 0);
  assert.equal(canCallEmergency(g, 0), false);
  assert.equal(canCallEmergency(g, 14_999), false);
  assert.equal(emergencyRemainingMs(g, 5 * S), 10 * S);
});

test('초기 쿨타임이 지나면 허용', () => {
  const g = fakeGame();
  initEmergency(g, 0);
  assert.equal(canCallEmergency(g, 15 * S), true);
  assert.equal(emergencyRemainingMs(g, 20 * S), 0);
});

test('회의 종료 후 다시 차단, 긴급회의 쿨타임 뒤 허용', () => {
  const g = fakeGame();
  initEmergency(g, 0);
  onMeetingEnded(g, 100 * S);
  assert.equal(canCallEmergency(g, 100 * S), false);
  assert.equal(canCallEmergency(g, 129 * S), false);
  assert.equal(canCallEmergency(g, 130 * S), true);
});

test('시체 신고는 쿨타임 중에도 허용 (PLAYING일 때)', () => {
  const g = fakeGame();
  initEmergency(g, 0);
  assert.equal(canCallEmergency(g, 1), false);
  assert.equal(canReportBody(g), true);
});

test('PLAYING이 아니면 긴급 버튼·신고 모두 불가', () => {
  const g = fakeGame(PHASE.MEETING_DISCUSS);
  g.emergency = { readyAt: 0 };
  assert.equal(canCallEmergency(g, 999 * S), false);
  assert.equal(canReportBody(g), false);
});

test('초기 쿨타임 0이면 시작 즉시 사용 가능', () => {
  const g = { phase: PHASE.PLAYING, settings: { ...settings, emergencyInitialCooldown: 0 } };
  initEmergency(g, 50);
  assert.equal(canCallEmergency(g, 50), true);
});

/* ───── Game 상태머신과 통합 ───── */

function startedGame() {
  const clock = fakeClock(0);
  const game = new Game({
    players: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, color: 'jade' })),
    settings,
    clock,
    rand: seededRand(1),
    log: quietLog(),
  });
  game.start();
  clock.advance(TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS);
  assert.equal(game.phase, PHASE.PLAYING);
  return { game, clock };
}

/** 회의를 끝까지 진행시켜 PLAYING으로 돌아온다 */
function finishMeeting(game, clock) {
  clock.advance(settings.discussTime * S);
  assert.equal(game.phase, PHASE.MEETING_VOTE);
  clock.advance(settings.voteTime * S);
  assert.equal(game.phase, PHASE.MEETING_RESULT);
  clock.advance(TIMING.MEETING_RESULT_MS);
  assert.equal(game.phase, PHASE.PLAYING);
}

test('통합: 시작 직후 긴급 차단, 신고는 허용', () => {
  const { game } = startedGame();
  assert.equal(game.callMeeting(MEETING_CAUSE.EMERGENCY, 'a').ok, false);
  assert.equal(game.callMeeting(MEETING_CAUSE.REPORT, 'a').ok, true);
  assert.equal(game.phase, PHASE.MEETING_DISCUSS);
});

test('통합: 긴급 버튼으로 열린 회의가 끝나면 쿨타임 시작', () => {
  const { game, clock } = startedGame();
  clock.advance(15 * S);
  assert.equal(game.callMeeting(MEETING_CAUSE.EMERGENCY, 'a').ok, true);
  finishMeeting(game, clock);
  const endedAt = clock.now();
  assert.equal(game.emergency.readyAt, endedAt + 30 * S);
  assert.equal(game.callMeeting(MEETING_CAUSE.EMERGENCY, 'b').ok, false); // 다른 사람도 막힘(공용)
  clock.advance(30 * S);
  assert.equal(game.callMeeting(MEETING_CAUSE.EMERGENCY, 'b').ok, true);
});

test('통합: 시체 신고로 열린 회의가 끝나도 똑같이 쿨타임 시작', () => {
  const { game, clock } = startedGame();
  clock.advance(60 * S); // 초기 쿨타임은 이미 지남
  assert.equal(game.callMeeting(MEETING_CAUSE.REPORT, 'c').ok, true);
  finishMeeting(game, clock);
  assert.equal(game.emergency.readyAt, clock.now() + 30 * S);
  assert.equal(game.callMeeting(MEETING_CAUSE.EMERGENCY, 'a').ok, false);
  assert.equal(game.callMeeting(MEETING_CAUSE.REPORT, 'a').ok, true); // 신고는 여전히 가능
});

test('통합: 회의 중(쿨타임 시작 전)에는 쿨타임이 회의 종료 시점 기준', () => {
  const { game, clock } = startedGame();
  clock.advance(20 * S);
  game.callMeeting(MEETING_CAUSE.EMERGENCY, 'a');
  const meetingStart = clock.now();
  finishMeeting(game, clock);
  assert.ok(game.emergency.readyAt > meetingStart + 30 * S, '회의 시작이 아니라 종료 시점부터 계산');
});

test('플레이어별 횟수 제한 없음: 같은 사람이 여러 번 호출 가능', () => {
  const { game, clock } = startedGame();
  for (let i = 0; i < 4; i++) {
    clock.advance(30 * S);
    assert.equal(game.callMeeting(MEETING_CAUSE.EMERGENCY, 'a').ok, true, `${i + 1}번째 호출`);
    finishMeeting(game, clock);
  }
});
