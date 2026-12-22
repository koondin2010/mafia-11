// 직업 레지스트리.
// 새 직업 추가 = 파일 1개 + 아래 ROLE_DEFS에 한 줄. 시스템 코드는 수정하지 않는다.
import { randomInt } from 'node:crypto';
import { TEAM, TEAMS, PHASE, ABILITY_PHASES, SETTINGS_SCHEMA } from '../../shared/constants.js';
import { resolveMafiaCount } from '../settings.js';
import { buildRoleList, DISTRIBUTION_TABLE } from './distribution.js';
import mafia from './mafia.js';
import citizen from './citizen.js';
import goose from './goose.js';
import mechanic from './mechanic.js';
import vigilante from './vigilante.js';
import gunner from './gunner.js';
import plague from './plague.js';
import psycho from './psycho.js';
import undertaker from './undertaker.js';
import politician from './politician.js';
import medium from './medium.js';
import spy from './spy.js';
import disciplinarian from './disciplinarian.js';
import whistleblower from './whistleblower.js';
import aop from './aop.js';
import bomber from './bomber.js';
import sniper from './sniper.js';
import detective from './detective.js';
import stalker from './stalker.js';
import psychosocio from './psychosocio.js';

/** ▼ 등록된 직업 목록 — 새 직업은 여기에 추가 */
const ROLE_DEFS = [mafia, gunner, plague, spy, disciplinarian, bomber, sniper, citizen, goose, mechanic, vigilante, undertaker, politician, medium, whistleblower, detective, stalker, psychosocio, psycho, aop]; // 사이코소시오패스는 둘이 한 쌍이라 다른 중립보다 먼저(자리가 모자라 한 명만 들어가지 않게)

/**
 * 훅 이름. 반환값은 onKillAttempt만 의미가 있다({ cancel: true, reason }이면 킬 취소). 나머지 훅의 반환값은 무시한다.
 *  - onKillAttempt(ctx: { killer, victim })  피해자 직업에서 호출
 *  - onDeath(ctx: { killer, cause, body? })   피해자 직업에서 호출 (cause: 'kill' | 'eject' | 'plague')
 *  - onKill(ctx: { victim })                  킬러 직업에서 호출
 *  - onMeetingStart(ctx: { meeting })         전원(회의 시작 직후)
 *  - onVoteCast(ctx: { target })              투표한 사람 직업에서 (target = playerId | 'skip')
 *  - onVoteResolved(ctx: { outcome })         전원(집계 직후, 읽기 전용)
 *  - onFakeMissionComplete(ctx: { missionId, missionDone, allDone })  가짜 미션 단계를 끝낸 사람 직업에서
 */
export const HOOK_NAMES = Object.freeze([
  'onAssigned', 'onKillAttempt', 'onDeath', 'onKill', 'onMeetingStart',
  'onVoteCast', 'onVoteResolved', 'onMissionComplete', 'onFakeMissionComplete', 'onRoundStart',
]);
const TARGET_HINTS = ['any', 'notTeammates', 'uninfectedBody', 'unexaminedBody', 'unmarked', 'pointed']; // pointed = 내 화살표가 가리키는 사람만(사이코소시오패스)
const TARGET_TYPES = ['nearbyPlayer', 'nearbyBody', 'nearbyVent', 'player', 'anyAlivePlayer', 'self', 'none'];
const ABILITY_FX = ['shot'];
const ABILITY_FACES = ['kill', 'killIcon']; // HUD 능력 버튼 모양
const PHASE_KEYS = Object.keys(ABILITY_PHASES); // 'playing' | 'meeting'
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
  need(def.fakeMissions === undefined || typeof def.fakeMissions === 'boolean', 'fakeMissions는 boolean(선택, 기본 = !hasMissions)');
  need(typeof def.seesTeammates === 'boolean', 'seesTeammates(boolean) 필요');
  need(VISION_SETTINGS.includes(def.visionSetting), `visionSetting은 ${VISION_SETTINGS.join('|')} 중 하나`);
  need(def.voteWeight === undefined || (typeof def.voteWeight === 'number' && def.voteWeight >= 0 && def.voteWeight <= 10), 'voteWeight는 0~10 숫자(선택, 기본 1)');
  need(def.canVent === undefined || typeof def.canVent === 'boolean', 'canVent는 boolean(선택, 기본 false)');
  need(def.revealNameOnEject === undefined || typeof def.revealNameOnEject === 'boolean', 'revealNameOnEject은 boolean(선택 — 추방되면 직업 이름까지 공개)');
  need(def.ejectImmune === undefined || typeof def.ejectImmune === 'boolean', 'ejectImmune은 boolean(선택 — 투표로 추방되지 않음)');
  need(def.canSabotage === undefined || typeof def.canSabotage === 'boolean', 'canSabotage는 boolean(선택, 기본 = 마피아팀)');
  need(def.seesInfection === undefined || typeof def.seesInfection === 'boolean', 'seesInfection은 boolean(선택 — 감염된 시체 표식을 본다)');
  need(def.soloKiller === undefined || typeof def.soloKiller === 'boolean', 'soloKiller는 boolean(선택 — 혼자 남으면 단독 승리)');
  need(def.ventCooldown === undefined || (typeof def.ventCooldown === 'number' && def.ventCooldown >= 0), 'ventCooldown은 0 이상 초(선택 — 벤트에서 나온 뒤 다시 들어가기까지)');
  need(def.ventMaxSec === undefined || (typeof def.ventMaxSec === 'number' && def.ventMaxSec >= 0), 'ventMaxSec는 0 이상 초(0 = 제한 없음)(선택 — 벤트 안에 머무를 수 있는 시간, 다 되면 강제로 나온다)');
  need(def.whistleToMarked === undefined || typeof def.whistleToMarked === 'boolean', 'whistleToMarked는 boolean(선택 — 누군가에게 죽으면 마지막으로 휘슬을 건 사람에게 범인을 알린다)');
  need(def.extraMissions === undefined || (Number.isInteger(def.extraMissions) && def.extraMissions >= 0 && def.extraMissions <= 10), 'extraMissions는 0~10 정수(선택 — 미션을 더 받는다)');
  need(def.iconId === undefined || typeof def.iconId === 'string', 'iconId는 문자열(선택, 클라 icons.js의 직업 아이콘)');
  need(def.countSetting === undefined || (typeof def.countSetting === 'string' && ['int', 'bool'].includes(SETTINGS_SCHEMA[def.countSetting]?.type)), 'countSetting은 int|bool 설정 키(선택)');
  need(Array.isArray(def.abilities), 'abilities(배열) 필요');
  for (const [i, a] of (def.abilities ?? []).entries()) {
    const at = `abilities[${i}]`;
    need(a && typeof a.id === 'string', `${at}.id 필요`);
    need(a && typeof a.name === 'string', `${at}.name 필요`);
    need(a && typeof a.key === 'string' && a.key.length === 1, `${at}.key(한 글자) 필요`);
    need(a && (a.cooldown === null || typeof a.cooldown === 'string' || typeof a.cooldown === 'number'), `${at}.cooldown은 설정키|숫자|null`);
    need(a && TARGET_TYPES.includes(a.target), `${at}.target은 ${TARGET_TYPES.join('|')}`);
    need(a && (a.phases === undefined || (Array.isArray(a.phases) && a.phases.length && a.phases.every((p) => PHASE_KEYS.includes(p)))), `${at}.phases는 ${PHASE_KEYS.join('|')} 배열(선택, 기본 ['playing'])`);
    need(a && (a.usableIn === undefined || (Array.isArray(a.usableIn) && a.usableIn.every((p) => PHASES.includes(p)))), `${at}.usableIn은 페이즈 배열(선택 — 보통 phases로 충분)`);
    need(a && (a.uses === undefined || a.uses === null || (Number.isInteger(a.uses) && a.uses > 0)), `${at}.uses는 양의 정수|null`);
    need(a && typeof a.canUse === 'function', `${at}.canUse(함수) 필요`);
    need(!a || a.canTarget === undefined || typeof a.canTarget === 'function', `${at}.canTarget은 함수(선택)`);
    need(!a || a.range === undefined || a.range === null || typeof a.range === 'string' || typeof a.range === 'number', `${at}.range는 설정키|타일수|null`);
    need(!a || a.initialCooldown === undefined || a.initialCooldown === null || typeof a.initialCooldown === 'string' || typeof a.initialCooldown === 'number', `${at}.initialCooldown은 설정키|숫자|null`);
    need(!a || a.iconId === undefined || typeof a.iconId === 'string', `${at}.iconId는 문자열(선택)`);
    need(!a || a.targetHint === undefined || TARGET_HINTS.includes(a.targetHint), `${at}.targetHint는 ${TARGET_HINTS.join('|')}`);
    need(!a || !['nearbyPlayer', 'nearbyBody'].includes(a.target) || a.range !== undefined, `${at}: target 'nearbyPlayer'|'nearbyBody'는 range 필요`);
    need(!a || a.rangeBonus === undefined || (typeof a.rangeBonus === 'number' && a.rangeBonus >= 0 && a.rangeBonus <= 10), `${at}.rangeBonus는 0~10 타일(선택)`);
    need(!a || a.cooldownScale === undefined || (typeof a.cooldownScale === 'number' && a.cooldownScale > 0 && a.cooldownScale <= 10), `${at}.cooldownScale은 0 초과 10 이하(선택, 기본 1)`);
    need(!a || a.unlimitedWhenAlone === undefined || typeof a.unlimitedWhenAlone === 'boolean', `${at}.unlimitedWhenAlone은 boolean(선택)`);
    need(!a || a.resetWithKill === undefined || typeof a.resetWithKill === 'boolean', `${at}.resetWithKill은 boolean(선택)`);
    need(!a || a.teleport === undefined || typeof a.teleport === 'boolean', `${at}.teleport는 boolean(선택, 기본 KILL.TELEPORT)`);
    need(!a || a.fx === undefined || ABILITY_FX.includes(a.fx), `${at}.fx는 ${ABILITY_FX.join('|')}(선택)`);
    need(!a || a.locked === undefined || typeof a.locked === 'boolean', `${at}.locked는 boolean(선택 — 처음엔 못 쓰고 game.unlockAbility로 해금)`);
    need(!a || a.showLocked === undefined || typeof a.showLocked === 'boolean', `${at}.showLocked는 boolean(선택 — 잠겨 있어도 버튼을 꺼진 채 보여 줌)`);
    need(!a || a.lockedIcon === undefined || typeof a.lockedIcon === 'string', `${at}.lockedIcon은 문자열(선택 — 잠긴 동안 버튼 아이콘)`);
    need(!a || a.lockedName === undefined || typeof a.lockedName === 'string', `${at}.lockedName은 문자열(선택 — 잠긴 동안 버튼 이름)`);
    need(!a || a.gold === undefined || typeof a.gold === 'boolean', `${at}.gold는 boolean(선택 — 황금 버튼 표시)`);
    need(!a || a.sound === undefined || (typeof a.sound === 'string' && /^[a-zA-Z]{1,24}$/.test(a.sound)), `${at}.sound는 효과음 이름(선택 — 쓸 때 본인에게만 들리는 소리, 클라 sound.js)`);
    need(!a || a.face === undefined || ABILITY_FACES.includes(a.face), `${at}.face는 ${ABILITY_FACES.join('|')}(선택 — 버튼 모양: kill = KILL 글자, killIcon = 아이콘 + 작은 KILL, 없으면 아이콘만)`);
    need(!a || a.slot === undefined || typeof a.slot === 'string', `${at}.slot은 문자열(선택 — 같은 slot 능력은 버튼 하나를 나눠 쓴다)`);
    need(!a || a.guessRoles === undefined || typeof a.guessRoles === 'boolean', `${at}.guessRoles는 boolean(선택 — 회의 시작 때 이번 판 마피아팀이 아닌 직업 목록을 받는다)`);
    need(a && typeof a.use === 'function', `${at}.use(함수) 필요`);
  }
  need(def.hooks === undefined || (def.hooks && typeof def.hooks === 'object'), 'hooks는 객체');
  for (const [k, fn] of Object.entries(def.hooks ?? {})) {
    need(HOOK_NAMES.includes(k), `알 수 없는 훅: ${k}`);
    need(typeof fn === 'function', `훅 ${k}는 함수여야 함`);
  }
  if (errs.length) throw new Error(`[roles] 직업 정의 오류 (${def.id ?? '?'}): ${errs.join(', ')}`);
}

const testRoleIds = new Set();

/**
 * 직업 등록. { test: true }로 등록한 직업만 unregisterRole로 지울 수 있다(테스트 전용 가드).
 * 테스트에서 가짜 직업(예: 킬을 막는 방어형)을 코드 수정 없이 끼워 넣을 때 쓴다.
 */
export function registerRole(def, { test = false } = {}) {
  validateRoleDef(def);
  if (registry.has(def.id)) throw new Error(`[roles] 중복된 직업 id: ${def.id}`);
  // 기본값 채우기: phases → 실제 페이즈 목록(usableIn), voteWeight, canVent
  const abilities = def.abilities.map((a) => {
    const phases = a.phases ?? ['playing'];
    return Object.freeze({ ...a, phases, usableIn: a.usableIn ?? phases.flatMap((k) => ABILITY_PHASES[k]), uses: a.uses ?? null });
  });
  registry.set(def.id, Object.freeze({
    hooks: {}, ...def, abilities,
    fakeMissions: def.fakeMissions ?? !def.hasMissions,
    voteWeight: def.voteWeight ?? 1,
    canVent: def.canVent ?? false,
    ejectImmune: def.ejectImmune ?? false,
    revealNameOnEject: def.revealNameOnEject ?? false,
    canSabotage: def.canSabotage ?? def.team === 'mafia',
    seesInfection: def.seesInfection ?? false,
    extraMissions: def.extraMissions ?? 0,
    soloKiller: def.soloKiller ?? false,
    whistleToMarked: def.whistleToMarked ?? false,
    ventCooldown: def.ventCooldown ?? 0,
    ventMaxSec: def.ventMaxSec ?? 0,
  }));
  if (test) testRoleIds.add(def.id);
}

/** 테스트 전용: registerRole(def, { test: true })로 넣은 직업만 제거할 수 있다 */
export function unregisterRole(id) {
  if (!testRoleIds.has(id)) throw new Error(`[roles] 테스트로 등록한 직업만 제거할 수 있음: ${id}`);
  registry.delete(id);
  testRoleIds.delete(id);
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
    iconId: role.iconId ?? null,
    hasMissions: role.hasMissions,
    visionSetting: role.visionSetting,
    canVent: role.canVent,
    ventCooldown: role.ventCooldown,
    ventMaxSec: role.ventMaxSec,
    canSabotage: role.canSabotage,
    // 클라가 능력 버튼을 자동으로 만드는 메타 (함수 제외). 판정은 서버가 다시 한다.
    abilities: role.abilities.map((a) => ({
      id: a.id, name: a.name, label: a.name, key: a.key, description: a.description ?? '',
      iconId: a.iconId ?? 'dot',
      cooldown: a.cooldown, cooldownKey: typeof a.cooldown === 'string' ? a.cooldown : null,
      target: a.target, range: a.range ?? null, rangeBonus: a.rangeBonus ?? 0, cooldownScale: a.cooldownScale ?? 1,
      slot: a.slot ?? null, targetHint: a.targetHint ?? 'any',
      usableIn: a.usableIn, phases: a.phases, uses: a.uses ?? null, locked: !!a.locked, gold: !!a.gold, face: a.face ?? null, sound: a.sound ?? null, guessRoles: !!a.guessRoles,
      showLocked: !!a.showLocked, lockedIcon: a.lockedIcon ?? null, lockedName: a.lockedName ?? null,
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
    { playerCount: n, slots: { mafia: mafiaCount, citizen: n - mafiaCount }, counts: settings.roleDetail === false ? randomRoleCounts(settings, { mafia: mafiaCount, citizen: n - mafiaCount }, rand) : roleCountsFromSettings(settings) },
    opts.table ?? DISTRIBUTION_TABLE,
  );
  for (const id of roleIds) getRole(id); // 구성표에 미등록 직업이 있으면 여기서 에러
  shuffle(roleIds, rand);
  const order = shuffle(players.map((p) => p.id), rand);
  return new Map(order.map((pid, i) => [pid, roleIds[i]]));
}

/**
 * 기본 모드(설정 roleDetail 꺼짐): 중립(team neutral)만 설정한 수대로 넣고,
 * 마피아팀·시민팀은 자리마다 그 팀 특수 직업 중 하나를 뽑는다(일반 마피아·시민 = filler는 안 나옴).
 * 아직 안 나온 직업이 먼저(한 바퀴 다 돌기 전엔 중복 없음), 자리가 직업 수보다 많으면 다시 전부 후보로.
 * 직업 ID로 분기하지 않는다: team·countsAs·countSetting 속성만 본다.
 */
export function randomRoleCounts(settings, slots, rand) {
  const out = {};
  const used = {};
  const off = replacedSettings(settings);
  for (const r of registry.values()) {
    if (!r.countSetting || r.team !== TEAM.NEUTRAL) continue;
    const count = settingCount(r, settings, off);
    if (count > 0) { (out[r.countsAs] ??= []).push({ roleId: r.id, count }); used[r.countsAs] = (used[r.countsAs] ?? 0) + count; }
  }
  // 팀 자리는 그 팀 특수 직업만(기본 무능력 직업은 안 나옴, 11.5): 아직 안 나온 직업부터 무작위, 다 나오면 다시 전부 후보
  for (const [camp, total] of Object.entries(slots)) {
    const all = [...registry.values()].filter((r) => r.countSetting && r.team === camp && r.countsAs === camp).map((r) => r.id);
    if (!all.length) continue; // 특수 직업이 없는 진영은 일반 직업(filler)으로
    let pool = [];
    const got = new Map();
    for (let i = (used[camp] ?? 0); i < total; i++) {
      if (!pool.length) pool = [...all];
      const k = rand(pool.length);
      got.set(pool[k], (got.get(pool[k]) ?? 0) + 1);
      pool.splice(k, 1);
    }
    for (const [roleId, count] of got) (out[camp] ??= []).push({ roleId, count });
  }
  return out;
}

/** 켜진 인원 설정이 대신하는 설정 키들(설정 스키마의 replaces — 사이코소시오패스를 켜면 사이코패스 설정은 무시) */
function replacedSettings(settings) {
  const off = new Set();
  for (const [k, def] of Object.entries(SETTINGS_SCHEMA)) if (def.replaces && Number(settings?.[k] ?? 0) > 0) off.add(def.replaces);
  return off;
}

/** 직업 인원 = 설정 값(int, bool은 0|1) × 설정 스키마의 seats(기본 1 — 사이코소시오패스 2) */
function settingCount(r, settings, off) {
  if (off.has(r.countSetting)) return 0;
  return Number(settings?.[r.countSetting] ?? 0) * (SETTINGS_SCHEMA[r.countSetting]?.seats ?? 1);
}

/**
 * 방 설정의 직업별 인원(직업 정의의 countSetting) → { camp(countsAs): [{ roleId, count }] }.
 * 직업 ID로 분기하지 않는다: countSetting 속성이 있는 직업만 본다(등록 순서 = 우선순위).
 */
export function roleCountsFromSettings(settings) {
  const out = {};
  const off = replacedSettings(settings);
  for (const r of registry.values()) {
    if (!r.countSetting) continue;
    const count = settingCount(r, settings, off);
    if (count > 0) (out[r.countsAs] ??= []).push({ roleId: r.id, count }); // 자리는 승패 집계 진영(countsAs)에서 — 중립 사이코패스는 시민팀 자리
  }
  return out;
}

/* ───────── 정보 노출 ───────── */

/**
 * viewer가 target의 직업을 볼 수 있으면 공개 정보, 아니면 null.
 * 모든 상태 전송은 반드시 이 함수를 거친다(스냅샷·이름표·지도 어디서도 따로 분기하지 않는다).
 * 규칙: 게임 종료(revealAll) → 전원 / 본인 → 보임 / 유령(viewer.alive === false)이고 settings.ghostSeesRoles → 전원
 *       / seesTeammates 직업은 같은 팀 → 보임 / 그 외 숨김
 * @param {{id:string, roleId?:string|null, alive?:boolean}} viewer
 * @param {{id:string, roleId?:string|null}} target
 * @param {{ revealAll?: boolean, settings?: object }} opts
 */
export function getVisibleRoleInfo(viewer, target, opts = {}) {
  if (!target?.roleId) return null;
  const tRole = getRole(target.roleId);
  const info = { id: tRole.id, name: tRole.name, team: tRole.team, color: tRole.color, iconId: tRole.iconId ?? null };
  if (opts.revealAll) return info;
  if (!viewer?.roleId) return null;
  if (viewer.id === target.id) return info;
  if (viewer.alive === false && opts.settings?.ghostSeesRoles) return info;
  const vRole = getRole(viewer.roleId);
  if (vRole.seesTeammates && vRole.team === tRole.team) return info;
  return null;
}

// 부팅 시 등록(검증 실패하면 서버가 뜨지 않는다)
for (const def of ROLE_DEFS) registerRole(def);
