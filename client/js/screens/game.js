// 게임 화면 — PLAYING 기반: 맵 · 이동(예측/보정/보간) · 시야 마스크 · 미니맵/전체 지도 · HUD
// + 3단계: 능력 버튼(킬) · 대상 링 · 시체 · 유령 화면 · 사망 연출 · 결과 화면.
// + 4단계: 미션 스테이션(내 기준 상태) · 미션 목록 · 미니게임 모달 · 진행 바 · 지도 마커 · 미션 중 아이콘.
// + 5단계: 신고 · 긴급 버튼(공용 쿨타임 표시) · 회의 화면(screens/meeting.js) · 벤트(화살표 이동) · 효과음 · 결과 통계.
import { C2S, PHASE, WORLD, DEFAULT_MAP_ID, REPORT_RANGE_TILES, SHOT, BOMB, SABOTAGE, AIR, CABLE, sabotageFixId, cableMissionId, missionGoal } from '/shared/constants.js';
import { hasLineOfSight } from '/shared/physics.js';
import { $, el, show } from '../dom.js';
import { iconSvg, ICON_PATHS } from '../icons.js';
import { createMissionModal } from '../missionModal.js';
import { createEmergencyPanel } from '../emergencyPanel.js';
import { canvasDpr, getPref } from '../prefs.js';
import { isTouch, onLayoutChange } from '../orientation.js';
import { loadMap, createWorld, predict, applySnapshot, sampleOthers, resetPrediction, roomAt, cooldownLeft, syncDoors, ventTimeLeft } from '../world.js';
import { updateCrisisHud, drawFixPoint, drawEmergencyGlass, drawDoors, renderSabotageLayer, invalidateSabotageLayer } from '../sabotageUi.js';
import { drawVentLid, ventAnimFor, lidOpen, crouch, VENT_ANIM_MS } from '../render/ventAnim.js';
import { drawPointers } from '../render/pointerArrows.js';
import { drawAbilityFx, ABILITY_FX_MS } from '../render/abilityFx.js';
import { createCamera, fitCamera, updateCamera, applyCamera, worldToScreen } from '../render/camera.js';
import { createMapRenderer, drawStation } from '../render/mapRender.js';
import { drawMapFx } from '../render/mapFx.js';
import { drawXmasSpawn, drawXmasFloor, drawXmasTreeOver } from '../render/xmas.js';
import { drawPlayer, drawBody, drawTargetRing, drawSplat, SPLAT_MS, drawInfectAura, drawBodyInfectMark, drawShot, SHOT_MS, drawBurntBody, drawBoom, BOOM_MS, drawBombTag, drawBombArt } from '../render/playerRender.js';
import { colors, setMapLook, withAlpha } from '../render/palette.js';
import { buildAbilityButtons, abilityGroups, setButtonAbility, pickTarget, pickBody, paintAbilityButton, NO_TARGET } from '../abilities.js';
import { createFog, createVignette } from '../render/fog.js';
import { createMinimap, createFullMap } from '../render/minimap.js';
import { createInput } from '../input.js';
import * as hud from '../hud.js';
import { colorHex } from '../render/character.js';
import * as meeting from './meeting.js';
import { renderVictory } from './victory.js';
import * as sideChat from '../sideChat.js';
import { sfx } from '../sound.js';
import { setAmbience } from '../ambience.js';
import { effects, reducedMotion } from '../audio.js';
import { drawCables, drawGondolaBack, drawGondolaFront } from '../cableUi.js';
import { drawBoulders, boulderAudio, boulderPositions } from '../boulderUi.js';
import { drawAirlockPoints, drawHatchOpen, hatchOpenAt, drawSandPiles, drawTransitShade, drawSuffocation, suffocationSway } from '../airlockUi.js';

const RAYS_NORMAL = 96;
const RAYS_LOW = 48;

let ctx = null;
let world = null;
let mapRenderer = null, fog = null, vignette = null, minimap = null, fullMap = null;
let input = null;
let cam = createCamera();
let raf = 0, lastT = 0, running = false;
let canvas, g;
let pendingSnaps = [];
let fps = { frames: 0, acc: 0, value: 0 };
let nearTarget = null;
let abilityButtons = new Map(); // groupKey(slot) → button
const activeAbility = new Map(); // groupKey → 지금 버튼에 보이는 능력 (같은 slot이면 대상이 있는 능력)
let abilityRoleKey = ''; // 버튼을 만든 직업 (바뀌면 다시 만든다)
const abilityTargets = new Map(); // abilityId → 현재 대상 { id, x, y } | null
const cooldownTotals = new Map(); // abilityId → 이번 쿨타임의 전체 길이(ms, 게이지용)
const examined = new Set(); // 내가 조사한 시체 id (장의사 — 같은 시체는 다시 고르지 않는다)
let nearBody = null;
const GHOST_TINT_ALPHA = 0.25;
let modal = null;
let emPanel = null; // 긴급 회의 판
const uiBusy = () => !!(modal?.isOpen() || emPanel?.isOpen());
let stationById = new Map(); // stationId → 맵 스테이션 {stationId, missionId, stepIndex, type, x, y, roomId}
let stationStatus = new Map(); // stationId → 'active' | 'done' (내 목록 기준, 나머지는 idle)
let pendingStart = 0; // missionStart를 보낸 시각 (응답 전 중복 전송 방지)
let listCollapsed = false;
let busyPath = null;
let markPath = null;
let lastGhostView = null;
const START_WAIT_MS = 1500;
const VENT_ARROW_R = 96; // 화면 px: 내 캐릭터에서 화살표까지
let ventById = new Map();
let fixPoints = []; // 사보타주 수리 지점 [{id, kind, x, y, roomId}]
let sabotageMapOpen = false; // 지도가 사보타주 모드로 열려 있다
let centerTimer = 0;
let ventArrowKey = '';
let ventKeyLatch = false; // 벤트 안에서 방향키: 한 번 누를 때 한 번만 이동
let pendingVent = 0;
let shake = { until: 0, mag: 0 };
let lastVent = null, lastVentChange = -1e9, lastFoot = 0, lastInfected = false;
let selfVentAnim = null; // 내 벤트 출입 연출 { kind:'enter'|'exit', at }
let lastExitVent = null; // 방금 나온 벤트 (뚜껑 닫힘 연출)
// 관전: 따라가는 사람(id) 또는 자유 시점 카메라 위치(px). WASD·조이스틱 = 자유 이동, Q/E·◀▶ = 사람 바꾸기
const spec = { follow: null, x: null, y: null, label: '' };
const SPEC_FREE_TILES = 9; // 자유 시점 이동 속도(타일/초)

/* ───── 캔버스 크기 ───── */

function resize() {
  if (!canvas) return;
  const dpr = canvasDpr();
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  fitCamera(cam, w, h);
  minimap?.invalidate(); fullMap?.invalidate();
}

/* ───── 상호작용 대상 (정적 맵 데이터로 클라가 판단) ───── */

function findNearTarget() {
  if (!world?.ready || ctx.state.phase !== PHASE.PLAYING || uiBusy()) return null;
  const ts = world.map.tileSize;
  const sx = world.self.x, sy = world.self.y;
  let best = null, bestD = Infinity;
  // 내 현재 단계 스테이션만 (서버와 같은 거리·시선 규칙. 유령은 시선 검사 없음)
  for (const m of ctx.state.missions) {
    if (m.done || !m.stationId) continue;
    const st = stationById.get(m.stationId);
    if (!st) continue;
    const ox = st.x * ts, oy = st.y * ts;
    const d = Math.hypot(ox - sx, oy - sy);
    if (d > WORLD.INTERACT_MISSION_TILES * ts || d >= bestD) continue;
    if (canAct() && !hasLineOfSight(world.map.grid, sx, sy, ox, oy)) continue;
    bestD = d;
    best = { kind: 'mission', x: ox, y: Math.min(oy - ts * 0.6, sy - 20), label: m.name, missionId: m.missionId };
  }
  // 사보타주 수리 지점: 위기 중 · 산 사람만 (팀 무관 — 서버와 같은 규칙)
  if (canAct() && world.sabotage && !world.vent) {
    const f = fixPoints.find((o) => o.kind === world.sabotage.kind);
    if (f) {
      const ox = f.x * ts, oy = f.y * ts;
      const d = Math.hypot(ox - sx, oy - sy);
      if (d <= WORLD.INTERACT_MISSION_TILES * ts && d < bestD && hasLineOfSight(world.map.grid, sx, sy, ox, oy)) {
        bestD = d;
        best = { kind: 'mission', x: ox, y: Math.min(oy - ts * 0.6, sy - 20), label: SABOTAGE.CRISES[f.kind].fixName, missionId: sabotageFixId(f.kind) };
      }
    }
  }
  // 사막 에어록: 기지 안이면 산소통 끼우는 곳, 바깥이면 해치 앞(산 사람만, 팀 무관 — 서버와 같은 규칙)
  if (canAct() && !world.vent && !world.transit) {
    const side = world.outdoor ? 'in' : 'out';
    for (const o of world.map.objects) {
      if (o.type !== 'airlock' || o.side !== side) continue;
      const ox = o.x * ts, oy = o.y * ts;
      const d = Math.hypot(ox - sx, oy - sy);
      if (d > WORLD.INTERACT_MISSION_TILES * ts || d >= bestD || !hasLineOfSight(world.map.grid, sx, sy, ox, oy)) continue;
      bestD = d;
      best = { kind: 'mission', x: ox, y: Math.min(oy - ts * 0.6, sy - 20), label: (side === 'out' ? AIR.EXIT : AIR.ENTER).name, missionId: o.id };
    }
  }
  // 협곡 케이블카: 승강장 지점(산 사람만, 팀 무관 — 서버와 같은 규칙). 누르면 바로 곤돌라에 오른다
  if (canAct() && !world.vent && !world.transit) {
    for (const o of world.map.objects) {
      if (o.type !== 'cable') continue;
      const ox = o.x * ts, oy = o.y * ts;
      const d = Math.hypot(ox - sx, oy - sy);
      if (d > WORLD.INTERACT_MISSION_TILES * ts || d >= bestD || !hasLineOfSight(world.map.grid, sx, sy, ox, oy)) continue;
      bestD = d;
      best = { kind: 'mission', x: ox, y: Math.min(oy - ts * 0.6, sy - 20), label: '케이블카 타기', missionId: cableMissionId(o.cableId, o.side) };
    }
  }
  if (canAct() && world.vent) {
    const v = ventById.get(world.vent);
    return v ? { kind: 'ventExit', x: v.x * ts, y: Math.min(v.y * ts - ts * 0.6, sy - 20), label: '벤트에서 나가기' } : null;
  }
  if (canAct() && ctx.state.role?.canVent) {
    for (const v of ventById.values()) {
      const ox = v.x * ts, oy = v.y * ts;
      const d = Math.hypot(ox - sx, oy - sy);
      if (d > WORLD.INTERACT_VENT_TILES * ts || d >= bestD) continue;
      if (!hasLineOfSight(world.map.grid, sx, sy, ox, oy)) continue;
      bestD = d;
      best = { kind: 'vent', x: ox, y: Math.min(oy - ts * 0.6, sy - 20), label: '벤트 들어가기', ventId: v.id };
    }
    // 벤트 쿨타임(직업 ventCooldown — 기계공): 기다리는 동안은 남은 초만 보여 준다
    const wait = best?.kind === 'vent' && ctx.state.role.ventCooldown > 0 ? cooldownLeft(world, 'vent', performance.now()) : 0;
    if (wait > 0) { best.label = `벤트 ${Math.ceil(wait / 1000)}초 뒤`; best.wait = true; }
  }
  if (canAct()) {
    for (const o of world.map.objects) {
      if (o.type !== 'emergency') continue;
      const ox = o.x * ts, oy = o.y * ts;
      const d = Math.hypot(ox - sx, oy - sy);
      if (d <= WORLD.INTERACT_EMERGENCY_TILES * ts && d < bestD) {
        bestD = d;
        // 안내문이 내 이름표와 겹치지 않도록 항상 내 머리 위보다 높게
        best = { kind: 'emergency', x: ox, y: Math.min(oy - ts * 1.2, sy - 20), label: '긴급 회의', obj: o };
      }
    }
  }
  return best;
}

function useAction() {
  if (ctx.state.spectating) { specCycle(1); return; } // 관전: E = 다음 사람
  if (ctx.state.phase !== PHASE.PLAYING || uiBusy()) return;
  if (!nearTarget) return;
  if (nearTarget.kind === 'mission') {
    const now = performance.now();
    if (now - pendingStart < START_WAIT_MS) return;
    pendingStart = now;
    ctx.sendQuiet(C2S.MISSION_START, { missionId: nearTarget.missionId });
    return;
  }
  if (nearTarget.kind === 'emergency') { emPanel.open(); return; }
  if (nearTarget.kind === 'vent' || nearTarget.kind === 'ventExit') {
    if (nearTarget.wait) { sfx('deny'); return; }
    const now = performance.now();
    if (now - pendingVent < 300) return;
    pendingVent = now;
    ctx.sendQuiet(C2S.VENT, nearTarget.kind === 'vent' ? { action: 'enter', ventId: nearTarget.ventId } : { action: 'exit' });
  }
}

function ventMove(id) {
  if (!world?.vent || ctx.state.phase !== PHASE.PLAYING) return;
  const now = performance.now();
  if (now - pendingVent < 300) return;
  pendingVent = now;
  ctx.sendQuiet(C2S.VENT, { action: 'move', ventId: id });
}

const VENT_DENY = { range: '벤트에 더 가까이 가야 해요', blocked: '벽에 가로막혀 있어요', busy: '미션 중에는 쓸 수 없어요' };
export function onVentDenied(c, m) {
  pendingVent = 0;
  const t = VENT_DENY[m.reason];
  if (t) { c.toast(t); sfx('deny'); }
}

/** 벤트 안: 연결된 벤트 방향으로 화살표(클릭/탭 또는 방향키) */
function updateVentArrows() {
  const box = $('vent-arrows');
  const cur = world?.alive && world.vent && ctx.state.phase === PHASE.PLAYING ? ventById.get(world.vent) : null;
  show(box, !!cur);
  if (!cur) { ventArrowKey = ''; return; }
  const ts = world.map.tileSize;
  const center = worldToScreen(cam, world.draw.x, world.draw.y);
  const key = `${cur.id}`;
  if (key !== ventArrowKey) {
    ventArrowKey = key;
    box.replaceChildren(...cur.links.map((id) => {
      const v = ventById.get(id);
      const b = el('button', { type: 'button', class: 'vent-arrow', 'aria-label': `${v?.roomName ?? ''} 벤트로 이동`, onclick: () => ventMove(id) });
      b.innerHTML = iconSvg('arrow');
      b.append(el('small', {}, v?.roomName ?? ''));
      b.dataset.id = id;
      return b;
    }));
  }
  for (const b of box.children) {
    const v = ventById.get(b.dataset.id);
    const a = Math.atan2(v.y * ts - cur.y * ts, v.x * ts - cur.x * ts);
    b.style.left = `${center.x + Math.cos(a) * VENT_ARROW_R}px`;
    b.style.top = `${center.y + Math.sin(a) * VENT_ARROW_R}px`;
    b.querySelector('svg').style.transform = `rotate(${a}rad)`;
  }
  // 방향키/조이스틱: 가장 가까운 각도의 연결 벤트로 (누를 때마다 한 번)
  const vec = input.vector();
  const mag = Math.hypot(vec.dx, vec.dy);
  if (mag < 0.5) { ventKeyLatch = false; return; }
  if (ventKeyLatch) return;
  const va = Math.atan2(vec.dy, vec.dx);
  let best = null, bestDiff = 0.9; // 약 50도 안
  for (const id of cur.links) {
    const v = ventById.get(id);
    const a = Math.atan2(v.y - cur.y, v.x - cur.x);
    const diff = Math.abs(Math.atan2(Math.sin(a - va), Math.cos(a - va)));
    if (diff < bestDiff) { bestDiff = diff; best = id; }
  }
  if (best) { ventKeyLatch = true; ventMove(best); }
}

/* ───── 미션 ───── */

function rebuildStationStatus() {
  stationStatus = new Map();
  for (const m of ctx.state.missions) {
    const doneUpTo = m.done ? m.stepCount : m.stepIndex;
    for (let i = 0; i < doneUpTo; i++) stationStatus.set(`${m.missionId}:${i}`, 'done');
    if (!m.done && m.stationId) stationStatus.set(m.stationId, 'active');
  }
}

function renderMissionList() {
  const list = ctx.state.missions;
  const box = $('mission-list');
  show(box, list.length > 0);
  if (!list.length) return;
  box.classList.toggle('is-collapsed', listCollapsed);
  $('mission-list-toggle').setAttribute('aria-expanded', String(!listCollapsed));
  const done = list.filter((m) => m.done).length;
  $('mission-list-count').textContent = `${done}/${list.length}`;
  const items = list.map((m) => {
    const mark = el('span', { class: 'mi-mark' });
    if (m.done) mark.innerHTML = iconSvg('check');
    return el('li', { class: `mission-item${m.done ? ' is-done' : ''}` },
      mark,
      el('span', { class: 'mi-name' }, m.name),
      el('span', { class: 'mi-room' }, m.done ? '' : m.roomName),
      m.stepCount > 1 ? el('span', { class: 'mi-step num' }, m.done ? `${m.stepCount}/${m.stepCount}단계` : `${m.stepIndex + 1}/${m.stepCount}단계`) : null);
  });
  $('mission-list-items').replaceChildren(...items);
}

/** 사막: 바깥 미션이 남았는데 기지 안이면 → 가까운 산소 장비실로, 바깥이면 → 가까운 해치로 (내 목록·내 위치로만) */
function stationOutdoor(stationId) {
  const st = stationById.get(stationId), map = world?.map;
  if (!st || !map?.outdoorArr) return false;
  return map.outdoorArr[Math.floor(st.y) * map.width + Math.floor(st.x)] === 1;
}
function airlockGuide() {
  if (!world?.map.airlocks?.length || !world.alive) return null;
  const objs = world.map.objects.filter((o) => o.type === 'airlock');
  const me = world.self ?? { x: 0, y: 0 };
  const nearest = (side) => {
    let best = null, bd = Infinity;
    for (const o of objs) {
      if (o.side !== side) continue;
      const d = Math.hypot(o.x * WORLD.TILE - me.x, o.y * WORLD.TILE - me.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  };
  if (world.outdoor) return { text: '돌아올 땐 해치 앞에서 E', target: nearest('in') };
  if (!ctx.state.missions.some((m) => !m.done && stationOutdoor(m.stationId))) return null;
  return { text: '바깥 미션은 산소 장비실에서 나가요', target: nearest('out') };
}

export function onMissions() {
  rebuildStationStatus();
  if (running) renderMissionList();
}

export function onMissionPuzzle(c, m) {
  pendingStart = 0;
  if (!running || c.state.phase !== PHASE.PLAYING) { c.sendQuiet(C2S.MISSION_CANCEL, {}); return; }
  // 사보타주 수리는 내 목록에 없다 — 서버가 퍼즐과 함께 이름·설명을 보낸다
  const mission = c.state.missions.find((x) => x.missionId === m.missionId)
    ?? (m.title ? { name: m.title, desc: m.desc ?? '', roomName: world?.map.rooms.find((r) => r.id === m.roomId)?.name ?? (world?.outdoor ? '바깥 모래밭' : ''), stepCount: 1 } : null);
  input?.reset(); // 이동 키를 누른 채로 열려도 멈춘다(세션 중엔 서버도 이동을 멈춘다)
  modal.open(mission, m);
}

/** 곤돌라에 탄 다른 사람의 케이블: 그 사람 x가 걸치는 케이블(스냅샷엔 위치와 cable 표시만 온다) */
function nearestCable(x) {
  const ts = world.map.tileSize;
  let best = null, bd = Infinity;
  for (const c of world.map.cables ?? []) {
    const lo = Math.min(c.a.x, c.b.x) * ts - ts, hi = Math.max(c.a.x, c.b.x) * ts + ts;
    const d = x < lo ? lo - x : x > hi ? x - hi : 0;
    if (d < bd) { bd = d; best = c.id; }
  }
  return best;
}

const START_FAIL_TEXT = { range: '조금 더 가까이 가야 해요', blocked: '벽에 가로막혀 있어요', done: '이미 끝났어요', vent: '벤트 안에서는 할 수 없어요', cableDown: '지진으로 케이블카가 멈췄어요' };
const CLOSE_TEXT = { timeout: '시간이 지나 미션이 닫혔어요', range: '미션 지점에서 너무 멀어졌어요', fixed: '다른 사람이 먼저 고쳤어요' }; // 회의로 닫힐 때는 토스트 없이 (회의 화면이 바로 뜬다)

export function onMissionResult(c, m) {
  if (m.stage === 'start') {
    pendingStart = 0;
    const t = START_FAIL_TEXT[m.reason];
    if (t) c.toast(t);
    return;
  }
  const wasOpen = modal?.isOpen();
  if (m.ok && !m.airlock) sfx(m.missionDone ? 'mission' : 'step'); // 에어록은 해치 소리가 대신한다
  if (m.ok && m.fix) showCenter(`${SABOTAGE.CRISES[m.fix]?.fixName ?? '수리'} 완료`, '');
  modal?.result(m);
  if (!m.ok && m.closed && wasOpen && CLOSE_TEXT[m.reason]) c.toast(CLOSE_TEXT[m.reason]);
}

function updateProgressBar() {
  const p = world.progress;
  const box = $('hud-missions');
  const on = !!p && p.total > 0 && ctx.state.phase === PHASE.PLAYING;
  show(box, on);
  if (!on) return;
  // 승리 목표(설정 missionWinPercent) 기준으로 찬다 — 바가 가득 = 시민 미션 승리
  const pct = Math.max(0, Math.min(100, Math.floor((p.done / missionGoal(p.total, ctx.state.settings)) * 100)));
  const txt = `${pct}%`;
  if ($('mission-pct').textContent !== txt) {
    $('mission-pct').textContent = txt;
    $('mission-bar-fill').style.width = txt;
  }
}

/** 미션 중인 다른 사람 머리 위 작은 공구 아이콘 */
function drawBusyIcon(g, x, y, C) {
  busyPath ??= new Path2D(ICON_PATHS.wrench);
  const cx = x, cy = y - 46, r = 8;
  g.fillStyle = C.bg1; g.strokeStyle = C.lineStrong; g.lineWidth = 1;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.save();
  g.translate(cx - 6, cy - 6); g.scale(0.5, 0.5);
  g.strokeStyle = C.accent; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke(busyPath);
  g.restore();
}

/** 전체 지도/미니맵용: 내 현재 단계 스테이션만 */
function missionMarkers() {
  const out = [];
  for (const m of ctx.state.missions) {
    if (m.done || !m.stationId) continue;
    const st = stationById.get(m.stationId);
    if (st) out.push({ x: st.x, y: st.y });
  }
  const g = airlockGuide();
  if (g?.target) out.push({ x: g.target.x, y: g.target.y, label: world.outdoor ? '입구' : '출구' });
  return out;
}

/** 버튼/키: 그 묶음에서 지금 보이는 능력을 쓴다 */
function pressGroup(key) {
  const a = activeAbility.get(key);
  if (a) useAbility(a);
}

/** 능력 사용: 표시 중인 대상에게 useAbility. 판정은 서버. */
function useAbility(a) {
  if (ctx.state.phase !== PHASE.PLAYING || !world?.alive || world.vent || uiBusy()) return;
  if (world.uses?.[a.id] === 0) { ctx.toast('더 이상 쓸 수 없어요'); sfx('deny'); return; }
  if (cooldownLeft(world, a.id, performance.now()) > 0) return;
  const target = abilityTargets.get(a.id);
  if (!target) return;
  sfx(a.sound || 'ability'); // 능력 정의의 sound(본인에게만 — 군기 호루라기, 감염 등)
  ctx.sendQuiet(C2S.USE_ABILITY, target.self ? { id: a.id } : { id: a.id, targetId: target.id });
}

/* ───── 폭탄(폭탄마) — 받은 사람: 넘기기(G) · 카운트다운 ───── */

const bombLeft = (now) => (world.bomb?.leftMs === undefined ? null : Math.max(0, world.bomb.leftMs - (now - world.bombAt)));
const bombPassLeft = (now) => Math.max(0, (world.bomb?.passMs ?? 0) - (now - world.bombAt));

/** 넘길 대상: 가까운 산 사람(진영 무관) — 사거리 + 벽. 판정은 서버 */
function updateBombPass(now) {
  if (!world.bomb || !canAct() || world.vent || world.transit || ctx.state.phase !== PHASE.PLAYING) return null;
  if (bombPassLeft(now) > 0) return null;
  const range = BOMB.PASS_RANGE_TILES * world.map.tileSize;
  let best = null, bd = Infinity;
  for (const [id, e] of world.others) {
    if (e.ghost || e.inVent || e.cable) continue;
    const d = Math.hypot(e.x - world.draw.x, e.y - world.draw.y);
    if (d > range || d >= bd) continue;
    if (!hasLineOfSight(world.map.grid, world.draw.x, world.draw.y, e.x, e.y)) continue;
    best = { id, x: e.x, y: e.y }; bd = d;
  }
  return best;
}

function passBomb() {
  if (!world?.bomb || !bombTarget || uiBusy()) return;
  const now = performance.now();
  if (now - pendingPass < 400) return;
  pendingPass = now;
  sfx('bombPass');
  ctx.sendQuiet(C2S.BOMB_PASS, { targetId: bombTarget.id });
}

/** 받음 알림 · 넘기기 버튼 · 마지막 3초 카운트다운(큰 숫자 + 째깍) */
function updateBombHud(now, playing) {
  const b = playing && world.alive ? world.bomb : null;
  if ((b?.id ?? null) !== lastBombId) {
    if (b) { showBombPop(); sfx('bombGot'); }
    else if (lastBombId && world.alive) sfx('ventOut');
    lastBombId = b?.id ?? null;
  }
  const btn = $('act-pass');
  show(btn, !!b);
  const box = $('bomb-hud');
  show(box, !!b);
  if (!b) { lastBombSec = 0; return; }
  const passLeft = bombPassLeft(now);
  btn.disabled = passLeft > 0 || !bombTarget;
  btn.classList.toggle('is-ready', !btn.disabled);
  btn.querySelector('.act-cd').textContent = passLeft > 0 ? String(Math.ceil(passLeft / 1000)) : '';
  const left = bombLeft(now);
  const sec = left === null ? 0 : Math.max(1, Math.ceil(left / 1000));
  box.classList.toggle('is-count', left !== null);
  const txt = left === null ? (passLeft > 0 ? `폭탄 · ${Math.ceil(passLeft / 1000)}초 뒤 넘기기` : '폭탄 · G로 넘기기') : String(sec);
  if (box.dataset.txt !== txt) { box.dataset.txt = txt; $('bomb-hud-text').textContent = txt; }
  if (left !== null && sec !== lastBombSec) { lastBombSec = sec; sfx('bombTick', { i: 3 - sec }); }
}

/** 폭탄 받음: 글자 대신 큰 폭탄 그림이 스르륵 떠올랐다 사라진다 (움직임은 CSS, 불꽃은 여기서 2.6초만 그림) */
let bombPopRaf = 0;
const BOMB_POP_MS = 2600;
function showBombPop() {
  const cv = $('bomb-pop');
  cancelAnimationFrame(bombPopRaf);
  show(cv, false); void cv.offsetWidth; show(cv, true);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const size = Math.round(cv.offsetWidth * dpr) || 240;
  cv.width = size; cv.height = size;
  const pg = cv.getContext('2d');
  const still = reducedMotion();
  const t0 = performance.now();
  const step = (t) => {
    pg.clearRect(0, 0, size, size);
    drawBombArt(pg, size * 0.46, size * 0.56, size * 0.3, (t - t0) / 1000, still);
    if (t - t0 < BOMB_POP_MS) bombPopRaf = requestAnimationFrame(step);
    else show(cv, false);
  };
  bombPopRaf = requestAnimationFrame(step);
}

function report() {
  if (ctx.state.phase !== PHASE.PLAYING || !world?.alive || !nearBody || world.vent || uiBusy()) return;
  sfx('press');
  ctx.sendQuiet(C2S.REPORT, {});
}

function onKey(code) {
  if (ctx.state.spectating) {
    if (code === 'KeyQ') { specCycle(-1); return true; }
    if (code === 'KeyE') { specCycle(1); return true; }
    if (code === 'Escape' && !$('map-overlay').classList.contains('hidden')) { show($('map-overlay'), false); return true; }
    return false;
  }
  if (ctx.state.phase !== PHASE.PLAYING || uiBusy()) return false;
  if (code === 'Escape' && !$('map-overlay').classList.contains('hidden')) { setMapMode(false); show($('map-overlay'), false); return true; }
  if (code === 'KeyR') { report(); return true; }
  if (code === 'KeyG' && world?.bomb) { passBomb(); return true; }
  for (const g of abilityGroups(ctx.state.role)) {
    const a = activeAbility.get(g.key) ?? g.abilities.at(-1);
    if (a.key && code === `Key${a.key.toUpperCase()}`) { pressGroup(g.key); return true; }
  }
  return false;
}

function isTeammate(id) {
  return ctx.state.teammates.some((t) => t.id === id);
}

/** 이름표 색: 내가 볼 수 있는 직업이 마피아 팀이면 --mafia (동료 / 유령에게 공개된 경우) */
/** 판에서 움직이고 행동할 수 있나 — 살아 있고 배 속이 아님 */
const canAct = () => world.alive && !world.eatenBy;

function nameColor(p, C) {
  if (!p) return undefined;
  if (p.id !== ctx.state.you && p.id === ctx.state.lover?.id) return C.lover; // 연인(분홍)
  const team = p.role?.team ?? ctx.state.teammates.find((t) => t.id === p.id)?.role?.team;
  return team === 'mafia' ? C.mafia : undefined;
}

/** 능력 대상 'nearbyVent'(기계공 벤트): 서버와 같은 거리·시선 규칙으로 가장 가까운 벤트 */
function pickVent() {
  const ts = world.map.tileSize, sx = world.self.x, sy = world.self.y;
  let best = null, bd = Infinity;
  for (const v of ventById.values()) {
    const d = Math.hypot(v.x * ts - sx, v.y * ts - sy);
    if (d > WORLD.INTERACT_VENT_TILES * ts || d >= bd || !hasLineOfSight(world.map.grid, sx, sy, v.x * ts, v.y * ts)) continue;
    bd = d; best = { id: v.id, noRing: true }; // 벤트는 E 안내가 이미 보이니 대상 링은 그리지 않는다
  }
  return best;
}

/** 벤트 체류 바(기계공): 벤트 위 노랑 막대가 줄어들다 다 되면 서버가 강제로 꺼낸다 */
function drawVentTimer(g, x, y, ts, k, C) {
  const w = ts * 1.3, h = Math.max(4, ts * 0.14);
  g.fillStyle = C.ventTimerTrack;
  g.beginPath(); g.roundRect ? g.roundRect(x - w / 2 - 2, y - 2, w + 4, h + 4, 3) : g.rect(x - w / 2 - 2, y - 2, w + 4, h + 4); g.fill();
  g.fillStyle = C.ventTimer;
  if (k > 0) { g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y, w * k, h, 2) : g.rect(x - w / 2, y, w * k, h); g.fill(); }
}

function updateAbilities(now) {
  const { state } = ctx;
  const key = `${state.role?.id ?? ''}`;
  if (key !== abilityRoleKey) {
    abilityRoleKey = key;
    abilityButtons = buildAbilityButtons($('ability-bar'), state.role, pressGroup);
    $('ability-bar').dataset.team = state.role?.team ?? ''; // 시민팀 능력은 초록, 마피아는 빨강으로 준비 표시
    activeAbility.clear();
    abilityTargets.clear();
  }
  const alive = canAct() && !world.vent && state.phase === PHASE.PLAYING;
  show($('ability-bar'), canAct());
  const others = [];
  for (const [id, e] of world.others) others.push({ id, x: e.x, y: e.y, ghost: e.ghost, mark: e.mark });
  const pointed = new Set((world.pointers ?? []).filter((q) => q.id).map((q) => q.id));
  const opts = { grid: world.map.grid, settings: state.settings, isTeammate, examined, pointed };
  for (const g of abilityGroups(state.role)) {
    const b = abilityButtons.get(g.key);
    if (!b) continue;
    // 묶음 안 능력마다 대상·쿨타임·횟수 → 대상이 있고 쓸 수 있는 앞의 능력, 없으면 마지막(기본, 보통 킬)
    let shown = null;
    for (const a of g.abilities) {
      const left = cooldownLeft(world, a.id, now);
      if (left <= 0) cooldownTotals.delete(a.id);
      else if (left > (cooldownTotals.get(a.id) ?? 0)) cooldownTotals.set(a.id, left);
      const locked = a.locked && !world.unlocked.has(a.id);
      const target = !alive || locked ? null : a.target === 'nearbyBody' ? pickBody(a, world.draw, world.bodies, opts)
        : a.target === 'nearbyVent' ? pickVent()
        : a.target === 'none' || a.target === 'self' ? NO_TARGET : pickTarget(a, world.draw, others, opts);
      abilityTargets.set(a.id, target);
      if (!shown && target && left <= 0 && world.uses?.[a.id] !== 0) shown = a;
    }
    shown ??= g.abilities.at(-1);
    // 잠긴 능력(해금 전)만 있는 버튼은 숨긴다 — 스파이: 가짜 미션을 다 끝내면 골드건이 나타난다
    // showLocked면 숨기지 않고 잠긴 동안의 얼굴(lockedIcon·lockedName)로 꺼진 채 보인다(사이코소시오패스 추적 → 킬)
    const isLocked = (a) => a.locked && !world.unlocked.has(a.id);
    const hidden = g.abilities.every((a) => isLocked(a) && !a.showLocked);
    const lockedShown = isLocked(shown) && shown.showLocked;
    if (b.hidden !== hidden) b.hidden = hidden;
    for (const a of g.abilities) if (a !== shown) abilityTargets.set(a.id, null); // 대상 링은 보이는 능력 것만
    if (activeAbility.get(g.key) !== shown && activeAbility.has(g.key) && shown.target === 'nearbyBody') sfx('prompt');
    activeAbility.set(g.key, shown);
    setButtonAbility(b, lockedShown ? { ...shown, id: `${shown.id}:locked`, iconId: shown.lockedIcon ?? shown.iconId, face: null, label: shown.lockedName ?? shown.label } : shown);
    const uses = world.uses?.[shown.id];
    const left = uses === 0 ? 0 : cooldownLeft(world, shown.id, now); // 다 쓴 능력은 쿨타임 게이지 없이 꺼진 채로
    const waiting = !!world.waiting?.has(shown.id); // 장의사 추적: 가리킨 시체를 조사해야 다시 돈다
    paintAbilityButton(b, { leftMs: left, totalMs: cooldownTotals.get(shown.id) ?? 0, hasTarget: !!abilityTargets.get(shown.id) && uses !== 0 && !waiting });
    b.disabled = !alive || uses === 0 || waiting || lockedShown;
    b.classList.toggle('is-spent', uses === 0 || waiting || lockedShown);
    let u = b.querySelector('.uses');
    if (uses !== undefined) {
      if (!u) { u = el('span', { class: 'uses num' }); b.append(u); }
      const txt = `x${uses}`;
      if (u.textContent !== txt) u.textContent = txt;
    } else u?.remove();
  }
}

function findNearBody() {
  if (!canAct() || world.vent || ctx.state.phase !== PHASE.PLAYING) return null;
  const r = REPORT_RANGE_TILES * world.map.tileSize;
  let best = null, bestD = Infinity;
  for (const b of world.bodies) {
    if (b.burnt) continue; // 폭탄에 탄 시체는 신고할 수 없다
    const d = Math.hypot(b.x - world.self.x, b.y - world.self.y);
    if (d <= r && d < bestD) { best = b; bestD = d; }
  }
  return best;
}

/** 지도 열기/닫기. 마피아팀(canSabotage)은 게임 중 지도 = 사보타주 지도(전력실·산소 생성실·문마다 버튼) */
function toggleMap() {
  const ov = $('map-overlay');
  const open = ov.classList.contains('hidden');
  setMapMode(open && ctx.state.phase === PHASE.PLAYING && !!ctx.state.role?.canSabotage);
  ov.classList.toggle('in-meeting', open && meeting.isOpen()); // 회의 중엔 회의 화면 위에 — 지도만(미션·사보타주 표시 없음)
  show(ov, open);
  sfx(open ? 'slideIn' : 'slideOut');
  fullMap?.invalidate();
  if (open) setMapAlert(false);
}

/** 지도 아이콘 위 "!" (마피아: 지도에서 사보타주를 쓸 수 있다는 알림 — 처음 열면 사라진다) */
function setMapAlert(on) {
  $('btn-map').classList.toggle('has-alert', on);
}

function setMapMode(sabotage) {
  sabotageMapOpen = sabotage;
  $('map-overlay').classList.toggle('map-overlay-sabotage', sabotage);
  $('map-title').textContent = sabotage ? '사보타주' : ({ greenhouse: '온실 지도', desert: '사막 기지 지도', canyon: '협곡 기지 지도', temple: '고대 사원 지도' }[world?.map.look] ?? '우주선 지도');
  show($('sabotage-layer'), sabotage);
  invalidateSabotageLayer();
}

/* 능력 연출(본인만): {kind, color, targetId?|bodyId?, at} — 대상은 매 프레임 지금 위치를 따라간다 */
let abilityFx = [];
function addAbilityFx(kind, colorKey, where = {}) {
  abilityFx.push({ kind, colorKey, ...where, at: performance.now() });
}

/** 화면 가운데 잠깐 뜨는 알림 (영매사 · 장의사 · 해금) */
function showCenter(title, sub = '', { gold = false, ms = 3200 } = {}) {
  const box = $('center-msg');
  $('center-msg-title').textContent = title;
  $('center-msg-sub').textContent = sub;
  box.classList.toggle('is-gold', gold);
  show(box, false); void box.offsetWidth; show(box, true);
  clearTimeout(centerTimer);
  centerTimer = setTimeout(() => show(box, false), ms);
}

/** 직업 능력 결과(본인에게만). 게임 화면에서 처리했으면 true */
export function onAbilityResult(_c, msg) {
  if (msg.ability === 'seance') { addAbilityFx('wave', 'ptrSeance'); showCenter(`현재 ${msg.ghosts}명의 유령이 있습니다.`); sfx('rolePop'); return true; }
  if (msg.ability === 'autopsy') {
    examined.add(msg.bodyId);
    addAbilityFx('scan', 'ptrTrack', { bodyId: msg.bodyId });
    showCenter(`${msg.name || '이 사람'}의 직업은 ${msg.roleName}`, msg.infected ? '역병에 감염된 시체예요' : '', { ms: 4200 });
    sfx('rolePop');
    return true;
  }
  if (msg.ability === 'track') {
    if (msg.found) addAbilityFx('wave', 'ptrTrack');
    if (msg.found) showCenter('가장 먼 시체를 가리켜요', `약 ${msg.tiles}칸 · 조사하면 다시 쓸 수 있어요`);
    else showCenter('찾을 시체가 없어요');
    sfx('rolePop');
    return true;
  }
  if (msg.ability === 'whistle') { addAbilityFx('burst', 'whistleMark', { targetId: msg.targetId }); return true; } // 글자 없이 — 소리(whistlePeep) + 발밑 파란 표시만
  if (msg.ability === 'stalk') { addAbilityFx('lock', 'ptrStalk', { targetId: msg.targetId }); showCenter(`${msg.name} 추적 시작`, '화살표가 계속 따라가요'); return true; }
  if (msg.ability === 'inspect') {
    addAbilityFx('scan', 'fxInspect', { targetId: msg.targetId });
    showCenter(msg.name, msg.killed ? '이번 라운드에 사람을 죽였어요' : '이번 라운드엔 아무도 죽이지 않았어요', { ms: 4200 });
    sfx('rolePop');
    return true;
  }
  if (msg.ability === 'rival') { // 사이코소시오패스: 가짜 미션을 다 끝냄 → 다른 한 명 공개 + 화살표, 버튼이 킬로
    if (msg.name) { addAbilityFx('lock', 'ptrStalk', { targetId: msg.targetId }); showCenter(`${msg.name}님이 다른 사이코소시오패스예요`, msg.alive ? '화살표를 따라가 죽이면 사이코패스가 돼요' : '이미 죽었어요', { gold: true }); }
    else showCenter('다른 사이코소시오패스가 없어요', '', { gold: true });
    sfx('rolePop');
    return true;
  }
  if (msg.ability === 'unlock') { showCenter(`${msg.name ?? '새 능력'}을 얻었습니다`, '가짜 미션을 모두 끝냈어요', { gold: true }); sfx('rolePop'); return true; }
  return false;
}

/* ───── 프레임 ───── */

let bombTarget = null, lastBombId = null, lastBombSec = 0, pendingPass = 0; // 폭탄 넘기기 대상 · 받음 알림 · 카운트다운 소리
let lastEaten = null, lastBelly = 0; // 배 속 상태 변화(소리·안내)
let visionTiles = null, visionAt = 0; // 화면에 그리는 시야 반경(타일) — 정전 때 목표값으로 천천히 따라간다

function nameOf(id) {
  return ctx.state.room?.players.find((p) => p.id === id);
}

/* ───── 관전 카메라 ───── */

/** 따라갈 수 있는 사람: 지금 화면에 있는 산 사람(방 입장 순서) */
function specCandidates() {
  return (ctx.state.room?.players ?? []).filter((p) => { const e = world?.others.get(p.id); return e && !e.ghost; }).map((p) => p.id);
}

function specCycle(dir) {
  const ids = specCandidates();
  if (!ids.length) { spec.follow = null; renderSpecBar(); return; }
  const i = ids.indexOf(spec.follow);
  spec.follow = ids[(i < 0 ? (dir > 0 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length)];
  renderSpecBar();
}

function renderSpecBar() {
  const p = spec.follow ? nameOf(spec.follow) : null;
  const key = p ? `${p.id}:${p.name}` : 'free';
  if (spec.label === key) return;
  spec.label = key;
  const box = $('spectate-target');
  if (p) box.replaceChildren(el('span', { class: 'swatch', style: { background: colorHex(p.color) } }), p.name);
  else box.replaceChildren('자유 시점');
}

/** 이번 프레임 관전 카메라 위치: 따라가는 사람이 있으면 그 사람, 아니면 입력으로 움직이는 자유 시점 */
function specCamera(dt) {
  const ts = world.map.tileSize;
  if (spec.x === null) { spec.x = world.draw.x; spec.y = world.draw.y; }
  const v = hud.isOverlayOpen('menu-overlay') ? { dx: 0, dy: 0 } : input.vector();
  const len = Math.hypot(v.dx, v.dy);
  if (len > 0.01 && spec.follow) spec.follow = null; // 움직이면 자유 시점으로
  if (spec.follow) {
    const e = world.others.get(spec.follow);
    if (e && !e.ghost) { spec.x = e.x; spec.y = e.y; } else spec.follow = null; // 죽거나 삼켜지면 그 자리에서 자유 시점
  } else if (len > 0.01) {
    const k = (SPEC_FREE_TILES * ts * dt) / Math.max(1, len);
    spec.x = Math.max(0, Math.min(world.map.width * ts, spec.x + v.dx * k));
    spec.y = Math.max(0, Math.min(world.map.height * ts, spec.y + v.dy * k));
  }
  renderSpecBar();
  return spec;
}

function frame(t) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 0;
  lastT = t;
  const now = performance.now();
  const { state } = ctx;
  const moveSpeed = state.settings?.moveSpeed ?? 1;
  const playing = state.phase === PHASE.PLAYING;

  // 서버 스냅샷 반영 (프레임 시작에 모아서)
  for (const s of pendingSnaps) applySnapshot(world, s, now, moveSpeed);
  pendingSnaps.length = 0;
  state.selfUses = world.uses; // 회의 화면의 능력 버튼이 남은 횟수를 본다
  // 내 벤트 출입·이동 소리
  if (world.vent !== lastVent) {
    if (state.phase === PHASE.PLAYING && canAct()) {
      sfx(!lastVent ? 'ventIn' : world.vent ? 'ventMove' : 'ventOut');
      selfVentAnim = !lastVent ? { kind: 'enter', at: now } : !world.vent ? { kind: 'exit', at: now } : null;
      if (!world.vent) lastExitVent = lastVent;
    }
    lastVent = world.vent;
    lastVentChange = now;
  }


  // 입력 → 전송 + 예측
  const mapOpen = hud.isOverlayOpen('map-overlay');
  predict(world, input.vector(), dt, now, {
    send: (m) => ctx.sendQuiet(C2S.INPUT, m),
    moveSpeed,
    active: playing && !state.spectating && ctx.net.isOpen() && !world.vent && !world.eatenBy && !world.transit && !hud.isOverlayOpen('menu-overlay') && !uiBusy(), // 지도가 열려 있어도 이동 가능, 미션·벤트 중·연결 끊김엔 정지
  });
  sampleOthers(world, now, dt);
  if (!world.ready) { drawWaiting(); return; }

  const spectating = !!state.spectating;
  const camPos = spectating ? specCamera(dt) : world.draw;
  const selfX = camPos.x, selfY = camPos.y;
  const ts = world.map.tileSize;
  updateCamera(cam, selfX, selfY, world.map.width * ts, world.map.height * ts, dt);

  const dpr = canvasDpr();
  const low = getPref('lowSpec');
  const fx = effects(); // 저사양·reduced-motion이면 흔들림·파티클·큰 섬광 끔 (audio.js)
  // 화면 흔들림(킬 연출): 카메라만 잠깐 흔든다
  let shx = 0, shy = 0;
  if (now < shake.until && fx.shake) { const k = (shake.until - now) / 260; shx = (Math.random() - 0.5) * shake.mag * k; shy = (Math.random() - 0.5) * shake.mag * k; }
  // 질식(사막): 산소가 떨어진 3초 동안 화면이 웅웅 흔들리며 좁아진다
  const sufK = playing && world.alive && world.suffocateAt != null ? Math.min(1, (now - world.suffocateAt) / AIR.SUFFOCATE_MS) : null;
  const sway = suffocationSway(sufK, now / 1000, reducedMotion());
  shx += sway.dx; shy += sway.dy;
  // 협곡 지진(케이블을 멈추는 위기): 낮고 느린 흔들림이 몇 초마다 한 번씩 커졌다 잦아든다(깜빡임 없음, 움직임 줄이기면 없음)
  if (playing && fx.shake && SABOTAGE.CRISES[world.sabotage?.kind]?.stopsCables) {
    const q = now / 1000, surge = Math.max(0, Math.sin(q * 0.9)) ** 3;
    shx += (Math.sin(q * 23) * 1.2 + Math.sin(q * 37) * 0.8) * (0.4 + surge * 2.2);
    shy += Math.sin(q * 29) * 0.9 * (0.4 + surge * 2.2);
  }
  cam.x += shx; cam.y += shy;
  cam.scale *= sway.zoom;
  g.setTransform(1, 0, 0, 1, 0, 0);
  applyCamera(g, cam, dpr);
  mapRenderer.draw(g, cam, dpr);

  const C = colors();
  const time = now / 1000;
  const ghostView = !world.alive;
  { // 크리스마스: 바닥에 드문드문 눈(그림만)
    const hw = cam.viewW / cam.scale / 2 + ts, hh = cam.viewH / cam.scale / 2 + ts;
    drawXmasFloor(g, world.map, ts, C, { x0: cam.x - hw, y0: cam.y - hh, x1: cam.x + hw, y1: cam.y + hh });
  }

  // 문(닫힌 문은 철판) · 사보타주 수리 지점
  drawDoors(g, world.map, world.doorsClosed, ts, C, now);
  for (const f of fixPoints) drawFixPoint(g, f, ts, playing && world.sabotage?.kind === f.kind, time, C);
  // 위기 중엔 긴급 버튼에 유리 상자가 씌워진다(누를 수 없음)
  if (playing && (world.sabotage || world.emergencyLeft === 0)) drawEmergencyGlass(g, world.map, ts, C);

  // 미션 스테이션 (상태는 내 목록 기준. 화면 근처만)
  const vw = cam.viewW / cam.scale / 2 + ts * 2, vh = cam.viewH / cam.scale / 2 + ts * 2;
  // 맵별 움직이는 요소(분수 물결·팬·연기·모래 바람 …) — 안개가 나중에 덮는다
  drawMapFx(g, world.map, { x0: cam.x - vw, y0: cam.y - vh, x1: cam.x + vw, y1: cam.y + vh }, ts, time, C, { lite: !fx.particles, still: reducedMotion() });
  drawXmasSpawn(g, world.map, ts, time, C, reducedMotion()); // 크리스마스: 허브 벽 옆 트리·방 곳곳 선물(그림만)
  for (const st of stationById.values()) {
    if (Math.abs(st.x * ts - cam.x) > vw || Math.abs(st.y * ts - cam.y) > vh) continue;
    drawStation(g, st, ts, stationStatus.get(st.stationId) ?? 'idle', time, C);
  }
  // 에어록(사막): 작업 지점 + 누가 지나갈 때 해치가 열렸다 닫힘(먼저 들어가는 쪽 → 반 박자 뒤 나오는 쪽)
  if (world.map.airlocks?.length) {
    drawAirlockPoints(g, world.map, ts, time, C, playing && canAct() && !world.vent && !world.transit ? (world.outdoor ? 'in' : 'out') : null, { x: selfX, y: selfY });
    world.hatchFx = world.hatchFx.filter((f) => now - f.at < 2000);
    for (const f of world.hatchFx) {
      if (f.fresh) { f.fresh = false; if (now - f.at < 400) sfx('hatch'); }
      for (const hp of world.map.props) {
        if (hp.airlockId !== f.id) continue;
        const first = (hp.kind === 'hatch') === (f.side === 'out');
        drawHatchOpen(g, hp, ts, hatchOpenAt(now - f.at - (first ? 0 : 650), 1150), C);
      }
    }
  }

  // 벤트 (맵 오브젝트 — 누구에게나 보인다. 쓸 수 있는지는 직업)
  world.ventFx = world.ventFx.filter((f) => now - f.at < VENT_ANIM_MS);
  const selfT = selfVentAnim ? (now - selfVentAnim.at) / VENT_ANIM_MS : 2;
  if (selfT > 1) selfVentAnim = null;
  for (const v of ventById.values()) {
    if (Math.abs(v.x * ts - cam.x) > vw || Math.abs(v.y * ts - cam.y) > vh) continue;
    let open = ventAnimFor(world.ventFx, v.x * ts, v.y * ts, now);
    if (selfVentAnim && v.id === (world.vent ?? lastExitVent)) open = Math.max(open, lidOpen(selfT));
    drawVentLid(g, v.x * ts, v.y * ts, ts, C, open);
  }
  // 남의 벤트 출입: 소리 + 들어가는 사람은 (스냅샷에서 빠졌으니) 연출 데이터로 웅크리며 사라지는 모습을 그린다
  for (const f of world.ventFx) {
    if (f.fresh) { f.fresh = false; if (now - f.at < 250 && now - lastVentChange > 700) sfx('vent'); }
    if (f.kind === 'enter' && f.id !== state.you && f.color) {
      const t = (now - f.at) / VENT_ANIM_MS;
      const c = crouch('enter', t);
      g.globalAlpha = c.alpha;
      drawPlayer(g, f.x, f.y, f.color, f.facing ?? 1, false, 0, null, { pose: 'alive', time, squash: c.squash, sink: c.sink });
      g.globalAlpha = 1;
    }
  }

  // 시체 (서버가 보이는 것만 보냄. 유령에게는 전부)
  for (const b of world.bodies) {
    if (b.burnt) { drawBurntBody(g, b.x, b.y, b.id, time, reducedMotion()); continue; }
    drawBody(g, b.x, b.y, b.color, b.id);
    if (b.infected) drawBodyInfectMark(g, b.x, b.y, time); // 감염 표식 (서버가 감염시킨 팀에게만 보낸다)
  }

  // 모래 더미(사막 질식 자리 — 장식, 신고 대상 아님). 처음 보이는 순간 막 쌓이는 중이면 소리
  if (world.sandPiles.size) {
    for (const [id, sp] of world.sandPiles) if (!sp.sounded) { sp.sounded = true; if (now - sp.at < 600 && id) sfx('sandPour'); }
    drawSandPiles(g, world.sandPiles, now, C, { still: reducedMotion(), cull: (x, y) => Math.abs(x - cam.x) < vw && Math.abs(y - cam.y) < vh });
  }

  // 사원: 굴러오는 돌(쉬는 돌은 돌문 안) — 소리는 거리로 줄이고, 가까이 굴러오면 화면이 흔들린다
  if (world.map.boulders?.length) {
    drawBoulders(g, world, now, C, { still: reducedMotion(), cull: (x, y) => Math.abs(x - cam.x) < vw + ts * 2 && Math.abs(y - cam.y) < vh + ts * 2 });
    const bs = boulderAudio(world, now, { x: selfX, y: selfY });
    if (bs > 0 && now > shake.until - 80) shake = { until: now + 160, mag: bs };
  }

  // 협곡 케이블카: 승강장 + 케이블(사람보다 먼저)
  if (world.map.cables?.length) drawCables(g, world.map, ts, C, { x0: cam.x - vw, y0: cam.y - vh, x1: cam.x + vw, y1: cam.y + vh });

  // 능력 대상 링 (발밑)
  updateAbilities(now);
  for (const t of abilityTargets.values()) if (t && !t.self && !t.noRing) drawTargetRing(g, t.x, t.y, time);
  bombTarget = updateBombPass(now);
  if (bombTarget) drawTargetRing(g, bombTarget.x, bombTarget.y, time);

  // 다른 플레이어(서버가 시야 안만 보냄. 유령 항목은 유령 시점에만 온다) → 나
  const drawnPeople = []; // 트리를 안개 위에 얹을 때 사람 자리는 비운다
  for (const [id, e] of world.others) {
    const p = nameOf(id);
    if (p) drawnPeople.push(e);
    if (p && e.inVent) g.globalAlpha = 0.35; // 유령 시점: 벤트 안 플레이어는 흐리게
    const ex = !e.ghost && !e.inVent ? world.ventFx.find((f) => f.kind === 'exit' && f.id === id) : null; // 벤트에서 튀어나오는 중
    const cr = ex ? crouch('exit', (now - ex.at) / VENT_ANIM_MS) : null;
    const gon = e.cable && !e.ghost ? nearestCable(e.x) : null; // 곤돌라에 탄 사람
    if (gon) drawGondolaBack(g, world.map, gon, e.x, e.y, ts, C, time, reducedMotion());
    if (p && id === world.whistleTo && !e.ghost && !gon) drawWhistleMark(g, e.x, e.y, time, C, reducedMotion()); // 휘슬 건 사람 발밑(나만 보임)
    if (p) drawPlayer(g, e.x, e.y, p.color, e.facing, gon ? false : e.moving, e.walk, p.name, { pose: e.ghost ? 'ghost' : 'alive', time, nameColor: nameColor(p, C), squash: cr?.squash, sink: cr?.sink });
    if (gon) drawGondolaFront(g, world.map, gon, e.x, e.y, ts, C, time, reducedMotion());
    g.globalAlpha = 1;
    if (p && e.mark && !e.ghost) drawMark(g, e.x, e.y, C); // 군기 표식 (서버가 붙인 사람·유령에게만 보낸다)
    if (p && e.infected && !e.ghost) drawInfectAura(g, e.x, e.y, time, id.length, fx.particles); // 역병 발병자
    if (p && e.busy) drawBusyIcon(g, e.x, e.y, C);
    if (p && e.bomb && !e.ghost) drawBombTag(g, e.x, e.y, time, reducedMotion()); // 폭탄을 든 사람 (심은 사람·유령에게만 온다)
  }

  // 내 능력 연출(본인만) — 대상의 지금 위치를 따라간다
  if (abilityFx.length) {
    const still = reducedMotion();
    abilityFx = abilityFx.filter((f) => now - f.at < ABILITY_FX_MS[f.kind]);
    for (const f of abilityFx) {
      let pos = null;
      if (f.targetId) pos = world.others.get(f.targetId) ?? null;
      else if (f.bodyId) pos = world.bodies.find((b) => b.id === f.bodyId) ?? null;
      else pos = { x: selfX, y: selfY };
      if (pos) drawAbilityFx(g, { kind: f.kind, color: C[f.colorKey] || C.accent }, pos.x, pos.y, (now - f.at) / ABILITY_FX_MS[f.kind], still);
    }
  }

  // 킬 튀김 연출 (플레이어 위, 시야 마스크 아래)
  world.splats = world.splats.filter((sp) => now - sp.at < SPLAT_MS);
  for (const sp of world.splats) {
    if (!sp.sounded) { sp.sounded = true; if (now - sp.at < 200) { sfx('kill'); shake = { until: now + 260, mag: 10 }; } }
    drawSplat(g, sp, now, fx.particles);
  }

  // 총격: 소리는 거리에 따라(가까우면 크게 + 화면 흔들림), 섬광·탄도는 보이는 경우(서버가 좌표를 보냈을 때)만
  world.shots = world.shots.filter((s) => now - s.at < SHOT_MS);
  for (const s of world.shots) {
    if (s.fresh) {
      s.fresh = false;
      if (now - s.at < 400) {
        const near = Math.max(0, 1 - s.d / SHOT.HEAR_TILES);
        sfx('gunshot', { volume: 0.06 + near ** 1.6 * 0.94 });
        if (s.d < 10) shake = { until: now + 200, mag: 4 + (10 - s.d) * 0.8 };
      }
    }
    drawShot(g, s, now, fx.bigFlash);
  }

  // 폭발(폭탄마): 소리는 거리에 따라, 연출은 보이는 경우만
  world.booms = world.booms.filter((f) => now - f.at < BOOM_MS);
  for (const f of world.booms) {
    if (f.fresh) {
      f.fresh = false;
      if (now - f.at < 500) {
        const near = Math.max(0, 1 - f.d / BOMB.HEAR_TILES);
        sfx('bombBoom', { volume: 0.08 + near ** 1.5 * 0.92 });
        if (f.d < 12) shake = { until: now + 380, mag: 5 + (12 - f.d) * 1.1 };
      }
    }
    drawBoom(g, f, now, { particles: fx.particles, bigFlash: fx.bigFlash });
  }

  // 시야 마스크 + 비네팅 (화면 좌표). 유령은 마스크 없이 옅은 어두운 틴트만
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (ghostView) {
    g.globalAlpha = GHOST_TINT_ALPHA;
    g.fillStyle = C.void;
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.globalAlpha = 1;
  } else {
    const visionKey = state.role?.visionSetting ?? 'visionCrew';
    const baseTiles = world.visionTiles ?? state.settings?.[visionKey] ?? 8; // 배 속이면 삼킨 사람의 시야
    // 정전: 시야가 쭉 좁아졌다가(약 1.2초) 발전기를 켜면 다시 넓어진다. 움직임 줄이기면 바로
    let targetTiles = world.blackout < 1 ? Math.max(SABOTAGE.BLACKOUT_MIN_TILES, baseTiles * world.blackout) : baseTiles;
    if (sufK != null) targetTiles = Math.max(1.5, targetTiles * (1 - 0.6 * sufK)); // 질식: 점점 좁아짐
    const vNow = performance.now(), frameDt = Math.min(0.1, (vNow - visionAt) / 1000);
    visionAt = vNow;
    if (visionTiles === null || reducedMotion()) visionTiles = targetTiles;
    else visionTiles += (targetTiles - visionTiles) * (1 - Math.exp(-frameDt / (targetTiles < visionTiles ? 0.32 : 0.45)));
    if (Math.abs(visionTiles - targetTiles) < 0.01) visionTiles = targetTiles;
    const radius = visionTiles * ts;
    fog.draw(g, world.map.grid, cam, selfX, selfY, radius, { rayCount: low ? RAYS_LOW : RAYS_NORMAL, dpr });
  }
  { // 크리스마스 트리는 장식이라 시야와 상관없이 늘 보인다(안개 위, 사람 자리는 비움)
    applyCamera(g, cam, dpr);
    drawXmasTreeOver(g, world.map, ts, time, C, reducedMotion(), drawnPeople, { x0: cam.x - vw, y0: cam.y - vh, x1: cam.x + vw, y1: cam.y + vh });
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (!low) vignette.draw(g, canvas.width, canvas.height);
  drawCrisisAir(g, canvas.width, canvas.height, now, low, C); // 포자 폭발·모래폭풍: 화면에 떠도는 알갱이
  if (sufK != null) drawSuffocation(g, canvas.width, canvas.height, sufK, now / 1000, C, reducedMotion());

  // 나는 항상 또렷하게 (마스크 위)
  applyCamera(g, cam, dpr);
  const me = nameOf(state.you);
  const selfCr = selfVentAnim && !ghostView ? crouch(selfVentAnim.kind, selfT) : null;
  if (world.vent) g.globalAlpha = selfCr ? Math.max(0.4, selfCr.alpha) : 0.4; // 벤트 안: 나만 흐리게 보인다(다른 사람에겐 안 보임)
  // 배 속이면 나는 그리지 않는다(삼킨 사람 자리에 겹쳐 있다)
  const tr = world.transit ? now - world.transit.at : null; // 에어록 통과: 해치 안에 들어간 순간은 그리지 않는다, 걷는 모션은 그대로
  const onCable = world.transit?.kind === 'cable';
  const inHatch = !onCable && tr != null && Math.abs(tr - AIR.TRANSIT_SWAP_MS) < AIR.TRANSIT_SWAP_MS * 0.22;
  const riding = onCable && tr >= CABLE.BOARD_MS; // 곤돌라에 올라탄 뒤(그 전엔 승강장으로 걸어감)
  if (tr != null && !riding) world.walk += dt;
  if (riding) drawGondolaBack(g, world.map, world.transit.cableId, selfX, selfY, ts, C, time, reducedMotion());
  if (!spectating && !world.eatenBy && !inHatch) drawPlayer(g, selfX, selfY, me?.color ?? 'silver', world.facing, !riding && (world.moving || tr != null), world.walk, me?.name, { pose: ghostView ? 'ghost' : 'alive', time, nameColor: nameColor(me, C), squash: selfCr?.squash, sink: selfCr?.sink });
  if (riding) drawGondolaFront(g, world.map, world.transit.cableId, selfX, selfY, ts, C, time, reducedMotion());
  if (world.infected && !ghostView) drawInfectAura(g, selfX, selfY, time, 0, fx.particles);
  if (world.bomb && !ghostView && !world.eatenBy) drawBombTag(g, selfX, selfY, time, reducedMotion()); // 내가 든 폭탄
  g.globalAlpha = 1;
  const ventK = ventTimeLeft(world, now);
  if (ventK !== null) drawVentTimer(g, selfX, selfY + ts * 0.62, ts, ventK, C); // 벤트 바로 아래 — 이름표·E 안내와 겹치지 않게
  if (world.infected !== lastInfected) {
    lastInfected = world.infected;
    if (world.infected) { ctx.toast('역병에 감염됐어요. 다음 회의가 열리면 쓰러집니다'); sfx('plague'); }
  }
  if (!ghostView && !world.eatenBy && playing) drawPointers(g, selfX, selfY, world.pointers, C, time, reducedMotion()); // 월드 좌표(카메라 변환 그대로) — 내 캐릭터 바로 옆
  g.setTransform(1, 0, 0, 1, 0, 0);
  drawTransitShade(g, canvas.width, canvas.height, onCable ? null : world.transit, now, C); // 해치를 지나는 순간 어두워졌다 밝아짐(에어록만)
  cam.x -= shx; cam.y -= shy;
  cam.scale /= sway.zoom;
  updateAirlockSounds(now, sufK);

  // HUD
  const room = roomAt(world.map, selfX, selfY);
  hud.setRoomLabel(world.transit?.kind === 'cable' ? '케이블카' : room ? room.name : world.outdoor ? '바깥 모래밭' : world.map.look === 'greenhouse' ? '흙길' : world.map.look === 'canyon' ? '통로' : world.map.look === 'temple' ? '회랑' : '복도');
  // 배 속 / 삼키기 / 게임 중 채팅
  if ((world.eatenBy ?? null) !== lastEaten) {
    if (world.eatenBy && !lastEaten) {
      sfx('gulp');
      showCenter('아옵에게 삼켜졌어요', '회의가 열리면 소화돼요. 아옵이 쓰러지면 빠져나올 수 있어요', { ms: 4600 });
    } else if (!world.eatenBy && lastEaten && world.alive) { sfx('ventOut'); showCenter('빠져나왔어요!', ''); }
    lastEaten = world.eatenBy ?? null;
  }
  if ((world.belly ?? 0) > lastBelly) sfx('gulp');
  lastBelly = world.belly ?? 0;
  sideChat.update({ phase: state.phase, alive: world.alive, eaten: !!world.eatenBy, belly: world.belly ?? 0 });
  const prevKind = nearTarget?.kind ?? null;
  nearTarget = spectating ? null : findNearTarget();
  if (nearTarget && nearTarget.kind !== prevKind && nearTarget.kind !== 'ventExit') sfx('prompt'); // 상호작용 가능 알림
  // 발소리 (살아 있고 걸을 때만, 유령은 소리 없음)
  // 다른 사람의 움직임으로는 절대 울리지 않는다(내 예측 이동 world.moving만). 방은 바닥, 복도는 철망
  if (playing && canAct() && !world.vent && world.moving && now - lastFoot > 290) { lastFoot = now; sfx(room ? 'foot' : 'footMetal'); }
  setAmbience({ active: playing && !meeting.isOpen() && !spectating, roomId: world.eatenBy ? null : world.outdoor ? 'outside' : room?.id ?? null }); // 방마다 옅은 배경 잡음
  hud.setPrompt(cam, nearTarget);
  nearBody = findNearBody();
  const rep = $('act-report');
  show(rep, canAct());
  rep.disabled = !nearBody;
  rep.classList.toggle('is-ready', !!nearBody);
  updateVentArrows();
  updateEmergencyHud(now);
  updateCrisisHud(world, now, world.map, playing);
  updateAirHud(now, playing);
  updateBombHud(now, playing);
  if (sabotageMapOpen && mapOpen) renderSabotageLayer(world, world.map, fullMap, now, ctx.send);
  // 유령만: 미니맵/전체 지도에 모든 플레이어 점
  const dots = ghostView && playing ? [...world.others].map(([id, e]) => ({ x: e.x, y: e.y, color: nameOf(id)?.color, ghost: e.ghost })) : null;
  const markers = playing ? missionMarkers() : null; // 회의 중 지도는 지도만(10.24)
  const extras = !playing ? {} : {
    doors: [...world.doorsClosed].map((id) => world.map.doors.find((d) => d.id === id)?.tiles ?? []),
    alarms: playing && world.sabotage ? fixPoints.filter((f) => f.kind === world.sabotage.kind) : [],
    boulders: playing && world.rolling?.size ? boulderPositions(world, now) : null,
  };
  if (getPref('minimap')) minimap.draw(selfX, selfY, now, dpr, dots, markers, extras);
  if (mapOpen) fullMap.draw(selfX, selfY, now, dpr, dots, markers, extras);
  updateProgressBar();
  if (ghostView !== lastGhostView) { lastGhostView = ghostView; renderMissionList(); }
  updatePhaseHud();

  fps.frames += 1; fps.acc += dt;
  if (fps.acc >= 1) {
    fps.value = Math.round(fps.frames / fps.acc); fps.frames = 0; fps.acc = 0;
    const rtt = ctx.net.rtt;
    $('fps-line').textContent = `현재 ${fps.value} fps · 핑 ${rtt === null ? '-' : `${rtt}ms`} · 청크 캐시 ${mapRenderer.cachedChunks}`;
  }
}

function drawWaiting() {
  const C = getComputedStyle(document.documentElement);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = C.getPropertyValue('--void');
  g.fillRect(0, 0, canvas.width, canvas.height);
}

/* ───── 긴급 버튼 공용 쿨타임 · 페이즈 표시 ───── */

function updateEmergencyHud(now) {
  const box = $('hud-emergency');
  const on = ctx.state.phase === PHASE.PLAYING && canAct();
  show(box, on);
  if (!on) { if (emPanel?.isOpen()) emPanel.close(true); return; }
  const left = Math.max(0, world.emergencyMs - (now - world.emergencyAt));
  const spent = world.emergencyLeft === 0; // 내 긴급 회의 횟수를 다 씀
  const locked = !!world.sabotage || spent; // 위기(정전·산소) 중이거나 횟수를 다 쓰면 잠김 — "가능"을 띄우지 않는다
  const uses = world.emergencyLeft > 0 ? ` · ${world.emergencyLeft}회` : '';
  const txt = spent ? '긴급 회의 다 씀' : locked ? '긴급 회의 잠김' : left > 0 ? `긴급 회의 ${Math.ceil(left / 1000)}초${uses}` : `긴급 회의 가능${uses}`;
  if (box.dataset.txt !== txt) {
    box.dataset.txt = txt;
    box.innerHTML = iconSvg('alarm');
    box.append(el('span', { class: 'num' }, txt));
    box.classList.toggle('is-ready', !locked && left <= 0);
    box.classList.toggle('is-locked', locked);
  }
  // 긴급 버튼 앞 안내에 남은 시간
  if (nearTarget?.kind === 'emergency') {
    const label = locked ? '긴급 회의 · 사보타주 중' : left > 0 ? `긴급 회의 · ${Math.ceil(left / 1000)}초 뒤` : '긴급 회의';
    if ($('prompt-text').textContent !== label) $('prompt-text').textContent = label;
  }
}

function updatePhaseHud() {
  show($('hud-phase'), false); // 회의 표시는 회의 화면(meeting.js)이 한다
}

/** 결과 표의 작은 직업 아이콘 (SVG는 코드 고정 문자열) */
function roleIconEl(iconId) {
  const s = el('span', { class: 'go-role-icon' });
  s.innerHTML = iconSvg(iconId);
  return s;
}

function renderPhaseOverlay() {
  const { phase, gameOver, you } = ctx.state;
  const ov = $('phase-overlay');
  const over = phase === PHASE.GAME_OVER;
  show(ov, over);
  show($('btn-back-2'), over);
  const practice = !!ctx.state.room?.practice;
  $('btn-back-2').textContent = practice ? '다시 체험' : '대기실로 돌아가기';
  const spectating = !!ctx.state.spectating;
  show($('btn-victory-lobby'), over && (practice || spectating)); // 체험 끝·관전 → 첫 화면(로비)
  $('btn-back').textContent = spectating ? '관전 끝내기' : practice ? '체험 끝내기' : '대기실로 돌아가기';
  if (!over) { show($('gameover-detail'), false); ctx.state.accountResult = null; }
  renderVictory(ctx, over);
  if (!over) return;
  const table = $('gameover-table');
  show(table, !!gameOver);
  show($('btn-gameover-detail'), !!gameOver);
  const w = gameOver?.winner;
  const winnerIds = gameOver?.winnerIds ?? null; // 중립·연인 승리
  $('gameover-band').className = `gameover-band${w ? ` is-${w}` : ''}`;
  const isWinner = (p) => (winnerIds ? winnerIds.includes(p.id) : p.role?.team === w);
  const rows = (gameOver?.players ?? []).map((p) => el('tr', { class: `${p.alive ? '' : 'is-dead'} ${p.id === you ? 'is-you' : ''} ${isWinner(p) ? 'is-winner' : ''}` },
    el('td', {}, el('span', { class: 'swatch', style: { background: colorHex(p.color) } }), p.name),
    el('td', {}, el('b', { class: 'go-role', style: { color: hud.teamColor(p.role?.team) } }, p.role?.iconId ? roleIconEl(p.role.iconId) : null, p.role?.name ?? '-')),
    el('td', {}, p.alive ? '생존' : '사망'),
    el('td', { class: 'num' }, String(p.stats?.kills ?? 0)),
    el('td', { class: 'num' }, String(p.stats?.missionsDone ?? 0))));
  table.querySelector('tbody').replaceChildren(...rows);
}

/** 로그인한 사람: 이번 판 경험치·도전과제 (서버가 GAME_OVER 직후 본인에게만) */
export function onAccountResult() {
  if (running) renderVictory(ctx, ctx.state.phase === PHASE.GAME_OVER);
}

/* ───── 표식 ───── */

/** 군기 표식: 머리 위 주황 호루라기 배지 (서버가 붙인 사람·유령에게만 보낸다) */
/** 휘슬 건 사람 발밑: 파란 원판 + 테두리, 1초에 한 번 천천히 숨쉼(reduced-motion이면 고정) */
function drawWhistleMark(g, x, y, time, C, still) {
  const k = still ? 0.5 : 0.5 + 0.5 * Math.sin(time * Math.PI * 2 * 0.8);
  const rx = 19 + k * 3, ry = 7.5 + k * 1.2, cy = y + 12;
  g.save();
  g.globalAlpha = 0.28 + k * 0.12;
  g.fillStyle = C.whistleMark;
  g.beginPath(); g.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 0.9;
  g.strokeStyle = C.whistleMark; g.lineWidth = 2;
  g.beginPath(); g.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2); g.stroke();
  g.restore();
}

function drawMark(g, x, y, C) {
  markPath ??= new Path2D('M3 10h11a4.5 4.5 0 1 1-4.5 4.5M3 10v4.5h6.5M14 10V6.5');
  const cx = x + 14, cy = y - 40, r = 8;
  g.fillStyle = C.bg1; g.strokeStyle = C.mark; g.lineWidth = 1.5;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.save();
  g.translate(cx - 6, cy - 6); g.scale(0.5, 0.5);
  g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke(markPath);
  g.restore();
}

/** 연결이 끊김: 입력을 멈추고 미션 창을 닫는다(서버도 세션을 취소한다). 화면은 그대로 두고 재접속을 기다린다 */
/** 서버가 긴급 회의를 거부함 → 판의 버튼을 다시 누를 수 있게 */
export function onEmergencyDenied() { emPanel?.denied(); }

export function onConnectionLost() {
  input?.reset();
  if (modal?.isOpen()) modal.close();
  emPanel?.close(true);
}

/** 재접속 복구 직전: 예측 기록과 입력 번호를 처음부터 (서버도 seq를 초기화했다) */
export function onResumed() {
  if (!world) return;
  resetPrediction(world);
  world.seq = 0;
}

export function onMeetingStart() {
  input?.reset();
  modal?.close();
  emPanel?.close(true);
  show($('vent-arrows'), false);
  ventArrowKey = '';
}

/** 본인 사망: 잠깐 어두워짐 → 문구 → 1.5초 안에 사라짐 */
export function onDied(_c, cause) {
  if (cause === 'eject') return; // 추방은 회의 화면이 연출한다
  if (cause === 'suffocate') showCenter('산소가 바닥났어요', '', { ms: 2600 });
  if (cause === 'boulder') { showCenter('돌에 깔렸어요', '', { ms: 2600 }); sfx('crushed'); }
  if (cause === 'bomb') showCenter('폭탄이 터졌어요', '', { ms: 2600 });
  sfx('death');
  const fx = $('death-fx');
  show(fx, false);
  void fx.offsetWidth; // 애니메이션 재시작
  show(fx, true);
  clearTimeout(onDied.timer);
  onDied.timer = setTimeout(() => show(fx, false), 1500);
}

/* ───── 화면 생명주기 ───── */

export function init(c) {
  ctx = c;
  canvas = $('game-canvas');
  g = canvas.getContext('2d', { alpha: false });
  new ResizeObserver(resize).observe(canvas);
  onLayoutChange(() => { resize(); hud.setTouchMode(isTouch()); });
  c.toggleMap = toggleMap; // 회의 화면의 [지도] 버튼
  hud.initHud({
    onMapToggle: toggleMap,
    onLowSpec: () => { resize(); mapRenderer?.clear(); },
    // 체험 모드: 메뉴 = 끝내고 첫 화면, 결과 화면 = 같은 자리에서 다시 체험(서버가 새 판을 연다)
    onBack: (from) => ctx.send(ctx.state.spectating || (ctx.state.room?.practice && from === 'menu') ? C2S.LEAVE_ROOM : C2S.BACK_TO_LOBBY),
    onDebug: (action) => ctx.send(C2S.DEBUG, { action }),
  });
  input = createInput({
    zone: $('joystick-zone'), stick: $('joystick'), knob: document.querySelector('.joystick-knob'),
    onUse: useAction, onMap: toggleMap, onKey, onTouchDetected: () => hud.setTouchMode(true),
  });
  $('act-use').addEventListener('click', useAction);
  $('btn-victory-lobby').addEventListener('click', () => ctx.send(C2S.LEAVE_ROOM));
  $('btn-spec-prev').addEventListener('click', () => specCycle(-1));
  $('btn-spec-next').addEventListener('click', () => specCycle(1));
  $('btn-spec-leave').addEventListener('click', () => ctx.send(C2S.LEAVE_ROOM));
  modal = createMissionModal({
    onSubmit: (answer) => ctx.sendQuiet(C2S.MISSION_SUBMIT, { answer }),
    onCancel: () => ctx.sendQuiet(C2S.MISSION_CANCEL, {}),
  });
  emPanel = createEmergencyPanel({
    state: () => {
      const left = world ? Math.max(0, world.emergencyMs - (performance.now() - world.emergencyAt)) : 0;
      return { lockedBy: world?.emergencyLeft === 0 ? 'limit' : world?.sabotage ? 'sabotage' : left > 0 ? 'cooldown' : null, leftMs: left, usesLeft: world?.emergencyLeft ?? null };
    },
    onPress: () => ctx.sendQuiet(C2S.EMERGENCY, {}),
  });
  $('mission-list-toggle').addEventListener('click', () => { listCollapsed = !listCollapsed; renderMissionList(); });
  $('act-report').addEventListener('click', report);
  $('act-pass').addEventListener('click', passBomb);
  $('act-pass').insertAdjacentHTML('afterbegin', iconSvg('bombPass')); // 코드에 고정된 SVG
  $('btn-gameover-detail').addEventListener('click', () => show($('gameover-detail'), true));
  $('btn-gameover-detail-close').addEventListener('click', () => show($('gameover-detail'), false));
}

export async function enter() {
  running = true;
  spec.follow = null; spec.x = null; spec.y = null; spec.label = '';
  const watching = !!ctx.state.spectating;
  $('screen-game').classList.toggle('is-spectating', watching);
  show($('spectate-bar'), watching);
  airlockTipAt = 0;
  lastVent = null;
  lastInfected = false;
  hud.resetHud();
  cam = createCamera();
  pendingSnaps = [];
  input.setEnabled(true);
  let map;
  try {
    map = await loadMap(ctx.state.settings?.map ?? DEFAULT_MAP_ID);
  } catch {
    ctx.toast('맵을 불러오지 못했어요. 새로고침해 주세요');
    return;
  }
  if (!running) return;
  setMapLook(map.look);
  stationById = new Map((map.stations ?? []).map((st) => [st.stationId, st]));
  ventById = new Map((map.vents ?? []).map((v) => [v.id, { ...v, roomName: map.rooms.find((r) => r.id === v.roomId)?.name ?? '' }]));
  ventArrowKey = '';
  fixPoints = (map.objects ?? []).filter((o) => o.type === 'fix');
  examined.clear();
  selfVentAnim = null;
  setMapMode(false);
  setMapAlert(!!ctx.state.role?.canSabotage && ctx.state.phase === PHASE.PLAYING);
  rebuildStationStatus();
  lastGhostView = null;
  pendingStart = 0;
  if (!world || world.map !== map) {
    world = createWorld(map);
    mapRenderer = createMapRenderer(map);
    fog = createFog();
    vignette = createVignette();
    minimap = createMinimap($('minimap'), map);
    fullMap = createFullMap($('fullmap'), map);
  } else {
    resetPrediction(world);
    syncDoors(world, []); // 지난 판에 닫혀 있던 문
  }
  if (ctx.state.dev) { // 개발 모드 전용: 자동 측정 스크립트가 예측 상태·내 활성 스테이션을 읽는다
    window.__mafiaWorld = world;
    window.__activeStations = missionMarkers;
  }
  resize();
  renderMissionList();
  lastT = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

/** 위기 공기 연출(표시 전용, 모두가 아는 위기 정보만 씀): 온실 포자 폭발 = 떠다니는 포자 + 옅은 초록 막,
 *  사막 모래폭풍 = 바깥에 있을 때만 옆으로 날리는 모래 줄 + 모래빛 막. 움직임 줄이기면 멈춘 그림 */
function drawCrisisAir(g, w, h, now, low, C) {
  const kind = world.sabotage?.kind;
  const storm = kind === 'ds_storm' && world.outdoor && world.alive;
  const spores = kind === 'gh_spores';
  if (!storm && !spores) return;
  const t = reducedMotion() ? 0 : now / 1000;
  const n = low ? 24 : 70;
  g.save();
  if (spores) {
    g.fillStyle = withAlpha(C.mgPetal6, 0.06); g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const sx = ((i * 977) % 1000) / 1000, sy = ((i * 613) % 1000) / 1000, r = 1.5 + (i % 4) * 0.9;
      const x = (sx * w + Math.sin(t * 0.4 + i) * 30 + t * 12) % w, y = (sy * h - t * (10 + (i % 5) * 4) + h * 10) % h;
      g.fillStyle = withAlpha(i % 3 ? C.mgPetal6 : C.mgPetal4, 0.35 + (i % 3) * 0.12);
      g.beginPath(); g.arc(x, y, r * (w / 1366 + 0.5), 0, Math.PI * 2); g.fill();
    }
  } else {
    g.fillStyle = withAlpha(C.mgSand, 0.22); g.fillRect(0, 0, w, h);
    g.strokeStyle = withAlpha(C.mgSandLight, 0.45); g.lineWidth = Math.max(1, w / 900);
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const sy = ((i * 613) % 1000) / 1000, len = (30 + (i % 7) * 14) * (w / 1366);
      const x = (((i * 977) % 1000) / 1000 * w * 1.3 + t * (260 + (i % 4) * 60)) % (w * 1.3) - w * 0.15;
      const y = sy * h + Math.sin(t * 2 + i) * 6;
      g.moveTo(x, y); g.lineTo(x + len, y + len * 0.08);
    }
    g.stroke();
  }
  g.restore();
}

/** 산소통 게이지(사막 기지): 바깥(또는 해치 통과 중)일 때만. 20초 아래면 빨강 + 삑(10초 아래는 더 자주) */
let lastAirBeep = 0, airShown = false;
function updateAirHud(now, playing) {
  const air = world.air;
  const want = playing && world.alive && air != null;
  if (want !== airShown) { airShown = want; show($('hud-air'), want); }
  if (!want) return;
  const low = air < AIR.LOW_MS;
  $('air-bar-fill').style.width = `${Math.round((air / AIR.TANK_MS) * 100)}%`;
  $('air-sec').textContent = `${Math.ceil(air / 1000)}초`;
  $('hud-air').classList.toggle('is-low', low);
  if (low && world.outdoor && air > 0 && now - lastAirBeep > (air < 10_000 ? 1000 : 3000)) { lastAirBeep = now; sfx('airLow'); }
}

/** 에어록 통과 시작·끝, 질식 시작 소리와 안내(내 상태로만) */
let lastTransit = null, lastSuf = null, airlockTipAt = 0;
function updateAirlockSounds(now, sufK) {
  if (!airlockTipAt && world.map.airlocks?.length && world.alive && ctx.state.phase === PHASE.PLAYING) airlockTipAt = now + 1500;
  if (airlockTipAt > 0 && now >= airlockTipAt) {
    airlockTipAt = -1;
    if (!world.outdoor) showCenter('바깥은 산소 장비실로 나가요', '산소통을 끼우면 100초 동안 바깥에 있을 수 있어요', { ms: 4600 });
  }
  const tr = world.transit?.side ?? null;
  if (tr && !lastTransit) { pendingStart = 0; sfx(world.transit.kind === 'cable' ? 'gondola' : 'airlock', { side: tr }); }
  if (!tr && lastTransit === 'out' && world.outdoor && world.alive && world.map.airlocks?.length) showCenter('밖으로 나왔어요', `산소 ${Math.round(AIR.TANK_MS / 1000)}초 · 다 쓰기 전에 해치 앞에서 E로 들어오세요`, { ms: 3400 });
  lastTransit = tr;
  const suf = sufK != null;
  if (suf && !lastSuf) sfx('suffocate');
  lastSuf = suf;
}

export function leave() {
  running = false;
  $('screen-game').classList.remove('is-spectating');
  show($('spectate-bar'), false);
  setMapLook(null);
  setAmbience({ active: false, roomId: null });
  cancelAnimationFrame(raf);
  input?.setEnabled(false);
  for (const id of ['map-overlay', 'menu-overlay', 'phase-overlay', 'death-fx', 'vent-arrows', 'hud-sabotage', 'alarm-edge', 'center-msg']) show($(id), false);
  meeting.close(true);
  if (modal?.isOpen()) { modal.close(); ctx.sendQuiet(C2S.MISSION_CANCEL, {}); }
  emPanel?.close(true);
  abilityRoleKey = ''; abilityTargets.clear(); cooldownTotals.clear();
}

export function onSnapshot(_ctx, snap) {
  if (!running || !world) return;
  pendingSnaps.push(snap);
}

export function render(c) {
  const { state } = c;
  hud.setRoleBadge(state.role);
  const host = state.room?.hostId === state.you;
  const over = state.phase === PHASE.GAME_OVER;
  $('btn-back').disabled = !(host || over || state.spectating);
  $('back-hint').textContent = state.room?.practice || over || state.spectating ? '' : host ? '방 전체가 함께 복귀' : '방장만 가능';
  show($('debug-panel'), state.dev);
  // 회의가 끝나 PLAYING으로 돌아오면 서버가 스폰 위치로 옮긴다 → 예측 기록 초기화
  if (world && state.phaseInfo?.prev === PHASE.MEETING_RESULT && state.phase === PHASE.PLAYING) { world.history.length = 0; }
  if (state.phase !== PHASE.PLAYING) {
    input?.reset();
    emPanel?.close(true);
    modal?.close(); // 회의·종료: 서버가 세션을 닫는다(5단계 회의 시작 시 cancelAllMissionSessions)
  }
  if (running) renderMissionList();
  renderPhaseOverlay();
  meeting.sync(c);
}
