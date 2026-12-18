// 체험 모드 — 혼자 들어가 실제 게임을 그대로 해 보는 방.
//  - 대기실 없이 바로 ROLE_REVEAL(카운트다운) → PLAYING, 처음엔 시민(구성표의 시민 filler)
//  - 가만히 서 있는 봇: 스폰 원의 내 반대편 1명 + 몇몇 방에 1명씩. 연결 끊긴 사람과 같은 취급(멈춤·킬 대상·신고 가능·회의 기권)
//  - 승패 판정은 실제와 같다(미션 완료 = 시민 승리, 봇을 다 잡으면 마피아 승리 …). 직업 바꾸기 · 봇 되살리기
//  - 방 목록에 안 나오고 아무도 들어올 수 없다
// 시스템 코드는 직업 ID로 분기하지 않는다 — 여기서도 직업은 레지스트리·구성표 데이터로만 다룬다.
import { WORLD } from '../shared/constants.js';
import { DISTRIBUTION_TABLE } from './roles/distribution.js';
import { hasRole, getRole, listRoles, callRoleHook } from './roles/index.js';
import { spawnPoints, circleFree } from './systems/movement.js';
import { roomIdAt } from './map/buildMap.js';
import { assignMissions, cancelMissionSession } from './systems/missions.js';
import { clearBodies } from './systems/kill.js';
import { releaseBelly } from './systems/belly.js';

/** 봇이 서 있을 방(있는 것만 쓴다) — 허브는 반대편 봇이 맡는다 */
export const PRACTICE_BOT_ROOMS = ['galley', 'medbay', 'engine', 'power', 'bridge', 'cargo'];
export const PRACTICE_BOT_NAMES = ['더미 1', '더미 2', '더미 3', '더미 4', '더미 5', '더미 6', '더미 7'];

/** 체험 시작 직업 = 시민 진영 기본 직업(구성표 데이터) */
export const practiceStartRole = () => DISTRIBUTION_TABLE.citizen.filler;

/** 체험에서 고를 수 있는 직업: 등록된 전부(이름·팀·아이콘은 /api/roles와 같다) */
export function practiceRoleOk(roleId) {
  return typeof roleId === 'string' && hasRole(roleId) && listRoles().some((r) => r.id === roleId);
}

/** 방 안에서 봇이 설 빈 자리: 방 가운데에서 바깥으로, 소품·미션 지점·벤트와 겹치지 않는 첫 칸 */
function spotInRoom(map, grid, room) {
  const cx = room.x + room.w / 2, cy = room.y + room.h / 2;
  const avoid = [...map.objects, ...map.vents];
  let best = null, bestD = Infinity;
  for (let ty = room.y; ty < room.y + room.h; ty++) {
    for (let tx = room.x; tx < room.x + room.w; tx++) {
      if (roomIdAt(map, tx, ty) !== room.id) continue;
      const x = tx + 0.5, y = ty + 0.5;
      if (!circleFree(grid, x * WORLD.TILE, y * WORLD.TILE, WORLD.PLAYER_RADIUS + 4)) continue;
      if (avoid.some((o) => Math.hypot(o.x - x, o.y - y) < 1.8)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

/** 봇 자리 목록(타일): [0] = 스폰 원의 내 반대편, 나머지 = 방마다 하나 */
export function practiceBotSpots(map, grid) {
  const pts = spawnPoints(map, grid, 2).map((p) => ({ x: p.x / WORLD.TILE, y: p.y / WORLD.TILE }));
  const spots = [pts[1]];
  for (const id of map.practiceRooms?.length ? map.practiceRooms : PRACTICE_BOT_ROOMS) {
    const room = map.rooms.find((r) => r.id === id);
    const s = room && spotInRoom(map, grid, room);
    if (s) spots.push(s);
  }
  return { self: pts[0], bots: spots };
}

function placeAt(game, p, s) {
  p.x = s.x * WORLD.TILE;
  p.y = s.y * WORLD.TILE;
  p.inputQueue.length = 0;
  p.moveBudget = 0;
  p.moving = false;
  p.facing = s.x < game.map.emergency.x ? 1 : -1;
  p.roomId = roomIdAt(game.map, Math.floor(s.x), Math.floor(s.y));
}

/**
 * Game에 붙는 체험 모드 객체. game.practice로 접근한다.
 * place(game): 라운드 시작(placeAtSpawns 직후)마다 나는 스폰 원 위쪽, 살아 있는 봇은 제자리로.
 */
export function makePractice(map, grid) {
  const spots = practiceBotSpots(map, grid);
  return {
    spots,
    place(game, { botsOnly = false } = {}) {
      let i = 0;
      for (const p of game.players.values()) {
        if (!p.bot) { if (!botsOnly) placeAt(game, p, spots.self); continue; }
        const s = spots.bots[i++ % spots.bots.length];
        if (p.alive && !p.eatenBy) placeAt(game, p, s);
      }
    },
  };
}

/** 봇 수 = 자리 수 */
export function practiceBotCount(map, grid) {
  return practiceBotSpots(map, grid).bots.length;
}

/**
 * 내 직업 바꾸기 (PLAYING). 직업 상태·쿨타임·횟수·미션을 새로, 죽어 있었으면 되살린다.
 * @returns {{ok:boolean, reason?:string}}
 */
export function changePracticeRole(game, playerId, roleId) {
  const p = game.getPlayer(playerId);
  if (!p || p.bot) return { ok: false, reason: 'player' };
  if (!practiceRoleOk(roleId)) return { ok: false, reason: 'role' };
  cancelMissionSession(game, p, 'cancelled');
  releaseBelly(game, p); // 아옵이었으면 삼킨 봇은 그 자리에 나온다
  p.vent = null;
  p.roleId = roleId;
  p.state = {};
  p.abilityUses = {};
  p.unlocked = undefined;
  p.pointers = undefined;
  p.waiting = undefined;
  p.whistleTo = undefined; // 휘슬 표시도 지운다(직업을 바꾸면 남아 있던 버그)
  p.infection = null;
  p.eatenBy = null;
  if (!p.alive) { p.alive = true; p.ghost = false; placeAt(game, p, game.practice.spots.self); } // 유령은 벽 속에 있을 수 있다 → 스폰 자리로
  game.marks?.clear();
  const now = game.now();
  p.cooldowns = {};
  // 체험이니 능력은 바로 써 볼 수 있게(초기 쿨타임 없음)
  for (const a of getRole(roleId).abilities ?? []) p.cooldowns[a.id] = now;
  callRoleHook(roleId, 'onAssigned', game.ctxFor(p));
  assignMissions(game); // 봇은 미션이 없으니 내 목록만 새로 (진짜/가짜는 직업 속성)
  return { ok: true };
}

/** 봇 전부 되살리기 (PLAYING): 시체 정리, 배 속에서 꺼내고 제자리로. 나는 그대로 */
export function resetPracticeBots(game) {
  for (const p of game.players.values()) {
    if (!p.bot) continue;
    p.alive = true;
    p.ghost = false;
    p.eatenBy = null;
    p.infection = null;
    p.vent = null;
    game.marks?.delete(p.id);
  }
  clearBodies(game);
  if (game.bombs) game.bombs = game.bombs.filter((b) => !game.getPlayer(b.holderId)?.bot); // 봇이 든 폭탄은 없앤다
  game.declaredWin = null;
  game.practice.place(game, { botsOnly: true }); // 나는 그 자리 그대로
  return { ok: true };
}

/** 체험 방 설정: 특수 직업·연인 없음(직업은 체험에서 직접 고른다) */
export function practiceSettings(base, mapId) {
  const s = { ...base };
  if (mapId) s.map = mapId;
  for (const k of Object.keys(s)) if (/^role[A-Z]/.test(k)) s[k] = 0;
  s.loversPairs = 0;
  return s;
}
