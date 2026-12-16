// 사보타주 화면 — 위기 배너(남은 초)·화면 가장자리 경보(1Hz, 움직임 줄이기면 고정)·마피아용 사보타주 지도(지도를 열면: 전력실·산소 생성실 + 문마다 버튼)·문(닫힘 연출)·수리 지점.
// 판정은 서버. 여기서는 스냅샷(world.sabotage / doorsClosed / sabotageReadyMs / doorReadyMs)만 보고 그린다.
import { C2S, SABOTAGE } from '/shared/constants.js';
import { $, el, show } from './dom.js';
import { iconSvg } from './icons.js';
import { sfx } from './sound.js';
import { withAlpha } from './render/palette.js';

const CRISIS_ICON = { power: 'bolt', oxygen: 'oxygen', gh_lights: 'bulb', gh_spores: 'spore', ds_blackout: 'bolt', ds_storm: 'storm', cn_eclipse: 'bulb', cn_quake: 'quake', tp_dark: 'bulb' };

/** 남은 ms (스냅샷 사이에도 매끄럽게) */
export function crisisLeftMs(world, now) {
  return world.sabotage?.leftMs !== undefined ? Math.max(0, world.sabotage.leftMs - (now - world.sabotageAt)) : 0;
}

let lastKind = null, lastSec = -1, lastSiren = 0;
const SIREN_EVERY_MS = 2000; // 제한 시간 위기(산소): 2초마다 중저음 "빰 빰" 재난 경보

/** 위기 배너 + 경보 테두리. 반환: 진행 중인 위기 kind | null */
export function updateCrisisHud(world, now, map, playing) {
  const s = playing ? world.sabotage : null;
  show($('hud-sabotage'), !!s);
  show($('alarm-edge'), !!s && s.leftMs !== undefined); // 화면 가장자리 경보는 제한 시간 위기(산소)만
  if (!s) { lastKind = null; lastSec = -1; lastSiren = 0; return null; }
  const def = SABOTAGE.CRISES[s.kind];
  if (lastKind !== s.kind) {
    lastKind = s.kind;
    $('hud-sabotage').querySelector('.hud-sabotage-icon').innerHTML = iconSvg(CRISIS_ICON[s.kind] ?? 'sabotage');
    $('hud-sabotage-name').textContent = def?.name ?? '';
    $('hud-sabotage-where').textContent = map.rooms.find((r) => r.id === def?.roomId)?.name ?? '';
    sfx('alarm');
    if (def?.stopsCables) sfx('quake'); // 협곡 지진: 땅울림
    lastSiren = now - SIREN_EVERY_MS + 700; // 첫 경보음은 시작 알림 뒤 0.7초
  }
  if (s.leftMs !== undefined && now - lastSiren >= SIREN_EVERY_MS) { lastSiren = now; sfx('crisisSiren'); }
  // 제한 시간이 없는 위기(정전)는 초 대신 할 일만 — 발전기를 켤 때까지 계속된다
  const timed = s.leftMs !== undefined;
  const sec = timed ? Math.ceil(crisisLeftMs(world, now) / 1000) : -2;
  if (sec !== lastSec) {
    lastSec = sec;
    $('hud-sabotage').classList.toggle('is-untimed', !timed);
    $('hud-sabotage-time').textContent = timed ? String(sec) : '';
    if (timed && sec <= 10 && sec > 0) sfx('tick');
  }
  return s.kind;
}

/** 위기 중 긴급 버튼 위 유리 상자(3/4 시점: 윗면 + 정면 + 비쳐 보이는 뒷모서리 + 사선 반사광). 허브 그림(mapRender.drawHub)과 같은 기준점 */
export function drawEmergencyGlass(g, map, ts, C) {
  const cx = map.emergency.x * ts, topY = map.emergency.y * ts - 0.34 * ts * 0.6;
  const hw = 1.1 * ts, back = topY - 0.95 * ts, front = topY + 0.85 * ts, h = 0.95 * ts;
  const x0 = cx - hw, x1 = cx + hw;
  const glass = (a) => withAlpha(C.mapPaper, a);
  // 받침 금속 테두리(테이블 위)
  g.strokeStyle = C.mapPropEdge; g.lineWidth = 2;
  g.strokeRect(x0, back, hw * 2, front - back);
  // 뒷모서리(유리 너머로 흐리게)
  g.strokeStyle = glass(0.22); g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, back); g.lineTo(x0, back - h); g.moveTo(x1, back); g.lineTo(x1, back - h); g.stroke();
  // 정면 · 윗면
  g.fillStyle = glass(0.17); g.fillRect(x0, front - h, hw * 2, h);
  g.fillStyle = glass(0.24); g.fillRect(x0, back - h, hw * 2, front - back);
  g.strokeStyle = glass(0.6); g.lineWidth = 1.5;
  g.strokeRect(x0, front - h, hw * 2, h);
  g.strokeRect(x0, back - h, hw * 2, front - back);
  // 반사광 두 줄
  g.strokeStyle = glass(0.38); g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x0 + hw * 0.25, front - 0.12 * ts); g.lineTo(x0 + hw * 0.6, front - h + 0.12 * ts);
  g.moveTo(x0 + hw * 0.45, front - 0.12 * ts); g.lineTo(x0 + hw * 0.65, front - h * 0.45);
  g.stroke();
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

const DOOR_ANIM_MS = 260; // 문짝 두 개가 양끝에서 가운데로 미끄러져 맞물리고(닫힘), 열릴 때는 반대로 양끝으로 빠진다
const doorAnim = new Map(); // doorId → { closing: boolean, at } — 마지막으로 본 상태와 바뀐 시각
const DOOR_OPEN_MS = 340; // 열릴 때는 조금 더 천천히(부드럽게 출발해서 양끝으로 빠진다)
const ease = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const animMs = (closing) => (closing ? DOOR_ANIM_MS : DOOR_OPEN_MS);

/** 문 그리기 (월드 좌표, 매 프레임). 열린 문 = 바닥 홈 두 줄, 닫힌 문 = 앰버 테두리 철판 */
export function drawDoors(g, map, closed, ts, C, now = performance.now()) {
  for (const d of map.doors ?? []) {
    const isClosed = closed.has(d.id);
    let st = doorAnim.get(d.id);
    if (!st) {
      if (!isClosed) { drawOpenDoor(g, d, ts, C); continue; }
      st = { closing: true, at: now }; doorAnim.set(d.id, st);
    } else if (st.closing !== isClosed) {
      // 방향이 바뀌면 지금 위치에서 이어서 반대로 (도중에 바뀌어도 튀지 않게)
      const t = Math.min(1, (now - st.at) / animMs(st.closing));
      st.closing = isClosed; st.at = now - (1 - t) * animMs(isClosed);
    }
    const t = Math.min(1, (now - st.at) / animMs(st.closing));
    const k = st.closing ? ease(t) : 1 - easeInOut(t); // 닫힌 정도 0~1
    if (!st.closing) {
      drawOpenDoor(g, d, ts, C);
      if (t >= 1) { doorAnim.delete(d.id); continue; }
    }
    const done = st.closing && t >= 1;
    // 문 방향: 타일이 가로로 늘어서 있으면 좌우에서, 세로면 위아래에서 닫힌다
    const xs = d.tiles.map((p) => p[0]), ys = d.tiles.map((p) => p[1]);
    const horiz = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    const lo = (horiz ? Math.min(...xs) : Math.min(...ys)) * ts, hi = ((horiz ? Math.max(...xs) : Math.max(...ys)) + 1) * ts;
    const reach = ((hi - lo) / 2) * k; // 각 문짝이 들어온 길이
    for (const [tx, ty] of d.tiles) {
      const a0 = (horiz ? tx : ty) * ts, a1 = a0 + ts;
      // 이 타일에서 문짝이 덮는 구간 = [lo, lo+reach] ∪ [hi-reach, hi]
      for (const [s0, s1] of [[lo, lo + reach], [hi - reach, hi]]) {
        const u0 = Math.max(a0, s0), u1 = Math.min(a1, s1);
        if (u1 <= u0) continue;
        g.fillStyle = C.mapDoor;
        if (horiz) g.fillRect(u0, ty * ts, u1 - u0, ts); else g.fillRect(tx * ts, u0, ts, u1 - u0);
        // 3/4 시점: 문짝의 남쪽 정면(가로 문은 전체, 세로 문은 맨 아래 칸) — 어둡게 + 윗모서리 선
        const front = horiz ? [u0, ty * ts + ts * 0.6, u1 - u0, ts * 0.4] : ty === Math.max(...ys) && u1 >= a1 - 0.5 ? [tx * ts, ty * ts + ts * 0.6, ts, ts * 0.4] : null;
        if (front) {
          g.fillStyle = withAlpha(C.void, 0.32); g.fillRect(...front);
          g.fillStyle = C.mapDoorEdge; g.fillRect(front[0], front[1], front[2], 1.5);
        }
      }
      if (done) {
        const x = tx * ts, y = ty * ts;
        g.strokeStyle = C.mapDoorEdge; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, ts - 2, ts - 2);
        g.beginPath();
        if (horiz) { g.moveTo(x + ts / 2, y + 4); g.lineTo(x + ts / 2, y + ts - 4); } else { g.moveTo(x + 4, y + ts / 2); g.lineTo(x + ts - 4, y + ts / 2); }
        g.stroke();
      }
    }
    if (!done && k > 0.01) { // 움직이는 앞날
      g.strokeStyle = C.mapDoorEdge; g.lineWidth = 2;
      g.beginPath();
      const p0 = (horiz ? Math.min(...ys) : Math.min(...xs)) * ts, p1 = ((horiz ? Math.max(...ys) : Math.max(...xs)) + 1) * ts;
      for (const e of [lo + reach, hi - reach]) { if (horiz) { g.moveTo(e, p0); g.lineTo(e, p1); } else { g.moveTo(p0, e); g.lineTo(p1, e); } }
      g.stroke();
    }
  }
}

function drawOpenDoor(g, d, ts, C) {
  g.fillStyle = C.mapDecoDark;
  for (const [tx, ty] of d.tiles) { g.fillRect(tx * ts, ty * ts, ts, 3); g.fillRect(tx * ts, ty * ts + ts - 3, ts, 3); }
}

/* ───── 마피아: 사보타주 버튼 · 지도 ───── */

/** 버튼은 방 이름(가운데) 아래쪽에 놓아 이름을 가리지 않는다 */
const btnY = (r) => r.y + r.h / 2 + Math.max(1.6, r.h * 0.26);

let layerKey = '';

/** 지도 위 사보타주 버튼 레이어 갱신 (지도가 사보타주 모드로 열려 있을 때 매 프레임) */
export function renderSabotageLayer(world, map, fullMap, now, send) {
  const layer = $('sabotage-layer');
  const crisis = world.sabotage;
  const readyMs = Math.max(0, (world.sabotageReadyMs ?? 0) - (now - world.sabotageAt));
  const doorReady = world.doorReadyMs ?? {};
  const key = `${map.id}:${layer.clientWidth}x${layer.clientHeight}`;
  if (key !== layerKey) {
    layerKey = key;
    layer.classList.toggle('is-compact', layer.clientWidth < 820);
    const btns = [];
    for (const kind of map.crises ?? ['power', 'oxygen']) {
      const def = SABOTAGE.CRISES[kind];
      const r = map.rooms.find((rr) => rr.id === def.roomId);
      if (!r) continue;
      const p = fullMap.toCss(r.x + r.w / 2, btnY(r));
      const b = el('button', { type: 'button', class: 'sab-btn is-crisis', 'data-kind': kind, style: { left: `${p.x}px`, top: `${p.y}px` }, 'aria-label': def.name,
        onclick: () => { if (send(C2S.SABOTAGE, { kind })) sfx('press'); } });
      b.innerHTML = iconSvg(CRISIS_ICON[kind]);
      b.append(el('span', {}, def.name), el('span', { class: 'sab-cd num' }));
      btns.push(b);
    }
    // 문마다 작은 버튼(문 위치) — 쿨타임은 문마다 따로, 남은 초를 버튼 안에 작게
    for (const d of map.doors ?? []) {
      const r = map.rooms.find((rr) => rr.id === d.roomId);
      const p = fullMap.toCss(d.x, d.y);
      const b = el('button', { type: 'button', class: 'sab-btn is-door', 'data-door': d.id, style: { left: `${p.x}px`, top: `${p.y}px` }, 'aria-label': `${r?.name ?? ''} 문 닫기`, title: `${r?.name ?? ''} 문 닫기`,
        onclick: () => { if (send(C2S.SABOTAGE, { kind: 'doors', doorId: d.id })) sfx('press'); } });
      b.innerHTML = iconSvg('door');
      b.append(el('span', { class: 'sab-cd num' }));
      btns.push(b);
    }
    // 사원: 돌 길마다 돌 굴리기 버튼(돌문 = 길 시작 위치). 쿨타임은 돌 전체 공용(boulderReadyMs, 굴러가는 중 -1)
    for (const t of map.boulders ?? []) {
      const p = fullMap.toCss(t.path[0].x, t.path[0].y);
      const b = el('button', { type: 'button', class: 'sab-btn is-boulder', 'data-track': t.id, style: { left: `${p.x}px`, top: `${p.y}px` }, 'aria-label': `돌 굴리기 · ${t.name}`, title: `돌 굴리기 · ${t.name}`,
        onclick: () => { if (send(C2S.SABOTAGE, { kind: 'boulder', trackId: t.id })) sfx('press'); } });
      b.innerHTML = iconSvg('boulder');
      b.append(el('span', { class: 'sab-cd num' }));
      btns.push(b);
    }
    layer.replaceChildren(...btns);
  }
  for (const b of layer.children) {
    let ms, active;
    if (b.dataset.track) {
      const v = world.boulderReadyMs;
      active = v === -1;
      ms = active ? 0 : Math.max(0, (v ?? 0) - (now - world.sabotageAt));
    } else if (b.dataset.kind) { active = !!crisis; ms = active ? 0 : readyMs; } else {
      const v = doorReady[b.dataset.door];
      active = v === -1;
      ms = active ? 0 : Math.max(0, (v ?? 0) - (now - world.sabotageAt));
    }
    const disabled = active || ms > 0;
    if (b.disabled !== disabled) b.disabled = disabled;
    const txt = active ? '' : ms > 0 ? `${Math.ceil(ms / 1000)}` : '';
    const cd = b.querySelector('.sab-cd');
    if (cd.textContent !== txt) cd.textContent = txt;
    b.classList.toggle('is-active', active);
    b.classList.toggle('is-cooling', !active && ms > 0);
  }
}

export function invalidateSabotageLayer() { layerKey = ''; }
