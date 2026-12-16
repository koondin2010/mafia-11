import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkWin, countAliveByCamp } from '../server/systems/winCheck.js';
import { getRole } from '../server/roles/index.js';

const parity = { mafiaWinMode: 'parity' };
const wipeout = { mafiaWinMode: 'wipeout' };
const noMissions = { done: 0, total: 20 };

test('진행 중: 승자 없음', () => {
  const r = checkWin({ aliveByCamp: { mafia: 2, citizen: 6 }, missionProgress: noMissions, settings: parity });
  assert.deepEqual(r, { winner: null, reason: null });
});

test('동수 모드: 마피아 = 시민이면 마피아 승리', () => {
  const r = checkWin({ aliveByCamp: { mafia: 2, citizen: 2 }, missionProgress: noMissions, settings: parity });
  assert.equal(r.winner, 'mafia');
  assert.equal(r.reason, 'parity');
});

test('동수 모드: 마피아 > 시민이어도 마피아 승리', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 3, citizen: 1 }, settings: parity }).winner, 'mafia');
});

test('동수 모드: 시민이 1명 더 많으면 진행', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 2, citizen: 3 }, settings: parity }).winner, null);
});

test('전멸 모드: 동수여도 진행, 시민 0명일 때만 마피아 승리', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 2, citizen: 2 }, settings: wipeout }).winner, null);
  const r = checkWin({ aliveByCamp: { mafia: 1, citizen: 0 }, settings: wipeout });
  assert.equal(r.winner, 'mafia');
  assert.equal(r.reason, 'citizensWipedOut');
});

test('미션 100% → 시민 승리', () => {
  const r = checkWin({ aliveByCamp: { mafia: 2, citizen: 5 }, missionProgress: { done: 20, total: 20 }, settings: parity });
  assert.equal(r.winner, 'citizen');
  assert.equal(r.reason, 'missionsComplete');
});

test('미션 99%는 승리 아님, 미션 총량 0이면 미션 승리 없음', () => {
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 5 }, missionProgress: { done: 19, total: 20 }, settings: parity }).winner, null);
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 5 }, missionProgress: { done: 0, total: 0 }, settings: parity }).winner, null);
});

test('마피아 0명 → 시민 승리 (어떤 모드든)', () => {
  for (const settings of [parity, wipeout]) {
    const r = checkWin({ aliveByCamp: { mafia: 0, citizen: 3 }, settings });
    assert.equal(r.winner, 'citizen');
    assert.equal(r.reason, 'allMafiaEliminated');
  }
});

test('입력에 직업 이름이 없어도 동작하고, 모르는 진영(중립)이 있어도 깨지지 않음', () => {
  const r = checkWin({ aliveByCamp: { mafia: 1, citizen: 3, neutral: 1 }, settings: parity });
  assert.equal(r.winner, null);
});

test('countAliveByCamp: 직업의 countsAs로만 집계, 사망자 제외', () => {
  const players = [
    { alive: true, roleId: 'mafia' },
    { alive: false, roleId: 'mafia' },
    { alive: true, roleId: 'citizen' },
    { alive: true, roleId: 'citizen' },
    { alive: false, roleId: 'citizen' },
  ];
  assert.deepEqual(countAliveByCamp(players, getRole), { mafia: 1, citizen: 2 });
});

test('미션 승리 조건 %(missionWinPercent): 70%면 14/20에서 승리 · 13/20은 아님 · 최소 1단계', async () => {
  const { missionGoal } = await import('../shared/constants.js');
  const s70 = { ...parity, missionWinPercent: 70 };
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 5 }, missionProgress: { done: 14, total: 20 }, settings: s70 }).reason, 'missionsComplete');
  assert.equal(checkWin({ aliveByCamp: { mafia: 1, citizen: 5 }, missionProgress: { done: 13, total: 20 }, settings: s70 }).winner, null);
  assert.equal(missionGoal(20, { missionWinPercent: 80 }), 16);
  assert.equal(missionGoal(7, { missionWinPercent: 70 }), 5); // 4.9 → 5 (올림)
  assert.equal(missionGoal(1, { missionWinPercent: 50 }), 1);
  assert.equal(missionGoal(0, { missionWinPercent: 50 }), 0);
  assert.equal(missionGoal(20, {}), 20, '설정이 없으면 100%');
});
