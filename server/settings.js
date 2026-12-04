// 방 설정 검증/보정. 스키마는 shared/constants.js의 SETTINGS_SCHEMA 하나뿐이다.
import { SETTINGS_SCHEMA, DEFAULT_SETTINGS, AUTO_MAFIA_TABLE } from '../shared/constants.js';

/** 인원 n명일 때 허용되는 최대 마피아 수 (항상 전체의 절반 미만) */
export function maxMafiaFor(n) {
  return Math.max(1, Math.floor((n - 1) / 2));
}

/** 실제 게임에 쓸 마피아 수. setting = 0이면 자동. */
export function resolveMafiaCount(playerCount, setting = 0) {
  let wanted = setting;
  if (!wanted) {
    const row = AUTO_MAFIA_TABLE.find((r) => playerCount <= r.upTo) ?? AUTO_MAFIA_TABLE.at(-1);
    wanted = row.mafia;
  }
  return Math.min(Math.max(1, wanted), maxMafiaFor(playerCount));
}

function sanitizeValue(schema, value) {
  switch (schema.type) {
    case 'int':
    case 'float': {
      if (typeof value !== 'number' || !Number.isFinite(value)) return { ok: false };
      let v = schema.type === 'int' ? Math.round(value) : value;
      const clamped = Math.min(schema.max, Math.max(schema.min, v));
      return { ok: true, value: clamped, corrected: clamped !== value };
    }
    case 'enum':
      return schema.options.some((o) => o.value === value) ? { ok: true, value } : { ok: false };
    case 'bool':
      return typeof value === 'boolean' ? { ok: true, value } : { ok: false };
    default:
      return { ok: false };
  }
}

/**
 * 부분 설정(patch)을 현재 설정(base)에 검증하며 합친다.
 * - 모르는 키, 잘못된 타입은 거부(rejected)
 * - 범위를 벗어난 숫자는 보정(corrected)
 * @param {object} patch
 * @param {object} base
 * @param {{ playerCount?: number }} ctx  현재 방 인원 (최대 인원을 그 밑으로 줄일 수 없음)
 */
export function sanitizeSettings(patch, base = DEFAULT_SETTINGS, ctx = {}) {
  const next = { ...base };
  const rejected = [];
  const corrected = [];
  for (const [key, value] of Object.entries(patch ?? {})) {
    const schema = SETTINGS_SCHEMA[key];
    if (!Object.hasOwn(SETTINGS_SCHEMA, key) || !schema) { rejected.push(key); continue; }
    const r = sanitizeValue(schema, value);
    if (!r.ok) { rejected.push(key); continue; }
    if (r.corrected) corrected.push(key);
    next[key] = r.value;
  }
  // 교차 검증 1: 최대 인원은 현재 인원보다 작을 수 없다.
  const playerCount = ctx.playerCount ?? 0;
  if (next.maxPlayers < playerCount) {
    next.maxPlayers = Math.min(SETTINGS_SCHEMA.maxPlayers.max, playerCount);
    corrected.push('maxPlayers');
  }
  // 교차 검증 2: 수동 마피아 수는 최대 인원의 절반 미만.
  if (next.mafiaCount > 0) {
    const cap = maxMafiaFor(next.maxPlayers);
    if (next.mafiaCount > cap) { next.mafiaCount = cap; corrected.push('mafiaCount'); }
  }
  return { settings: next, rejected, corrected: [...new Set(corrected)] };
}
