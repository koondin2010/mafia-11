// 직업 계약 테스트 — 레지스트리에 등록된 "모든" 직업을 돈다. 직업이 늘어나도 이 파일은 고칠 필요가 없다.
// 새 직업이 여기서 깨지면: 정의 스키마 · 정보 노출 · 훅 안전성 · 승패 집계 중 어디가 시스템 계약을 어겼는지 메시지가 알려 준다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIMING, PHASE, MEETING_CAUSE, TEAMS } from '../shared/constants.js';
import { Lobby } from '../server/lobby.js';
import { listRoles, getRole, validateRoleDef, getVisibleRoleInfo, HOOK_NAMES } from '../server/roles/index.js';
import { countAliveByCamp } from '../server/systems/winCheck.js';
import { ICON_NAMES } from '../client/js/icons.js';
import { setupRoom, seededRand } from './_helpers.js';

const START = TIMING.ROLE_REVEAL_COUNTDOWN_MS + TIMING.ROLE_REVEAL_SHOW_MS + TIMING.MAP_INTRO_MS;
const ROLES = listRoles();

/** 6명 게임을 시작하고 PLAYING까지. 직업은 나중에 덮어쓴다 */
function playingGame(seed = 1) {
  const env = setupRoom(Lobby, 6, { rand: seededRand(seed) });
  env.lobby.handle(env.host, { t: 'startGame' });
  env.clock.advance(START);
  assert.equal(env.room.game.phase, PHASE.PLAYING);
  return env;
}

/** 시스템이 보는 문자열 중 "그 직업"을 가리키는 것들 (id·이름) */
const markers = (role) => [role.id, role.name];

test('계약: 등록된 직업이 하나 이상이고 id가 겹치지 않는다', () => {
  assert.ok(ROLES.length >= 2);
  assert.equal(new Set(ROLES.map((r) => r.id)).size, ROLES.length);
});

for (const role of ROLES) {
  test(`계약[${role.id}] 정의 스키마 · 필수 필드 · 능력 시그니처 · 아이콘`, () => {
    assert.doesNotThrow(() => validateRoleDef(role));
    assert.ok(TEAMS.includes(role.team) && TEAMS.includes(role.countsAs));
    assert.ok(['visionCrew', 'visionMafia'].includes(role.visionSetting));
    assert.equal(typeof role.fakeMissions, 'boolean');
    assert.ok(role.voteWeight >= 0 && role.voteWeight <= 10);
    if (role.iconId) assert.ok(ICON_NAMES.includes(role.iconId), `아이콘 ${role.iconId}가 icons.js에 없음`);
    for (const a of role.abilities) {
      assert.ok(Array.isArray(a.phases) && a.phases.length, 'phases 기본값 채워짐');
      assert.ok(Array.isArray(a.usableIn) && a.usableIn.length);
      if (a.canTarget) assert.ok(a.canTarget.length <= 2, 'canTarget(ctx, target)');
      assert.ok(a.canUse.length <= 1, 'canUse(ctx)');
      assert.ok(a.use.length <= 3, 'use(ctx, target, ability)');
      if (a.iconId) assert.ok(ICON_NAMES.includes(a.iconId), `능력 아이콘 ${a.iconId}가 icons.js에 없음`);
    }
    for (const k of Object.keys(role.hooks ?? {})) assert.ok(HOOK_NAMES.includes(k));
  });

  test(`계약[${role.id}] getVisibleRoleInfo: 본인·동료·유령·종료 규칙만`, () => {
    for (const viewerRole of ROLES) {
      const viewer = { id: 'v', roleId: viewerRole.id, alive: true };
      const target = { id: 't', roleId: role.id, alive: true };
      const info = getVisibleRoleInfo(viewer, target, { settings: { ghostSeesRoles: false } });
      const expected = viewerRole.seesTeammates && viewerRole.team === role.team;
      assert.equal(!!info, expected, `${viewerRole.id}가 ${role.id}를 ${expected ? '봐야' : '못 봐야'} 함`);
      // 유령: 옵션이 꺼져 있으면 못 본다(동료 규칙 제외), 켜면 본다
      const ghost = { ...viewer, alive: false };
      assert.equal(!!getVisibleRoleInfo(ghost, target, { settings: { ghostSeesRoles: true } }), true);
      assert.equal(!!getVisibleRoleInfo(ghost, target, { settings: { ghostSeesRoles: false } }), expected);
    }
    assert.ok(getVisibleRoleInfo({ id: 't', roleId: role.id, alive: true }, { id: 't', roleId: role.id }), '본인은 항상');
    assert.ok(getVisibleRoleInfo(null, { id: 't', roleId: role.id }, { revealAll: true }), 'GAME_OVER 전원 공개');
    assert.equal(getVisibleRoleInfo(null, { id: 't', roleId: role.id }, {}), null);
  });

  test(`계약[${role.id}] 스냅샷 · 회의 · fullState에 이 직업이 (볼 수 없는 사람에게) 새지 않는다`, () => {
    const { lobby, room } = playingGame(3);
    const game = room.game;
    const [viewer, target, ...rest] = game.playerList();
    viewer.roleId = 'citizen';
    target.roleId = role.id;
    for (const p of rest) p.roleId = 'citizen';
    if (role.id === 'citizen') return; // 보는 사람과 같은 직업이면 자기 직업 문자열과 구분할 수 없다 — 위 규칙 테스트로 충분
    target.x = viewer.x + 30; target.y = viewer.y; // 시야 안
    const leaks = (obj, where) => {
      const s = JSON.stringify(obj);
      for (const mk of markers(role)) assert.equal(s.includes(`"${mk}"`), false, `${where}에 ${mk}`);
    };
    const snap = game.buildSnapshot(viewer);
    assert.ok(snap.others.some((o) => o.id === target.id));
    leaks(snap, '스냅샷');
    game.callMeeting(MEETING_CAUSE.REPORT, viewer.id);
    const ms = lobby.meetingStartFor(room, game, viewer);
    leaks(ms.players, 'meetingStart.players');
    const fs = lobby.buildFullState(room, viewer.id);
    leaks({ players: fs.room.players, teammates: fs.role.teammates, snap: fs.snapshot, meeting: fs.meeting?.start.players }, 'fullState');
  });

  test(`계약[${role.id}] 훅·능력을 최소 컨텍스트로 불러도 예외가 없다`, () => {
    const { room } = playingGame(5);
    const game = room.game;
    const [me, other, killer] = game.playerList();
    me.roleId = role.id;
    other.x = me.x + 20; other.y = me.y;
    const body = { id: 'b1', playerId: other.id, color: other.color, x: me.x + 10, y: me.y, roomId: me.roomId };
    const extra = {
      killer, victim: me, cause: 'kill', body, target: other, outcome: { ejectedId: null, reason: 'skip' },
      meeting: { cause: MEETING_CAUSE.REPORT }, round: 1, missionId: 'x', stepIndex: 0,
    };
    for (const name of HOOK_NAMES) {
      const fn = role.hooks?.[name];
      if (typeof fn !== 'function') continue;
      assert.doesNotThrow(() => fn(game.ctxFor(me, extra)), `훅 ${name}`);
    }
    game.flushActions();
    for (const a of role.abilities) {
      const ctx = game.ctxFor(me);
      assert.doesNotThrow(() => a.canUse(ctx), `${a.id}.canUse`);
      if (a.canTarget) {
        assert.doesNotThrow(() => a.canTarget(ctx, other), `${a.id}.canTarget(player)`);
        assert.doesNotThrow(() => a.canTarget(ctx, body), `${a.id}.canTarget(body)`);
      }
    }
    // 실제 사용 경로(검증 포함)로 한 번씩 — 결과는 상관없고 예외·서버 상태 붕괴가 없어야 한다
    for (const a of role.abilities) {
      if (game.phase !== PHASE.PLAYING) break;
      me.cooldowns[a.id] = 0;
      if (a.target === 'nearbyBody') game.bodies.push({ ...body, id: `b-${a.id}` });
      const targetId = a.target === 'nearbyBody' ? `b-${a.id}` : other.id;
      let r;
      assert.doesNotThrow(() => { r = game.useAbility(me.id, { id: a.id, targetId }); }, `${a.id} 사용`);
      assert.equal(typeof r.ok, 'boolean');
    }
  });

  test(`계약[${role.id}] 승패 집계는 팀/진영(countsAs)으로만`, () => {
    const alive = countAliveByCamp([{ alive: true, roleId: role.id }], getRole);
    assert.equal(alive[role.countsAs], 1);
    const dead = countAliveByCamp([{ alive: false, roleId: role.id }], getRole);
    assert.equal(Object.values(dead).reduce((a, b) => a + b, 0), 0);
  });
}
