// 사보타주 화면 — 위기 배너(남은 초)·화면 가장자리 경보(1Hz, 움직임 줄이기면 고정)·마피아용 사보타주 지도(방 위 버튼)·문·수리 지점 그리기.
// 판정은 서버. 여기서는 스냅샷(world.sabotage / doorsClosed / sabotageReadyMs / doorReadyMs)만 보고 그린다.
import { C2S, SABOTAGE } from '/shared/constants.js';
import { $, el, show } from './dom.js';
import { iconSvg } from './icons.js';
import { sfx } from './sound.js';

const CRISIS_ICON = { power: 'bolt', oxygen: 'oxygen' };

/** 남은 ms (스냅샷 사이에도 매끄럽게) */
export function crisisLeftMs(world, now) {
  return world.sabotage ? Math.max(0, world.sabotage.leftMs - (now - world.sabotageAt)) : 0;
}

let lastKind = null, lastSec = -1;

/** 위기 배너 + 경보 테두리. 반환: 진행 중인 위기 kind | null */
export function updateCrisisHud(world, now, map, playing) {
  const s = playing ? world.sabotage : null;
  show($('hud-sabotage'), !!s);
  show($('alarm-edge'), !!s);
  if (!s) { lastKind = null; lastSec = -1; return null; }
  const def = SABOTAGE.CRISES[s.kind];
  if (lastKind !== s.kind) {
    lastKind = s.kind;
    $('hud-sabotage').querySelector('.hud-sabotage-icon').innerHTML = iconSvg(CRISIS_ICON[s.kind] ?? 'sabotage');
    $('hud-sabotage-name').textContent = def?.name ?? '';
    $('hud-sabotage-where').textContent = map.rooms.find((r) => r.id === def?.roomId)?.name ?? '';
    sfx('alarm');
  }
  const sec = Math.ceil(crisisLeftMs(world, now) / 1000);
  if (sec !== lastSec) {
    lastSec = sec;
    $('hud-sabotage-time').textContent = String(sec);
    if (sec <= 10 && sec > 0) sfx('tick');
  }
  return s.kind;
}

/** 수리 지점(맵 오브젝트 type 'fix'): 평소엔 꺼진 콘솔, 위기 중엔 빨간 경고등(1Hz) */
export function drawFixPoint(g, f, ts, active, time, C) {
  const x = f.x * ts, y = f.y * ts, w = ts * 0.9, h = ts * 0.7;
  g.fillStyle = C.mapPropDark; g.strokeStyle = active ? C.alarm : C.mapPropEdge; g.lineWidth = active ? 2 : 1;
  g.beginPath();
  if (g.roundRect) g.roundRect(x - w / 2, y - h / 2, w, h, 3); else g.rect(x - w / 2, y - h / 2, w, h);
  g.fill(); g.stroke();
  const on = active && Math.floor(time * 2) % 2 === 0; // 1Hz
  g.fillStyle = on ? C.alarm : active ? C.alarmSoft : C.line;
  g.beginPath(); g.arc(x, y - h * 0.12, ts * 0.13, 0, Math.PI * 2); g.fill();
  g.fillStyle = C.line; g.fillRect(x - w * 0.3, y + h * 0.18, w * 0.6, 2);
}

/** 문: 모든 문틀은 얇게, 닫힌 문은 경고색 테두리의 철판으로 */
export function drawDoors(g, map, closed, ts, C) {
  for (const d of map.doors ?? []) {
    const isClosed = closed.has(d.id);
    for (const [tx, ty] of d.tiles) {
      const x = tx * ts, y = ty * ts;
      if (isClosed) {
        g.fillStyle = C.mapDoor; g.fillRect(x, y, ts, ts);
        g.strokeStyle = C.mapDoorEdge; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
        g.beginPath(); g.moveTo(x + 4, y + ts / 2); g.lineTo(x + ts - 4, y + ts / 2); g.stroke();
      } else {
        g.fillStyle = C.mapDecoDark;
        g.fillRect(x, y, ts, 3); g.fillRect(x, y + ts - 3, ts, 3);
      }
    }
  }
}

/* ───── 마피아: 사보타주 버튼 · 지도 ───── */

/** 버튼은 방 이름(가운데) 아래쪽에 놓아 이름을 가리지 않는다 */
const btnY = (r) => r.y + r.h / 2 + Math.max(1.6, r.h * 0.26);

let layerKey = '';

/** HUD 버튼(사보타주) 표시 여부·쿨타임 표시 */
export function updateSabotageButton(world, role, playing) {
  const b = $('act-sabotage');
  const can = playing && !!role?.canSabotage && world.sabotageReadyMs !== null;
  show(b, can);
  if (!can) return;
  b.classList.toggle('is-cooldown', !!world.sabotage || world.sabotageReadyMs > 0);
}

/** 지도 위 사보타주 버튼 레이어 갱신 (지도가 사보타주 모드로 열려 있을 때 매 프레임) */
export function renderSabotageLayer(world, map, fullMap, now, send) {
  const layer = $('sabotage-layer');
  const crisis = world.sabotage;
  const readyMs = Math.max(0, (world.sabotageReadyMs ?? 0) - (now - world.sabotageAt));
  const doorReady = world.doorReadyMs ?? {};
  const key = `${layer.clientWidth}x${layer.clientHeight}`;
  if (key !== layerKey) {
    layerKey = key;
    layer.classList.toggle('is-compact', layer.clientWidth < 820);
    const btns = [];
    for (const [kind, def] of Object.entries(SABOTAGE.CRISES)) {
      const r = map.rooms.find((rr) => rr.id === def.roomId);
      if (!r) continue;
      const p = fullMap.toCss(r.x + r.w / 2, btnY(r));
      const b = el('button', { type: 'button', class: 'sab-btn is-crisis', 'data-kind': kind, style: { left: `${p.x}px`, top: `${p.y}px` }, 'aria-label': def.name,
        onclick: () => { if (send(C2S.SABOTAGE, { kind })) sfx('press'); } });
      b.innerHTML = iconSvg(CRISIS_ICON[kind]);
      b.append(el('span', {}, def.name), el('span', { class: 'sab-cd num' }));
      btns.push(b);
    }
    const doorRooms = [...new Set((map.doors ?? []).map((d) => d.roomId))];
    for (const roomId of doorRooms) {
      const r = map.rooms.find((rr) => rr.id === roomId);
      if (!r) continue;
      const p = fullMap.toCss(r.x + r.w / 2, btnY(r));
      const b = el('button', { type: 'button', class: 'sab-btn is-door', 'data-room': roomId, style: { left: `${p.x}px`, top: `${p.y}px` }, 'aria-label': `${r.name} 문 닫기`, title: `${r.name} 문 닫기`,
        onclick: () => { if (send(C2S.SABOTAGE, { kind: 'doors', roomId })) sfx('press'); } });
      b.innerHTML = iconSvg('door');
      b.append(el('span', { class: 'sab-cd num' }));
      btns.push(b);
    }
    layer.replaceChildren(...btns);
  }
  for (const b of layer.children) {
    let ms, active;
    if (b.dataset.kind) { active = !!crisis; ms = active ? 0 : readyMs; } else {
      const v = doorReady[b.dataset.room];
      active = v === -1;
      ms = active ? 0 : Math.max(0, (v ?? 0) - (now - world.sabotageAt));
    }
    const disabled = active || ms > 0;
    if (b.disabled !== disabled) b.disabled = disabled;
    const txt = active ? (b.dataset.kind ? '' : '닫힘') : ms > 0 ? `${Math.ceil(ms / 1000)}` : '';
    const cd = b.querySelector('.sab-cd');
    if (cd.textContent !== txt) cd.textContent = txt;
  }
}

export function invalidateSabotageLayer() { layerKey = ''; }
