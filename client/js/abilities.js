// 능력 버튼 — 서버가 보낸 직업 메타(abilities: {id,key,label,iconId,cooldownKey,target,range,targetHint})로 자동 생성.
// 직업 ID로 분기하지 않는다. 대상 선택은 화면 표시용이고, 판정은 서버가 다시 한다.
import { resolveRangeTiles } from '/shared/constants.js';
import { hasLineOfSight } from '/shared/physics.js';
import { el } from './dom.js';
import { iconSvg } from './icons.js';

/** 클라가 HUD 버튼으로 다루는 능력: 플레이 중 · 가까운 플레이어 대상 (회의 중 능력은 회의 카드에) */
export function buttonAbilities(role) {
  return (role?.abilities ?? []).filter((a) => a.target === 'nearbyPlayer' && (a.phases ?? ['playing']).includes('playing'));
}

/** #ability-bar 안에 버튼을 다시 만든다. 반환: id → button */
export function buildAbilityButtons(bar, role, onPress) {
  const buttons = new Map();
  bar.replaceChildren();
  for (const a of buttonAbilities(role)) {
    const b = el('button', { class: 'act-btn ability-btn is-dim', 'aria-label': `${a.label} (${(a.key ?? '').toUpperCase()})` });
    b.insertAdjacentHTML('afterbegin', iconSvg(a.iconId));
    b.append(el('span', { class: 'act-label' }, a.label), el('span', { class: 'cd num' }), el('kbd', { class: 'act-key' }, (a.key ?? '').toUpperCase()));
    b.addEventListener('click', () => onPress(a));
    bar.append(b);
    buttons.set(a.id, b);
  }
  return buttons;
}

/**
 * 가장 가까운 유효 대상 (사거리 + 벽 + targetHint). 없으면 null.
 * @param {{x,y,id,ghost}[]} others 화면에 있는 다른 플레이어(서버가 시야 안만 보낸 것)
 * @param {(id:string)=>boolean} isTeammate
 */
export function pickTarget(ability, self, others, { grid, settings, isTeammate }) {
  const range = resolveRangeTiles(ability.range, settings) * grid.ts;
  let best = null, bestD = Infinity;
  for (const o of others) {
    if (o.ghost) continue;
    if (ability.targetHint === 'notTeammates' && isTeammate(o.id)) continue;
    const d = Math.hypot(o.x - self.x, o.y - self.y);
    if (d > range || d >= bestD) continue;
    if (!hasLineOfSight(grid, self.x, self.y, o.x, o.y)) continue;
    best = o; bestD = d;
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
