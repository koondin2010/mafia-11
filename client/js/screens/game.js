// 게임 화면 — PLAYING 기반: 맵 · 이동(예측/보정/보간) · 시야 마스크 · 미니맵/전체 지도 · HUD
// + 3단계: 능력 버튼(킬) · 대상 링 · 시체 · 유령 화면 · 사망 연출 · 결과 화면.
// 미션 지점·긴급 버튼·신고는 "아직 사용할 수 없어요" 안내만(4·5단계).
import { C2S, PHASE, PHASE_LABEL, WORLD, DEFAULT_MAP_ID, REPORT_RANGE_TILES } from '/shared/constants.js';
import { $, el, show } from '../dom.js';
import { canvasDpr, getPref } from '../prefs.js';
import { isTouch, onLayoutChange } from '../orientation.js';
import { loadMap, createWorld, predict, applySnapshot, sampleOthers, resetPrediction, roomAt, cooldownLeft } from '../world.js';
import { createCamera, fitCamera, updateCamera, applyCamera } from '../render/camera.js';
import { createMapRenderer } from '../render/mapRender.js';
import { drawPlayer, drawBody, drawTargetRing } from '../render/playerRender.js';
import { colors } from '../render/palette.js';
import { buildAbilityButtons, buttonAbilities, pickTarget, paintAbilityButton } from '../abilities.js';
import { createFog, createVignette } from '../render/fog.js';
import { createMinimap, createFullMap } from '../render/minimap.js';
import { createInput } from '../input.js';
import * as hud from '../hud.js';
import { colorHex } from '../render/character.js';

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
let abilityButtons = new Map(); // abilityId → button
let abilityRoleKey = ''; // 버튼을 만든 직업 (바뀌면 다시 만든다)
const abilityTargets = new Map(); // abilityId → 현재 대상 { id, x, y } | null
const cooldownTotals = new Map(); // abilityId → 이번 쿨타임의 전체 길이(ms, 게이지용)
let nearBody = null;
const GHOST_TINT_ALPHA = 0.25;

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
  if (!world?.ready || ctx.state.phase !== PHASE.PLAYING) return null;
  const ts = world.map.tileSize;
  const sx = world.self.x, sy = world.self.y;
  let best = null, bestD = Infinity;
  for (const o of world.map.objects) {
    const ox = o.x * ts, oy = o.y * ts;
    const range = (o.type === 'emergency' ? WORLD.INTERACT_EMERGENCY_TILES : WORLD.INTERACT_MISSION_TILES) * ts;
    const d = Math.hypot(ox - sx, oy - sy);
    if (d <= range && d < bestD) {
      bestD = d;
      // 안내문이 내 이름표와 겹치지 않도록 항상 내 머리 위보다 높게
      const baseY = o.type === 'emergency' ? oy - ts * 1.2 : oy;
      best = { x: ox, y: Math.min(baseY, sy - 20), label: o.type === 'emergency' ? '긴급 회의' : '미션', obj: o };
    }
  }
  return best;
}

function useAction() {
  if (ctx.state.phase !== PHASE.PLAYING) return;
  if (!nearTarget) return;
  // TODO(4단계): 미션 미니게임 열기 / TODO(5단계): 긴급 회의 소집
  ctx.toast('아직 사용할 수 없어요');
}

/** 능력 사용: 표시 중인 대상에게 useAbility. 판정은 서버. */
function useAbility(a) {
  if (ctx.state.phase !== PHASE.PLAYING || !world?.alive) return;
  if (cooldownLeft(world, a.id, performance.now()) > 0) return;
  const target = abilityTargets.get(a.id);
  if (!target) return;
  ctx.sendQuiet(C2S.USE_ABILITY, { id: a.id, targetId: target.id });
}

function report() {
  if (ctx.state.phase !== PHASE.PLAYING || !world?.alive || !nearBody) return;
  // TODO(5단계): C2S 신고 → 회의
  ctx.toast('아직 사용할 수 없어요');
}

function onKey(code) {
  if (ctx.state.phase !== PHASE.PLAYING) return false;
  if (code === 'KeyR') { report(); return true; }
  for (const a of buttonAbilities(ctx.state.role)) {
    if (a.key && code === `Key${a.key.toUpperCase()}`) { useAbility(a); return true; }
  }
  return false;
}

function isTeammate(id) {
  return ctx.state.teammates.some((t) => t.id === id);
}

/** 이름표 색: 내가 볼 수 있는 직업이 마피아 팀이면 --mafia (동료 / 유령에게 공개된 경우) */
function nameColor(p, C) {
  if (!p) return undefined;
  const team = p.role?.team ?? ctx.state.teammates.find((t) => t.id === p.id)?.role?.team;
  return team === 'mafia' ? C.mafia : undefined;
}

function updateAbilities(now) {
  const { state } = ctx;
  const key = `${state.role?.id ?? ''}`;
  if (key !== abilityRoleKey) {
    abilityRoleKey = key;
    abilityButtons = buildAbilityButtons($('ability-bar'), state.role, useAbility);
  }
  const alive = world.alive && state.phase === PHASE.PLAYING;
  show($('ability-bar'), world.alive);
  const others = [];
  for (const [id, e] of world.others) others.push({ id, x: e.x, y: e.y, ghost: e.ghost });
  for (const a of buttonAbilities(state.role)) {
    const b = abilityButtons.get(a.id);
    if (!b) continue;
    const left = cooldownLeft(world, a.id, now);
    if (left <= 0) cooldownTotals.delete(a.id);
    else if (left > (cooldownTotals.get(a.id) ?? 0)) cooldownTotals.set(a.id, left);
    const target = alive ? pickTarget(a, world.draw, others, { grid: world.map.grid, settings: state.settings, isTeammate }) : null;
    abilityTargets.set(a.id, target);
    paintAbilityButton(b, { leftMs: left, totalMs: cooldownTotals.get(a.id) ?? 0, hasTarget: !!target });
    b.disabled = !alive;
  }
}

function findNearBody() {
  if (!world.alive || ctx.state.phase !== PHASE.PLAYING) return null;
  const r = REPORT_RANGE_TILES * world.map.tileSize;
  let best = null, bestD = Infinity;
  for (const b of world.bodies) {
    const d = Math.hypot(b.x - world.self.x, b.y - world.self.y);
    if (d <= r && d < bestD) { best = b; bestD = d; }
  }
  return best;
}

function toggleMap() {
  const ov = $('map-overlay');
  show(ov, ov.classList.contains('hidden'));
  fullMap?.invalidate();
}

/* ───── 프레임 ───── */

function nameOf(id) {
  return ctx.state.room?.players.find((p) => p.id === id);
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

  // 입력 → 전송 + 예측
  const mapOpen = hud.isOverlayOpen('map-overlay');
  predict(world, input.vector(), dt, now, {
    send: (m) => ctx.sendQuiet(C2S.INPUT, m),
    moveSpeed,
    active: playing && !hud.isOverlayOpen('menu-overlay'), // 지도가 열려 있어도 이동 가능
  });
  sampleOthers(world, now, dt);
  if (!world.ready) { drawWaiting(); return; }

  const selfX = world.draw.x, selfY = world.draw.y;
  const ts = world.map.tileSize;
  updateCamera(cam, selfX, selfY, world.map.width * ts, world.map.height * ts, dt);

  const dpr = canvasDpr();
  const low = getPref('lowSpec');
  g.setTransform(1, 0, 0, 1, 0, 0);
  applyCamera(g, cam, dpr);
  mapRenderer.draw(g, cam, dpr);

  const C = colors();
  const time = now / 1000;
  const ghostView = !world.alive;

  // 시체 (서버가 보이는 것만 보냄. 유령에게는 전부)
  for (const b of world.bodies) drawBody(g, b.x, b.y, b.color);

  // 능력 대상 링 (발밑)
  updateAbilities(now);
  for (const t of abilityTargets.values()) if (t) drawTargetRing(g, t.x, t.y, time);

  // 다른 플레이어(서버가 시야 안만 보냄. 유령 항목은 유령 시점에만 온다) → 나
  for (const [id, e] of world.others) {
    const p = nameOf(id);
    if (p) drawPlayer(g, e.x, e.y, p.color, e.facing, e.moving, e.walk, p.name, { pose: e.ghost ? 'ghost' : 'alive', time, nameColor: nameColor(p, C) });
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
    const radius = (state.settings?.[visionKey] ?? 8) * ts;
    fog.draw(g, world.map.grid, cam, selfX, selfY, radius, { rayCount: low ? RAYS_LOW : RAYS_NORMAL, dpr });
  }
  if (!low) vignette.draw(g, canvas.width, canvas.height);

  // 나는 항상 또렷하게 (마스크 위)
  applyCamera(g, cam, dpr);
  const me = nameOf(state.you);
  drawPlayer(g, selfX, selfY, me?.color ?? 'silver', world.facing, world.moving, world.walk, me?.name, { pose: ghostView ? 'ghost' : 'alive', time, nameColor: nameColor(me, C) });
  g.setTransform(1, 0, 0, 1, 0, 0);

  // HUD
  const room = roomAt(world.map, selfX, selfY);
  hud.setRoomLabel(room ? room.name : '복도');
  nearTarget = findNearTarget();
  hud.setPrompt(cam, nearTarget);
  nearBody = findNearBody();
  const rep = $('act-report');
  show(rep, world.alive);
  rep.disabled = !nearBody;
  // 유령만: 미니맵/전체 지도에 모든 플레이어 점
  const dots = ghostView ? [...world.others].map(([id, e]) => ({ x: e.x, y: e.y, color: nameOf(id)?.color, ghost: e.ghost })) : null;
  if (getPref('minimap')) minimap.draw(selfX, selfY, now, dpr, dots);
  if (mapOpen) fullMap.draw(selfX, selfY, now, dpr, dots);
  const hint = ghostView ? '유령 시점 · 모든 플레이어 위치가 보입니다' : '내 위치만 표시됩니다';
  if ($('map-hint').textContent !== hint) $('map-hint').textContent = hint;
  updatePhaseHud();

  fps.frames += 1; fps.acc += dt;
  if (fps.acc >= 1) { fps.value = Math.round(fps.frames / fps.acc); fps.frames = 0; fps.acc = 0; $('fps-line').textContent = `현재 ${fps.value} fps · 청크 캐시 ${mapRenderer.cachedChunks}`; }
}

function drawWaiting() {
  const C = getComputedStyle(document.documentElement);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = C.getPropertyValue('--void');
  g.fillRect(0, 0, canvas.width, canvas.height);
}

/* ───── 페이즈 표시 (회의/종료 오버레이는 5단계에서 교체) ───── */

function secLeft(at) {
  return Math.max(0, Math.ceil((at - ctx.serverNow()) / 1000));
}

function updatePhaseHud() {
  const { phase, phaseInfo } = ctx.state;
  const chip = $('hud-phase');
  const inMeeting = phase === PHASE.MEETING_DISCUSS || phase === PHASE.MEETING_VOTE || phase === PHASE.MEETING_RESULT;
  show(chip, inMeeting);
  if (inMeeting) chip.textContent = `${PHASE_LABEL[phase]} · ${phaseInfo?.endsAt ? secLeft(phaseInfo.endsAt) : '-'}초`;
  if (inMeeting) $('phase-sub').textContent = `${phaseInfo?.endsAt ? secLeft(phaseInfo.endsAt) : '-'}초 남음 · 회의 화면은 5단계에서 만들어집니다`;
}

const WINNER_TEXT = { mafia: '마피아 팀 승리', citizen: '시민 팀 승리' };

function renderPhaseOverlay() {
  const { phase, phaseInfo, gameOver, you } = ctx.state;
  const ov = $('phase-overlay');
  const inMeeting = phase === PHASE.MEETING_DISCUSS || phase === PHASE.MEETING_VOTE || phase === PHASE.MEETING_RESULT;
  const over = phase === PHASE.GAME_OVER;
  show(ov, inMeeting || over);
  show($('btn-back-2'), over);
  const table = $('gameover-table');
  show(table, over && !!gameOver);
  if (over) {
    const w = gameOver?.winner ?? phaseInfo?.data?.winner;
    $('phase-title').textContent = WINNER_TEXT[w] ?? '게임 종료';
    $('phase-title').style.color = w === 'mafia' ? 'var(--mafia)' : w === 'citizen' ? 'var(--crew)' : 'var(--text-1)';
    $('phase-sub').textContent = gameOver?.reasonText ?? phaseInfo?.reasonText ?? '';
    const rows = (gameOver?.players ?? []).map((p) => el('tr', { class: `${p.alive ? '' : 'is-dead'} ${p.id === you ? 'is-you' : ''}` },
      el('td', {}, el('span', { class: 'swatch', style: { background: colorHex(p.color) } }), p.name),
      el('td', {}, el('b', { style: { color: p.role?.team === 'mafia' ? 'var(--mafia)' : 'var(--crew)' } }, p.role?.name ?? '-')),
      el('td', {}, p.alive ? '생존' : '사망')));
    table.querySelector('tbody').replaceChildren(...rows);
  } else if (inMeeting) {
    $('phase-title').textContent = PHASE_LABEL[phase];
    $('phase-title').style.color = 'var(--accent)';
  }
}

/** 본인 사망: 잠깐 어두워짐 → 문구 → 1.5초 안에 사라짐 */
export function onDied() {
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
  hud.initHud({
    onMapToggle: toggleMap,
    onLowSpec: () => { resize(); mapRenderer?.clear(); },
    onBack: () => ctx.send(C2S.BACK_TO_LOBBY),
    onDebug: (action) => ctx.send(C2S.DEBUG, { action }),
  });
  input = createInput({
    zone: $('joystick-zone'), stick: $('joystick'), knob: document.querySelector('.joystick-knob'),
    onUse: useAction, onMap: toggleMap, onKey, onTouchDetected: () => hud.setTouchMode(true),
  });
  $('act-use').addEventListener('click', useAction);
  $('act-report').addEventListener('click', report);
}

export async function enter() {
  running = true;
  hud.resetHud();
  cam = createCamera();
  pendingSnaps = [];
  input.setEnabled(true);
  let map;
  try {
    map = await loadMap(DEFAULT_MAP_ID);
  } catch {
    ctx.toast('맵을 불러오지 못했어요. 새로고침해 주세요');
    return;
  }
  if (!running) return;
  if (!world || world.map !== map) {
    world = createWorld(map);
    mapRenderer = createMapRenderer(map);
    fog = createFog();
    vignette = createVignette();
    minimap = createMinimap($('minimap'), map);
    fullMap = createFullMap($('fullmap'), map);
  } else {
    resetPrediction(world);
  }
  if (ctx.state.dev) window.__mafiaWorld = world; // 개발 모드 전용: 자동 측정 스크립트가 예측 상태를 읽는다
  resize();
  lastT = 0;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(frame);
}

export function leave() {
  running = false;
  cancelAnimationFrame(raf);
  input?.setEnabled(false);
  for (const id of ['map-overlay', 'menu-overlay', 'phase-overlay', 'death-fx']) show($(id), false);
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
  $('btn-back').disabled = !(host || over);
  $('back-hint').textContent = host || over ? (host && !over ? '방 전체가 대기실로 돌아갑니다' : '') : '게임 중에는 방장만 대기실 복귀를 결정할 수 있어요';
  show($('debug-panel'), state.dev);
  // 회의가 끝나 PLAYING으로 돌아오면 서버가 스폰 위치로 옮긴다 → 예측 기록 초기화
  if (world && state.phaseInfo?.prev === PHASE.MEETING_RESULT && state.phase === PHASE.PLAYING) { world.history.length = 0; }
  if (state.phase !== PHASE.PLAYING) input?.reset();
  renderPhaseOverlay();
}
