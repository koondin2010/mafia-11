// 직업 레지스트리.
// 새 직업 추가 = 파일 1개 + 아래 ROLE_DEFS에 한 줄. 시스템 코드는 수정하지 않는다.
import { randomInt } from 'node:crypto';
import { TEAMS, PHASE } from '../../shared/constants.js';
import { resolveMafiaCount } from '../settings.js';
import { buildRoleList, DISTRIBUTION_TABLE } from './distribution.js';
import mafia from './mafia.js';
import citizen from './citizen.js';

/** ▼ 등록된 직업 목록 — 새 직업은 여기에 추가 */
const ROLE_DEFS = [mafia, citizen];

export const HOOK_NAMES = Object.freeze([
  'onAssigned', 'onKillAttempt', 'onDeath', 'onMeetingStart',
  'onVoteCast', 'onVoteResolved', 'onMissionComplete', 'onRoundStart',
]);
const TARGET_TYPES = ['nearbyPlayer', 'player', 'self', 'none'];
const VISION_SETTINGS = ['visionCrew', 'visionMafia'];
const PHASES = Object.values(PHASE);

const registry = new Map();

/** 정의 스키마 검증. 문제가 있으면 부팅 중 에러를 던진다. */
export function validateRoleDef(def) {
  const errs = [];
  const need = (cond, msg) => { if (!cond) errs.push(msg); };
  need(def && typeof def === 'object', '정의가 객체가 아님');
  if (errs.length) throw new Error(`[roles] ${errs.join(', ')}`);

  need(typeof def.id === 'string' && /^[a-z][a-zA-Z0-9_]*$/.test(def.id), 'id(소문자 시작 문자열) 필요');
  need(typeof def.name === 'string' && def.name.length > 0, 'name 필요');
  need(TEAMS.includes(def.team), `team은 ${TEAMS.join('|')} 중 하나`);
  need(TEAMS.includes(def.countsAs), `countsAs는 ${TEAMS.join('|')} 중 하나`);
  need(typeof def.description === 'string', 'description 필요');
  need(typeof def.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(def.color), 'color(#rrggbb) 필요');
  need(typeof def.hasMissions === 'boolean', 'hasMissions(boolean) 필요');
  need(typeof def.seesTeammates === 'boolean', 'seesTeammates(boolean) 필요');
  need(VISION_SETTINGS.includes(def.visionSetting), `visionSetting은 ${VISION_SETTINGS.join('|')} 중 하나`);
  need(Array.isArray(def.abilities), 'abilities(배열) 필요');
  for (const [i, a] of (def.abilities ?? []).entries()) {
    const at = `abilities[${i}]`;
    need(a && typeof a.id === 'string', `${at}.id 필요`);
    need(a && typeof a.name === 'string', `${at}.name 필요`);
    need(a && typeof a.key === 'string' && a.key.length === 1, `${at}.key(한 글자) 필요`);
    need(a && (a.cooldown === null || typeof a.cooldown === 'string' || typeof a.cooldown === 'number'), `${at}.cooldown은 설정키|숫자|null`);
    need(a && TARGET_TYPES.includes(a.target), `${at}.target은 ${TARGET_TYPES.join('|')}`);
    need(a && Array.isArray(a.usableIn) && a.usableIn.every((p) => PHASES.includes(p)), `${at}.usableIn(페이즈 배열) 필요`);
    need(a && typeof a.canUse === 'function', `${at}.canUse(함수) 필요`);
    need(a && typeof a.use === 'function', `${at}.use(함수) 필요`);
  }
  need(def.hooks === undefined || (def.hooks && typeof def.hooks === 'object'), 'hooks는 객체');
  for (const [k, fn] of Object.entries(def.hooks ?? {})) {
    need(HOOK_NAMES.includes(k), `알 수 없는 훅: ${k}`);
    need(typeof fn === 'function', `훅 ${k}는 함수여야 함`);
  }
  if (errs.length) throw new Error(`[roles] 직업 정의 오류 (${def.id ?? '?'}): ${errs.join(', ')}`);
}

export function registerRole(def) {
  validateRoleDef(def);
  if (registry.has(def.id)) throw new Error(`[roles] 중복된 직업 id: ${def.id}`);
  registry.set(def.id, Object.freeze({ hooks: {}, ...def }));
}

export function getRole(id) {
  const r = registry.get(id);
  if (!r) throw new Error(`[roles] 등록되지 않은 직업: ${id}`);
  return r;
}

export function hasRole(id) {
  return registry.has(id);
}

export function listRoles() {
  return [...registry.values()];
}

/** 클라에 보내도 되는 공개 정의(함수 제외). 본인 직업 공개 시 사용. */
export function serializeRole(role) {
  return {
    id: role.id,
    name: role.name,
    team: role.team,
    color: role.color,
    description: role.description,
    hasMissions: role.hasMissions,
    visionSetting: role.visionSetting,
    abilities: role.abilities.map((a) => ({
      id: a.id, name: a.name, key: a.key, description: a.description ?? '',
      cooldown: a.cooldown, target: a.target, usableIn: a.usableIn, uses: a.uses ?? null,
    })),
  };
}

/** 직업 훅 호출 (정의되지 않은 훅은 무시). 시스템 코드는 직업 ID 대신 이걸 쓴다. */
export function callRoleHook(roleId, hookName, ctx) {
  const fn = getRole(roleId).hooks?.[hookName];
  if (typeof fn === 'function') return fn(ctx);
  return undefined;
}

/* ───────── 배정 ───────── */

function shuffle(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 직업 배정. 랜덤은 서버에서만.
 * @param {Array<{id:string}>} players
 * @param {object} settings
 * @param {{ rand?: (n:number)=>number, table?: object }} opts  rand(n) → 0..n-1 정수
 * @returns {Map<string, string>} playerId → roleId
 */
export function assignRoles(players, settings, opts = {}) {
  const rand = opts.rand ?? ((n) => randomInt(n));
  const n = players.length;
  const mafiaCount = resolveMafiaCount(n, settings.mafiaCount);
  const roleIds = buildRoleList(
    { playerCount: n, slots: { mafia: mafiaCount, citizen: n - mafiaCount } },
    opts.table ?? DISTRIBUTION_TABLE,
  );
  for (const id of roleIds) getRole(id); // 구성표에 미등록 직업이 있으면 여기서 에러
  shuffle(roleIds, rand);
  const order = shuffle(players.map((p) => p.id), rand);
  return new Map(order.map((pid, i) => [pid, roleIds[i]]));
}

/* ───────── 정보 노출 ───────── */

/**
 * viewer가 target의 직업을 볼 수 있으면 공개 정보, 아니면 null.
 * 모든 상태 전송은 반드시 이 함수를 거친다.
 * 규칙: 본인 → 보임 / seesTeammates 직업은 같은 팀 → 보임 / 게임 종료(revealAll) → 전원 / 그 외 숨김
 * @param {{id:string, roleId?:string|null}} viewer
 * @param {{id:string, roleId?:string|null}} target
 * @param {{ revealAll?: boolean }} opts
 */
export function getVisibleRoleInfo(viewer, target, opts = {}) {
  if (!target?.roleId) return null;
  const tRole = getRole(target.roleId);
  const info = { id: tRole.id, name: tRole.name, team: tRole.team, color: tRole.color };
  if (opts.revealAll) return info;
  if (!viewer?.roleId) return null;
  if (viewer.id === target.id) return info;
  const vRole = getRole(viewer.roleId);
  if (vRole.seesTeammates && vRole.team === tRole.team) return info;
  return null;
}

// 부팅 시 등록(검증 실패하면 서버가 뜨지 않는다)
for (const def of ROLE_DEFS) registerRole(def);
