// 능력 버튼 — 서버가 보낸 직업 메타(abilities: {id,key,label,iconId,cooldownKey,target,range,rangeBonus,slot,targetHint})로 자동 생성.
// 직업 ID로 분기하지 않는다. 대상 선택은 화면 표시용이고, 판정은 서버가 다시 한다.
import { abilityRangeTiles } from '/shared/constants.js';
import { faceCanvas, hasArt } from './render/uiArt.js';
import { hasLineOfSight } from '/shared/physics.js';
import { el } from './dom.js';
import { iconSvg, killWordSvg } from './icons.js';

const HUD_TARGETS = ['nearbyPlayer', 'nearbyBody', 'nearbyVent', 'none', 'self'];

/** 클라가 HUD 버튼으로 다루는 능력: 플레이 중 · 가까운 플레이어/시체 대상 또는 대상 없음(영매사) (회의 중 능력은 회의 카드에) */
export function buttonAbilities(role) {
  return (role?.abilities ?? []).filter((a) => HUD_TARGETS.includes(a.target) && (a.phases ?? ['playing']).includes('playing'));
}

/** 대상이 필요 없는 능력은 항상 "대상 있음"으로 본다 */
export const NO_TARGET = Object.freeze({ id: null, self: true });

/**
 * 버튼 묶음: 같은 slot의 능력은 버튼 하나를 나눠 쓴다(역병의사: 감염/킬). slot이 없으면 능력마다 버튼.
 * @returns {Array<{ key: string, abilities: object[] }>}
 */
export function abilityGroups(role) {
  const groups = [];
  const bySlot = new Map();
  for (const a of buttonAbilities(role)) {
    const key = a.slot ?? `a:${a.id}`;
    let g = bySlot.get(key);
    if (!g) { g = { key, abilities: [] }; bySlot.set(key, g); groups.push(g); }
    g.abilities.push(a);
  }
  return groups;
}

/** 버튼 안의 아이콘·이름을 능력에 맞춘다(같은 slot에서 보이는 능력이 바뀔 때) */
const FACE_PX = 64; // 버튼 얼굴 캔버스(CSS가 버튼 크기에 맞춰 줄임)
export function setButtonAbility(b, a) {
  if (b.dataset.ability === a.id) return;
  b.dataset.ability = a.id;
  // 버튼 얼굴: face 'kill' = KILL 글자 · 'killIcon' = 아이콘 + 작은 KILL · 없음 = 아이콘만 (이름 글자는 aria-label에만)
  b.querySelector('.ab-face')?.remove();
  const face = el('span', { class: 'ab-face' });
  // 그린 그림(uiArt.js — 글씨와 같은 그림체)이 있으면 그것, 없으면 SVG 아이콘
  if (a.face === 'kill') face.append(faceCanvas({ word: 'KILL', tone: 'red', sizeCss: FACE_PX }));
  else if (hasArt(a.iconId)) face.append(faceCanvas({ art: a.iconId, label: a.face === 'killIcon' ? 'KILL' : null, tone: 'red', sizeCss: FACE_PX }));
  else face.innerHTML = a.face === 'killIcon' ? iconSvg(a.iconId) + killWordSvg({ small: true }) : iconSvg(a.iconId);
  face.classList.toggle('is-art', !!face.querySelector('canvas'));
  b.prepend(face);
  b.classList.toggle('face-kill', a.face === 'kill');
  b.classList.toggle('face-kill-icon', a.face === 'killIcon');
  b.querySelector('.act-label').textContent = a.label;
  b.querySelector('.act-key').textContent = (a.key ?? '').toUpperCase();
  b.setAttribute('aria-label', `${a.label} (${(a.key ?? '').toUpperCase()})`);
  b.classList.toggle('is-infect', a.target === 'nearbyBody' && a.targetHint === 'uninfectedBody');
  b.classList.toggle('is-gold', !!a.gold);
}

/** #ability-bar 안에 버튼을 다시 만든다. 반환: groupKey → button. onPress(groupKey) */
export function buildAbilityButtons(bar, role, onPress) {
  const buttons = new Map();
  bar.replaceChildren();
  for (const g of abilityGroups(role)) {
    const b = el('button', { class: 'act-btn ability-btn is-dim' });
    b.append(el('span', { class: 'act-label' }), el('span', { class: 'cd num' }), el('kbd', { class: 'act-key' }));
    setButtonAbility(b, g.abilities.at(-1)); // 기본 모습 = slot의 마지막 능력(킬)
    b.addEventListener('click', () => onPress(g.key));
    bar.append(b);
    buttons.set(g.key, b);
  }
  return buttons;
}

/**
 * 가장 가까운 유효 대상 (사거리 + 벽 + targetHint). 없으면 null.
 * @param {{x,y,id,ghost}[]} others 화면에 있는 다른 플레이어(서버가 시야 안만 보낸 것)
 * @param {(id:string)=>boolean} isTeammate
 */
export function pickTarget(ability, self, others, { grid, settings, isTeammate }) {
  const range = abilityRangeTiles(ability, settings) * grid.ts;
  let best = null, bestD = Infinity;
  for (const o of others) {
    if (o.ghost) continue;
    if ((ability.targetHint === 'notTeammates' || ability.targetHint === 'unmarked') && isTeammate(o.id)) continue;
    if (ability.targetHint === 'unmarked' && o.mark) continue; // 이미 표식이 있는 사람(군기)
    const d = Math.hypot(o.x - self.x, o.y - self.y);
    if (d > range || d >= bestD) continue;
    if (!hasLineOfSight(grid, self.x, self.y, o.x, o.y)) continue;
    best = o; bestD = d;
  }
  return best;
}

/** 시체 대상(nearbyBody): 사거리 + 벽 + targetHint(감염 안 된 것 / 아직 조사 안 한 것) */
export function pickBody(ability, self, bodies, { grid, settings, examined }) {
  const range = abilityRangeTiles(ability, settings) * grid.ts;
  let best = null, bestD = Infinity;
  for (const b of bodies) {
    if (b.burnt) continue; // 탄 시체는 조사·감염 대상이 아니다(서버도 막는다)
    if (ability.targetHint === 'uninfectedBody' && b.infected) continue;
    if (ability.targetHint === 'unexaminedBody' && examined?.has(b.id)) continue;
    const d = Math.hypot(b.x - self.x, b.y - self.y);
    if (d > range || d >= bestD) continue;
    if (!hasLineOfSight(grid, self.x, self.y, b.x, b.y)) continue;
    best = b; bestD = d;
  }
  return best;
}

/** 버튼 상태: 쿨타임 게이지(--p: 남은 비율) + 남은 초, 대상 유무 */
export function paintAbilityButton(b, { leftMs, totalMs, hasTarget }) {
  const cooling = leftMs > 0;
  b.classList.toggle('is-cooldown', cooling);
  b.classList.toggle('is-armed', !cooling && hasTarget);
  b.classList.toggle('is-dim', !cooling && !hasTarget);
  b.style.setProperty('--p', cooling && totalMs > 0 ? Math.min(1, leftMs / totalMs).toFixed(3) : '0');
  if (cooling) {
    const sec = String(Math.ceil(leftMs / 1000));
    const cd = b.querySelector('.cd');
    if (cd.textContent !== sec) cd.textContent = sec;
  }
}
